import 'next-auth';
import type { SessionGuild } from '@/lib/auth';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      username: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
    guilds: SessionGuild[];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    discordId?: string;
    username?: string;
    avatar?: string | null;
    guilds?: SessionGuild[];
    accessToken?: string;
    guildsFetchedAt?: number;
  }
}
