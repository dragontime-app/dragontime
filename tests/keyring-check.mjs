/**
 * Real-Electron check of TokenStore against the system keyring (Linux, needs a display).
 * Run via `npm run test:keyring`, which builds first and runs it twice:
 * --password-store=basic (no keyring: tokens must stay in memory) and
 * --password-store=gnome-libsecret (keyring: tokens must be written encrypted).
 * Uses a temporary userData folder, so real tokens are never touched.
 */
import { app, safeStorage } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'keyring-check-'));
app.setPath('userData', userData);
// Bare script: without this, notifications are titled "Electron"
app.setName('DragonTime');

// Not top-level await: Electron fires 'ready' only after the main module finished loading
app.whenReady().then(async () => {
  const { TokenStore } = await import(
    new URL('../dist/lib/google-calendar/auth/token-store.js', import.meta.url)
  );
  const store = new TokenStore();
  await store.saveTokens({ refresh_token: 'probe' });
  // A fresh store must get the tokens back from disk only when the keyring is real
  const reloaded = new TokenStore();
  await reloaded.load();

  const backend = safeStorage.getSelectedStorageBackend();
  const fileWritten = fs.existsSync(path.join(userData, 'google-tokens.bin'));
  const readable = store.getTokens()?.refresh_token === 'probe';
  const reloadedFromDisk = reloaded.getTokens()?.refresh_token === 'probe';
  const persisted = backend !== 'basic_text';
  const ok = readable && fileWritten === persisted && reloadedFromDisk === persisted;

  console.log(
    `${ok ? 'PASS' : 'FAIL'} backend=${backend} fileWritten=${fileWritten} readable=${readable} reloadedFromDisk=${reloadedFromDisk}`
  );
  fs.rmSync(userData, { recursive: true, force: true });
  app.exit(ok ? 0 : 1);
});
