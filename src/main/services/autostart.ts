/**
 * Launch at login.
 *
 * Linux: an XDG autostart entry (~/.config/autostart/dragontime.desktop), on by default.
 * The file is kept when turned off (Hidden=true), so a missing file means "never decided".
 * Elsewhere: Electron's login item settings.
 * Only for packaged builds: an unpackaged run would autostart a bare Electron.
 */

import { app } from 'electron';
import fs from 'fs';
import path from 'path';

const entryPath = () => path.join(app.getPath('appData'), 'autostart', 'dragontime.desktop');

/** What to run at login: the AppImage itself, or the wrapper script next to the binary (.deb) */
const execPath = () => process.env.APPIMAGE ?? process.execPath.replace(/\.bin$/, '');

function writeEntry(enabled: boolean): void {
  fs.mkdirSync(path.dirname(entryPath()), { recursive: true });
  fs.writeFileSync(
    entryPath(),
    [
      '[Desktop Entry]',
      'Type=Application',
      'Name=DragonTime',
      'Comment=Alerts before your Google Calendar events',
      `Exec="${execPath()}"`,
      'Icon=dragontime',
      `Hidden=${!enabled}`,
      '',
    ].join('\n')
  );
}

export function isAutostartAvailable(): boolean {
  return app.isPackaged;
}

export function isAutostartEnabled(): boolean {
  if (process.platform !== 'linux') return app.getLoginItemSettings().openAtLogin;
  try {
    return !/^Hidden=true$/m.test(fs.readFileSync(entryPath(), 'utf8'));
  } catch {
    return false;
  }
}

export function setAutostart(enabled: boolean): void {
  if (process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: enabled });
  else writeEntry(enabled);
}

/**
 * At startup (Linux): turn it on the first time, and refresh the path when on (the AppImage
 * may have been moved since). Other platforms stay off until the user turns it on.
 */
export function initAutostart(): void {
  if (!isAutostartAvailable() || process.platform !== 'linux') return;
  try {
    if (!fs.existsSync(entryPath()) || isAutostartEnabled()) writeEntry(true);
  } catch (error) {
    console.error('Could not update the autostart entry:', error);
  }
}
