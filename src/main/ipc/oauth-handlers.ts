/**
 * OAuth IPC Handler
 *
 * Handles IPC communication for OAuth authentication flow.
 * Keeps main.ts clean by encapsulating all OAuth-related IPC logic.
 */

import { ipcMain, type IpcMainEvent, type WebContents } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc-channels.js';
import { AuthManager } from '../../lib/google-calendar/auth/auth-manager.js';
import { TokenStore } from '../../lib/google-calendar/auth/token-store.js';
import { loadOAuthConfig } from '../../lib/google-calendar/auth/credentials-loader.js';
import { runOAuthFlow } from '../../lib/google-calendar/auth/oauth-server.js';
import type { AuthStatus } from '../../lib/google-calendar/types/auth-types.js';
import type { CalendarService } from '../services/calendar-service.js';
import { CONFIG } from '../config.js';

export type { AuthStatus };

/**
 * OAuth IPC Handler class
 *
 * Manages OAuth state and handles IPC messages from renderer.
 * Starts the calendar service on sign-in and stops it on disconnect.
 */
export class OAuthIPCHandler {
  private authManager: AuthManager | null = null;
  private tokenStore = new TokenStore();
  private isOAuthInProgress = false;

  constructor(private calendarService: CalendarService) {}

  /**
   * Loads the stored tokens. Await once after the app is ready, before anything checks auth.
   */
  async init(): Promise<void> {
    await this.tokenStore.load();
  }

  /**
   * Registers all OAuth-related IPC handlers
   */
  register(): void {
    ipcMain.handle(IPC_CHANNELS.GET_AUTH_STATUS, () => this.getAuthStatus());
    ipcMain.on(IPC_CHANNELS.START_OAUTH_FLOW, (event) => this.connect(event.sender));
    ipcMain.on(IPC_CHANNELS.DISCONNECT_CALENDAR, (event) => this.handleDisconnect(event));
  }

  /**
   * Gets or creates the AuthManager instance
   */
  private getAuthManager(): AuthManager | null {
    if (this.authManager) return this.authManager;

    const { config, error } = loadOAuthConfig(CONFIG.credentialsFile);
    if (!config) {
      console.error('Cannot create AuthManager:', error);
      return null;
    }

    this.authManager = new AuthManager(config, this.tokenStore, CONFIG.googleApiUrl);
    return this.authManager;
  }

  /**
   * Gets the current authentication status
   */
  getAuthStatus(): AuthStatus {
    const { error } = loadOAuthConfig(CONFIG.credentialsFile);
    if (error) {
      return { isAuthenticated: false, credentialsConfigured: false, error };
    }

    const manager = this.getAuthManager();
    if (!manager) {
      return {
        isAuthenticated: false,
        credentialsConfigured: true,
        error: 'Failed to initialize auth manager',
      };
    }

    return {
      isAuthenticated: manager.isAuthenticated(),
      credentialsConfigured: true,
    };
  }

  /**
   * Runs the OAuth flow (opens the browser, waits for the callback) and starts the
   * calendar service on success. Results are reported to the given renderer.
   */
  async connect(sender: WebContents): Promise<void> {
    if (this.isOAuthInProgress) {
      console.log('OAuth flow already in progress');
      sender.send(IPC_CHANNELS.OAUTH_FAILURE, 'OAuth flow already in progress');
      return;
    }

    const { error } = loadOAuthConfig(CONFIG.credentialsFile);
    if (error) {
      console.error('Cannot start OAuth: credentials not configured');
      sender.send(IPC_CHANNELS.OAUTH_FAILURE, error);
      return;
    }

    const manager = this.getAuthManager();
    if (!manager) {
      sender.send(IPC_CHANNELS.OAUTH_FAILURE, 'Failed to initialize auth manager');
      return;
    }

    this.isOAuthInProgress = true;
    console.log('Starting OAuth flow...');

    try {
      await runOAuthFlow(manager);
      console.log('OAuth flow completed successfully!');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('OAuth flow failed:', errorMessage);
      sender.send(IPC_CHANNELS.OAUTH_FAILURE, errorMessage);
      return;
    } finally {
      this.isOAuthInProgress = false;
    }

    // Sync first, so the "all set" card can name the next meeting
    await this.calendarService.start();
    sender.send(IPC_CHANNELS.OAUTH_SUCCESS);
    sender.send(IPC_CHANNELS.AUTH_STATUS_CHANGED, this.getAuthStatus());
  }

  /**
   * Handles the disconnect calendar IPC message
   */
  private async handleDisconnect(event: IpcMainEvent): Promise<void> {
    const manager = this.getAuthManager();
    if (manager) {
      try {
        await manager.logout();
        this.calendarService.stop();
        console.log('Disconnected from Google Calendar');
        event.sender.send(IPC_CHANNELS.AUTH_STATUS_CHANGED, this.getAuthStatus());
      } catch (error) {
        console.error('Failed to disconnect:', error);
      }
    }
  }

  /**
   * Returns the AuthManager instance for use by other services
   */
  getAuthManagerInstance(): AuthManager | null {
    return this.getAuthManager();
  }
}
