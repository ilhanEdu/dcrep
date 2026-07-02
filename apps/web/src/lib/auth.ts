/**
 * NextAuth configuration (§1.5) — Discord OAuth2 with `identify` + `guilds`.
 *
 * On sign-in we capture the user's Discord id and their guild list with
 * per-guild permission bitfields, so the web app can authorize mod/admin views
 * without an extra round-trip. Sessions are JWT-backed (no DB session table).
 */

import type { NextAuthOptions } from 'next-auth';
import DiscordProvider from 'next-auth/providers/discord';

export interface SessionGuild {
  id: string;
  /** Discord permission bitfield (string) for this user in this guild. */
  permissions: string;
}

/** Discord permission bits we care about. */
export const PERM = {
  ADMINISTRATOR: 1n << 3n,
  MANAGE_GUILD: 1n << 5n,
  MANAGE_MESSAGES: 1n << 13n,
  MODERATE_MEMBERS: 1n << 40n,
};

export function hasPerm(permissions: string, bit: bigint): boolean {
  try {
    return (BigInt(permissions) & bit) === bit;
  } catch {
    return false;
  }
}

const useSecureCookies = (process.env.NEXTAUTH_URL ?? '').startsWith('https://');

/** How long captured guild permissions are trusted before a re-fetch. */
const GUILD_REFRESH_MS = 15 * 60_000;

/** Fetch the user's guilds + permission bitfields. `null` = fetch failed (keep previous). */
async function fetchGuilds(accessToken: string): Promise<SessionGuild[] | null> {
  try {
    const res = await fetch('https://discord.com/api/users/@me/guilds', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const guilds = (await res.json()) as { id: string; permissions: string }[];
    return guilds.map((g) => ({ id: g.id, permissions: g.permissions }));
  } catch {
    return null;
  }
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  // Branded sign-in page instead of NextAuth's default chooser.
  pages: { signIn: '/login' },
  // JWT sessions with a bounded lifetime; secure cookies in production (https).
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  useSecureCookies,
  cookies: {
    sessionToken: {
      name: `${useSecureCookies ? '__Secure-' : ''}next-auth.session-token`,
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure: useSecureCookies },
    },
  },
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID ?? '',
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? '',
      authorization: { params: { scope: 'identify guilds' } },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      // On initial sign-in, capture the Discord id + the user's guilds.
      if (account && profile) {
        token.discordId = (profile as { id: string }).id;
        token.username = (profile as { username?: string }).username ?? token.name ?? '';
        token.avatar = (profile as { avatar?: string | null }).avatar ?? null;
        if (account.access_token) {
          token.accessToken = account.access_token;
          token.guilds = (await fetchGuilds(account.access_token)) ?? [];
          token.guildsFetchedAt = Date.now();
        }
      } else if (token.accessToken) {
        // Refresh guild permissions periodically so a demoted/removed admin
        // loses dcRep access within GUILD_REFRESH_MS, not the 30-day session.
        const fetchedAt = (token.guildsFetchedAt as number) ?? 0;
        if (Date.now() - fetchedAt > GUILD_REFRESH_MS) {
          const guilds = await fetchGuilds(token.accessToken as string);
          if (guilds !== null) token.guilds = guilds;
          // Bump the timestamp even on failure (expired token, Discord 5xx) so
          // we don't hammer the API on every request; stale perms persist only
          // until the next successful refresh or re-login.
          token.guildsFetchedAt = Date.now();
        }
      }
      return token;
    },
    async session({ session, token }) {
      const discordId = (token.discordId as string) ?? '';
      const avatar = (token.avatar as string | null) ?? null;
      session.user = {
        ...session.user,
        id: discordId,
        username: (token.username as string) ?? '',
        image: avatar
          ? `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.${avatar.startsWith('a_') ? 'gif' : 'png'}?size=64`
          : null,
      };
      session.guilds = (token.guilds as SessionGuild[]) ?? [];
      return session;
    },
  },
};
