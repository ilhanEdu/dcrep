import { loadBotEnv } from '@dcrep/shared';

/**
 * Validated bot environment. Importing this module throws early with a clear
 * message if required env vars are missing.
 */
export const env = loadBotEnv();
