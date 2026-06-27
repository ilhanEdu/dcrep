/**
 * Shared command plumbing: the Command interface and permission/context helpers.
 */

import {
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
  type SlashCommandSubcommandsOnlyBuilder,
  type SlashCommandOptionsOnlyBuilder,
  SlashCommandBuilder,
} from 'discord.js';
import { db, resolveContext, type MemberContext } from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';

export interface Command {
  data:
    | SlashCommandBuilder
    | SlashCommandOptionsOnlyBuilder
    | SlashCommandSubcommandsOnlyBuilder
    | Omit<SlashCommandBuilder, 'addSubcommand' | 'addSubcommandGroup'>;
  /** Whether the deferred reply is private. Defaults to true (ephemeral). */
  ephemeral?: boolean;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
}

/** Resolve the invoking member's db context (server + member + serverMember). */
export async function contextFor(
  interaction: ChatInputCommandInteraction,
): Promise<MemberContext | null> {
  if (!interaction.inGuild() || !interaction.guild) return null;
  return resolveContext(db, guildInput(interaction.guild), userInput(interaction.user));
}

export function isAdmin(interaction: ChatInputCommandInteraction): boolean {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
}

export function isMod(interaction: ChatInputCommandInteraction): boolean {
  const perms = interaction.memberPermissions;
  if (!perms) return false;
  // A mod is anyone who can Manage Messages OR Moderate Members (timeout).
  return perms.has(PermissionFlagsBits.ManageMessages) || perms.has(PermissionFlagsBits.ModerateMembers);
}
