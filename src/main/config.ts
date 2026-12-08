/**
 * Main-process configuration that differs between development and packaged builds.
 * Environment variables only apply when running unpackaged (npm start / npm run electron):
 * a packaged build always uses the defaults, whatever the user's environment says.
 */

import path from 'path';
import { app } from 'electron';

const devEnv = (name: string): string | undefined =>
  (!app.isPackaged && process.env[name]) || undefined;

export const CONFIG = {
  /** One origin serving Google's OAuth and Calendar endpoints (a local stand-in); unset = Google */
  googleApiUrl: devEnv('GOOGLE_API_URL'),

  /** The OAuth client (credentials.json format); packaged builds ship it in their resources */
  credentialsFile:
    devEnv('GOOGLE_CREDENTIALS_FILE') ?? path.join(process.resourcesPath, 'credentials.json'),

  /** Calendar sync interval override; unset = CalendarService default (2 minutes) */
  syncIntervalMs: Number(devEnv('SYNC_INTERVAL_MS')) || undefined,

  /**
   * Data folder (tokens, preferences, log): dev runs keep theirs apart from an installed
   * DragonTime. Unset = Electron's default, and an explicit --user-data-dir (dev/run-mock.sh) wins
   */
  userDataDir:
    app.isPackaged || app.commandLine.hasSwitch('user-data-dir')
      ? undefined
      : path.join(app.getPath('appData'), 'DragonTime-dev'),
} as const;
