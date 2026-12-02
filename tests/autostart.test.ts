import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { initAutostart, isAutostartEnabled, setAutostart } from '../src/main/services/autostart';

vi.mock('electron', async () => {
  const { mkdtempSync } = await import('fs');
  const { tmpdir } = await import('os');
  const { join } = await import('path');
  const appData = mkdtempSync(join(tmpdir(), 'dragontime-autostart-'));
  return { app: { isPackaged: true, getPath: () => appData } };
});

describe.runIf(process.platform === 'linux')('launch at login (Linux)', () => {
  const entry = () => path.join(app.getPath('appData'), 'autostart', 'dragontime.desktop');

  it('is turned on at first start, stays off once turned off, and points at the AppImage', () => {
    process.env.APPIMAGE = '/home/me/Apps/DragonTime.AppImage';
    initAutostart();
    expect(isAutostartEnabled()).toBe(true);
    expect(fs.readFileSync(entry(), 'utf8')).toContain('Exec="/home/me/Apps/DragonTime.AppImage"');

    setAutostart(false);
    initAutostart(); // next start: the user's choice wins
    expect(isAutostartEnabled()).toBe(false);
    expect(fs.readFileSync(entry(), 'utf8')).toContain('Hidden=true');
    delete process.env.APPIMAGE;
  });
});
