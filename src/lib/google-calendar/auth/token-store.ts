/**
 * Token Store
 *
 * Stores OAuth tokens for Google Calendar API in the user data directory,
 * encrypted with Electron's safeStorage (OS keychain / DPAPI / libsecret).
 * Never writes them with a weak fallback key: without a keyring they stay in memory.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { app, Notification, safeStorage } from 'electron';
import type { Credentials } from 'google-auth-library';

/**
 * Whether safeStorage is backed by a real keyring. On Linux without one it falls back to
 * 'basic_text', a key built into Chromium: effectively plain text.
 */
async function hasSecureStorage(): Promise<boolean> {
  return (
    (await safeStorage.isAsyncEncryptionAvailable()) &&
    safeStorage.getSelectedStorageBackend?.() !== 'basic_text'
  );
}

/**
 * TokenStore manages secure storage of OAuth tokens
 *
 * Features:
 * - Encrypted storage using the OS keychain via safeStorage
 * - Decrypted once by load(); reads are served from memory
 * - Without a keyring, tokens are kept in memory only (sign in again after restart)
 * - Token expiration tracking
 */
export class TokenStore {
  private file = path.join(app.getPath('userData'), 'google-tokens.bin');
  private tokens: Credentials | null = null;
  private warnedNoKeyring = false;

  /**
   * Reads and decrypts the stored tokens. Call once after the app is ready, before reading them.
   * Missing or undecryptable tokens leave the store empty (the user signs in again).
   */
  async load(): Promise<void> {
    try {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(
        await fs.promises.readFile(this.file)
      );
      const credentials = JSON.parse(result) as Credentials;
      this.tokens = credentials.refresh_token ? credentials : null;
      // The OS rotated or upgraded the key: store again with the current one
      if (this.tokens && shouldReEncrypt) await this.saveTokens(this.tokens);
    } catch {
      this.tokens = null;
    }
  }

  /**
   * Saves OAuth tokens to encrypted storage (in memory only when there is no keyring)
   *
   * @param credentials - OAuth credentials from google-auth-library
   */
  async saveTokens(credentials: Credentials): Promise<void> {
    this.tokens = credentials;

    if (!(await hasSecureStorage())) {
      if (!this.warnedNoKeyring) {
        this.warnedNoKeyring = true;
        console.warn('No keyring available: keeping tokens in memory only');
        new Notification({
          title: 'DragonTime',
          // Same relative path from src/ and dist/ (postbuild copies the icons)
          icon: fileURLToPath(new URL('../../../renderer/icons/logo.png', import.meta.url)),
          body: 'No system keyring found, so your Google sign-in is not saved. You will need to sign in again after restarting.',
        }).show();
      }
      return;
    }

    await fs.promises.writeFile(
      this.file,
      await safeStorage.encryptStringAsync(JSON.stringify(credentials)),
      { mode: 0o600 }
    );
    console.log('Tokens saved securely');
  }

  /**
   * Retrieves stored OAuth tokens
   *
   * @returns Stored credentials, or null if none were loaded or saved
   */
  getTokens(): Credentials | null {
    return this.tokens;
  }

  /**
   * Checks if valid tokens exist
   *
   * @returns True if refresh token exists (access token can be refreshed)
   */
  hasTokens(): boolean {
    return !!this.tokens?.refresh_token;
  }

  /**
   * Checks if the access token is expired or about to expire
   *
   * @param bufferMinutes - Consider token expired if expiring within this many minutes (default: 5)
   * @returns True if token is expired or expiring soon
   */
  isAccessTokenExpired(bufferMinutes: number = 5): boolean {
    const expiryDate = this.tokens?.expiry_date;
    return !expiryDate || Date.now() >= expiryDate - bufferMinutes * 60 * 1000;
  }

  /**
   * Clears all stored tokens (logout)
   */
  clearTokens(): void {
    this.tokens = null;
    fs.rmSync(this.file, { force: true });
    console.log('Tokens cleared');
  }
}
