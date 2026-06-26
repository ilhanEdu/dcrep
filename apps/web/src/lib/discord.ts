/**
 * Read-only Discord REST helpers (bot token) for the setup wizard: list a
 * guild's text channels and roles so admins can map them to dcRep.
 */

const API = 'https://discord.com/api/v10';

/**
 * Bot invite URL. Permissions: View Channels, Send Messages, Read History,
 * Add Reactions, Manage Roles (268504128). Scopes: bot + applications.commands.
 */
export function inviteUrl(): string {
  const clientId = process.env.DISCORD_CLIENT_ID ?? '';
  return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=268504128&scope=bot+applications.commands`;
}

function authHeaders() {
  return { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN ?? ''}` };
}

export interface GuildChannel {
  id: string;
  name: string;
  type: number;
}

export interface GuildRole {
  id: string;
  name: string;
  color: number;
}

/** Text-capable channel types (text, announcement, forum). */
const TEXTY = new Set([0, 5, 15]);

export async function listGuildChannels(discordGuildId: string): Promise<GuildChannel[]> {
  try {
    const res = await fetch(`${API}/guilds/${discordGuildId}/channels`, { headers: authHeaders(), cache: 'no-store' });
    if (!res.ok) return [];
    const channels = (await res.json()) as GuildChannel[];
    return channels.filter((c) => TEXTY.has(c.type));
  } catch {
    return [];
  }
}

export async function listGuildRoles(discordGuildId: string): Promise<GuildRole[]> {
  try {
    const res = await fetch(`${API}/guilds/${discordGuildId}/roles`, { headers: authHeaders(), cache: 'no-store' });
    if (!res.ok) return [];
    const roles = (await res.json()) as GuildRole[];
    return roles.filter((r) => r.name !== '@everyone').sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}
