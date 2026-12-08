/**
 * User preferences that aren't about the window (those live in window-settings.json),
 * kept in preferences.json in the user data folder.
 */

import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { TIMING } from '../../shared/config.js';

interface Preferences {
  /** Alert for events shown as "Free" (Disponible) in Google Calendar */
  alertFreeEvents: boolean;
  /** Minutes before an event its alert appears, one of TIMING.ALERT_LEAD_MINUTES */
  alertLeadMinutes: number;
}

const DEFAULTS: Preferences = {
  alertFreeEvents: false,
  alertLeadMinutes: TIMING.DEFAULT_ALERT_LEAD_MINUTES,
};

const file = () => path.join(app.getPath('userData'), 'preferences.json');

export function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(fs.readFileSync(file(), 'utf8')) as Partial<Preferences>;
    return {
      alertFreeEvents: saved.alertFreeEvents === true,
      alertLeadMinutes: (TIMING.ALERT_LEAD_MINUTES as readonly unknown[]).includes(
        saved.alertLeadMinutes
      )
        ? (saved.alertLeadMinutes as number)
        : DEFAULTS.alertLeadMinutes,
    };
  } catch {
    return { ...DEFAULTS }; // first run or unreadable file
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    fs.writeFileSync(file(), JSON.stringify(preferences));
  } catch (error) {
    console.error('Could not save preferences:', error);
  }
}
