/**
 * Mints a short-lived LiveKit access token for the voice assistant.
 *
 * The token is the whole trust boundary: it names the room, grants mic-only
 * publish rights, and carries the caller's dcRep context (identity + standings +
 * the paths they may be navigated to) as participant metadata that the agent
 * reads. Nothing about the caller is taken from the request body.
 */

import { NextResponse } from 'next/server';
import { AccessToken, AgentDispatchClient } from 'livekit-server-sdk';
import { db, getMemberServers } from '@dcrep/db';
import { getSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/security';
import { rateLimit } from '@/lib/rate-limit';
import {
  buildAllowedPaths,
  VOICE_AGENT_NAME,
  type VoiceContext,
  type VoiceServerContext,
} from '@/lib/voice';

/** Sessions are short — a dropped call just mints a new token. */
const TOKEN_TTL = '15m';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) {
    return NextResponse.json({ error: 'voice_not_configured' }, { status: 503 });
  }

  // Voice minutes cost real money; cap how often one user can open a call.
  const limit = await rateLimit(`voice:${session.user.id}`, 10, 60 * 60_000, { onBackendFailure: 'closed' });
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'rate_limited', retryAfter: limit.retryAfter },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
    );
  }

  const discordUserId = session.user.id;

  // A DB blip shouldn't cost the caller the whole call: without standings the agent
  // simply doesn't know their scores, but it can still explain dcRep and navigate.
  // It's told as much via the (empty) server list, so it says so rather than guessing.
  const standings = await getMemberServers(db, discordUserId).catch((err) => {
    console.error('[voice] could not load standings; starting call without them:', err);
    return [];
  });
  const servers: VoiceServerContext[] = standings
    .filter((s) => !s.optedOut)
    .map((s) => ({ serverId: s.serverId, name: s.name, score: s.score, tier: s.tier }));

  const context: VoiceContext = {
    discordUserId,
    username: session.user.username || session.user.name || 'there',
    servers,
    allowedPaths: buildAllowedPaths(servers),
  };

  // One room per user: a second tab joins the same call rather than spawning a
  // second agent worker against the same person.
  const room = `dcrep-voice-${discordUserId}`;

  const at = new AccessToken(key, secret, {
    identity: discordUserId,
    name: context.username,
    metadata: JSON.stringify(context),
    ttl: TOKEN_TTL,
  });
  at.addGrant({
    room,
    roomJoin: true,
    canPublish: true, // mic
    canSubscribe: true, // the agent's voice
    canPublishData: true,
    canUpdateOwnMetadata: false,
  });

  // Put an agent in the room *explicitly*. Relying on LiveKit's automatic dispatch
  // means an agent only joins rooms it saw get created — so a user reconnecting
  // into a room that's still alive (LiveKit keeps empty rooms around for minutes)
  // gets a call where nobody ever answers. Dispatching by name is idempotent per
  // room here: if this room already has an agent, we don't add a second one.
  try {
    const dispatch = new AgentDispatchClient(url.replace(/^ws/, 'http'), key, secret);
    // listDispatch errors when the room doesn't exist yet (the common case: this
    // is a brand new call), which is not a failure — it just means no agent yet.
    const existing = await dispatch.listDispatch(room).catch(() => []);
    if (existing.length === 0) {
      // createDispatch creates the room if it isn't there.
      await dispatch.createDispatch(room, VOICE_AGENT_NAME);
    }
  } catch (err) {
    // No agent means a silent call, so fail loudly rather than hand back a token
    // that connects to an empty room.
    console.error('[voice] agent dispatch failed:', err);
    return NextResponse.json({ error: 'voice_unavailable' }, { status: 503 });
  }

  return NextResponse.json({ url, token: await at.toJwt(), room });
}
