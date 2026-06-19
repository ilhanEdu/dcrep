/**
 * Map discord.js objects onto the db resolve inputs. Centralized so every event
 * handler resolves identities the same way.
 */

import type { Guild, GuildMember, User } from 'discord.js';
import type { GuildInput, UserInput } from '@dcrep/db';

export function guildInput(guild: Guild): GuildInput {
  return {
    discordGuildId: guild.id,
    name: guild.name,
    icon: guild.icon,
    ownerDiscordId: guild.ownerId,
  };
}

export function userInput(user: User): UserInput {
  return {
    discordUserId: user.id,
    username: user.username,
    avatar: user.avatar,
    accountCreatedAt: user.createdAt,
  };
}

export function memberUserInput(member: GuildMember): UserInput {
  return userInput(member.user);
}
