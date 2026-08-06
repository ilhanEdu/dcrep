'use client';

/**
 * Floating voice assistant. Opens a LiveKit room, publishes the mic, plays the
 * agent's reply, and lets the agent drive the browser: when it decides a question
 * is best answered by a page, it sends a `navigate` message over the data channel
 * and we push the route — the call keeps running across the navigation because the
 * room lives in this layout-level component, not in the page.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import { isAllowedPath, VOICE_TOPIC, type VoiceMessage } from '@/lib/voice';

type Status = 'idle' | 'connecting' | 'live' | 'error';

export function VoiceAssistant() {
  const router = useRouter();
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const allowedPathsRef = useRef<string[]>([]);

  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const disconnect = useCallback(async () => {
    await roomRef.current?.disconnect();
    roomRef.current = null;
    setStatus('idle');
    setCaption(null);
    setMuted(false);
  }, []);

  // A live call holds a mic and burns voice minutes — never leave one running
  // behind a closed tab or an unmounted tree.
  useEffect(() => {
    return () => {
      void roomRef.current?.disconnect();
    };
  }, []);

  const handleMessage = useCallback(
    (payload: Uint8Array, topic?: string) => {
      if (topic !== VOICE_TOPIC) return;
      let msg: VoiceMessage;
      try {
        msg = JSON.parse(new TextDecoder().decode(payload)) as VoiceMessage;
      } catch {
        return;
      }

      if (msg.type === 'transcript') {
        setCaption(msg.text);
        return;
      }

      if (msg.type === 'navigate') {
        // The allowlist was built server-side for this user; re-check it here so a
        // misbehaving agent can't push an arbitrary URL into the router.
        if (!isAllowedPath(msg.path, allowedPathsRef.current)) {
          console.warn('[voice] blocked navigation to', msg.path);
          return;
        }
        router.push(msg.path);
      }
    },
    [router],
  );

  const connect = useCallback(async () => {
    setStatus('connecting');
    setError(null);
    try {
      const res = await fetch('/api/voice/token', { method: 'POST' });
      if (res.status === 401) throw new Error('Sign in to talk to dcRep.');
      if (res.status === 429) throw new Error('Too many calls — try again a bit later.');
      if (!res.ok) throw new Error('Voice is unavailable right now.');
      const { url, token } = (await res.json()) as { url: string; token: string };

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub: RemoteTrackPublication) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach() as HTMLAudioElement;
        el.autoplay = true;
        audioRef.current = el;
        document.body.appendChild(el);
      });
      room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach().forEach((el) => el.remove());
      });
      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) =>
        handleMessage(payload, topic),
      );
      room.on(RoomEvent.Disconnected, () => {
        roomRef.current = null;
        setStatus('idle');
        setCaption(null);
      });

      await room.connect(url, token);
      // The agent reads the caller's context from the token; mirror the allowlist
      // locally so navigation is validated on both ends.
      const meta = room.localParticipant.metadata;
      allowedPathsRef.current = meta ? (JSON.parse(meta).allowedPaths ?? []) : [];

      await room.localParticipant.setMicrophoneEnabled(true);
      setStatus('live');
    } catch (err) {
      const message =
        err instanceof Error && err.message ? err.message : 'Could not start the call.';
      // A denied mic prompt surfaces as a DOMException, not our own error text.
      setError(
        err instanceof DOMException ? 'dcRep needs microphone access to talk.' : message,
      );
      setStatus('error');
      await roomRef.current?.disconnect();
      roomRef.current = null;
    }
  }, [handleMessage]);

  const toggleMute = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    await room.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
  }, [muted]);

  const live = status === 'live';

  return (
    <div className="voice-dock">
      {(caption || error) && (
        <div className={`voice-bubble${error ? ' voice-bubble-error' : ''}`} role="status">
          {error ?? caption}
        </div>
      )}

      <div className="voice-actions">
        {live && (
          <button
            type="button"
            className="voice-btn voice-btn-secondary"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {muted ? 'Unmute' : 'Mute'}
          </button>
        )}

        <button
          type="button"
          className={`voice-btn${live ? ' voice-btn-live' : ''}`}
          onClick={live ? disconnect : connect}
          disabled={status === 'connecting'}
          aria-label={live ? 'End voice call' : 'Talk to dcRep'}
        >
          {status === 'connecting' ? 'Connecting…' : live ? 'End call' : 'Talk to dcRep'}
        </button>
      </div>
    </div>
  );
}
