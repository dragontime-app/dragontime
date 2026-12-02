import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'token-store-'));
const tokenFile = path.join(userData, 'google-tokens.bin');
const keyring = { backend: 'gnome_libsecret', shouldReEncrypt: false };
const notificationShow = vi.fn();
const encryptStringAsync = vi.fn(async (s: string) => Buffer.from(s).reverse());
vi.mock('electron', () => ({
  app: { getPath: () => userData },
  Notification: class {
    show = notificationShow;
  },
  // Reversible stand-in for the OS keychain encryption
  safeStorage: {
    isAsyncEncryptionAvailable: async () => true,
    getSelectedStorageBackend: () => keyring.backend,
    encryptStringAsync,
    decryptStringAsync: async (b: Buffer) => ({
      result: Buffer.from(b).reverse().toString(),
      shouldReEncrypt: keyring.shouldReEncrypt,
    }),
  },
}));

const { TokenStore } = await import('../src/lib/google-calendar/auth/token-store');

describe('TokenStore', () => {
  it('round-trips tokens through disk without storing them in plain text', async () => {
    await new TokenStore().saveTokens({
      refresh_token: 'refresh-secret',
      expiry_date: Date.now() + 3600_000,
    });
    expect(fs.readFileSync(tokenFile, 'utf-8')).not.toContain('refresh-secret');

    const reloaded = new TokenStore();
    expect(reloaded.hasTokens()).toBe(false); // nothing until load()
    await reloaded.load();
    expect(reloaded.getTokens()?.refresh_token).toBe('refresh-secret');
    expect(reloaded.isAccessTokenExpired()).toBe(false);
  });

  it('re-encrypts on load when the OS rotated the key', async () => {
    await new TokenStore().saveTokens({ refresh_token: 'r' });
    encryptStringAsync.mockClear();
    keyring.shouldReEncrypt = true;

    await new TokenStore().load();
    expect(encryptStringAsync).toHaveBeenCalledTimes(1);
    keyring.shouldReEncrypt = false;
  });

  it('treats expiring-soon, missing and undecryptable tokens correctly', async () => {
    const store = new TokenStore();
    await store.saveTokens({ refresh_token: 'r', expiry_date: Date.now() + 60_000 });
    expect(store.isAccessTokenExpired()).toBe(true); // inside the 5 min buffer

    fs.writeFileSync(tokenFile, 'garbage');
    const corrupted = new TokenStore();
    await corrupted.load();
    expect(corrupted.getTokens()).toBeNull();

    store.clearTokens();
    expect(fs.existsSync(tokenFile)).toBe(false);
    expect(store.hasTokens()).toBe(false);
    expect(store.isAccessTokenExpired()).toBe(true);
  });

  it('keeps tokens in memory only, and warns once, when there is no keyring', async () => {
    keyring.backend = 'basic_text';
    fs.rmSync(tokenFile, { force: true });
    const store = new TokenStore();

    await store.saveTokens({ refresh_token: 'first' });
    await store.saveTokens({ refresh_token: 'refreshed' });

    expect(fs.existsSync(tokenFile)).toBe(false);
    expect(store.getTokens()?.refresh_token).toBe('refreshed');
    expect(notificationShow).toHaveBeenCalledTimes(1);
    store.clearTokens();
    expect(store.hasTokens()).toBe(false);
    keyring.backend = 'gnome_libsecret';
  });
});
