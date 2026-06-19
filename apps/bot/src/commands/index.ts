/**
 * Command registry. Maps command name → handler and exposes the JSON payloads
 * for slash-command registration.
 */

import type { Command } from './_shared.js';
import { myrepCommand, profileCommand, repCommand } from './profile.js';
import { leaderboardCommand } from './leaderboard.js';
import { endorseCommand } from './endorse.js';
import { optOutCommand, vacationCommand } from './preferences.js';
import { appealCommand } from './appeal.js';
import { modflagCommand } from './modflag.js';
import { modCommand } from './mod.js';
import { adminCommand } from './admin.js';

export const commands: Command[] = [
  profileCommand,
  repCommand,
  myrepCommand,
  leaderboardCommand,
  endorseCommand,
  vacationCommand,
  optOutCommand,
  appealCommand,
  modflagCommand,
  modCommand,
  adminCommand,
];

export const commandMap = new Map<string, Command>(commands.map((c) => [c.data.name, c]));

export const commandJSON = commands.map((c) => c.data.toJSON());
