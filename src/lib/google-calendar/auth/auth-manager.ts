/**
 * Google Calendar OAuth Authentication
 *
 * Manages OAuth 2.0 authentication flow for Google Calendar API access.
 * Handles token acquisition, refresh, and validation.
 *
 * Works in both Electron and pure Node.js environments.
 */

import { randomUUID } from 'crypto';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { TokenStore } from './token-store.js';
import { shell } from 'electron';

/**
 * OAuth configuration
 */
interface OAuthConfig {
  clientId: string;
  clientSecret: string;
}

/**
 * OAuth scopes required for calendar access
 */
const SCOPES = [
  // Read-only events on calendars the user owns: enough for the primary calendar
  'https://www.googleapis.com/auth/calendar.events.owned.readonly',
];

/**
 * AuthManager handles Google OAuth authentication flow
 *
 * Features:
 * - OAuth 2.0 authorization code flow with PKCE
 * - Automatic token refresh
 * - Secure token storage
 * - Browser-based authentication
 */
export class AuthManager {
  private oauth2Client: OAuth2Client;
  private tokenStore: TokenStore;
  /** PKCE verifier and redirect URI of the sign-in in progress, needed for the code exchange */
  private pendingAuth: { codeVerifier: string; redirectUri: string } | null = null;

  /**
   * Creates a new AuthManager instance
   *
   * @param config - OAuth configuration (client ID, secret)
   * @param tokenStore - Token storage instance, already loaded (optional, creates an empty one)
   * @param apiUrl - One origin serving the authorize, token and revoke endpoints (default: Google)
   */
  constructor(config: OAuthConfig, tokenStore?: TokenStore, apiUrl?: string) {
    this.tokenStore = tokenStore || new TokenStore();

    // Create OAuth2 client
    this.oauth2Client = new OAuth2Client({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      endpoints: apiUrl
        ? {
            oauth2AuthBaseUrl: `${apiUrl}/o/oauth2/v2/auth`,
            oauth2TokenUrl: `${apiUrl}/token`,
            oauth2RevokeUrl: `${apiUrl}/revoke`,
          }
        : undefined,
    });

    // Load existing tokens if available
    this.loadStoredTokens();
  }

  /**
   * Loads stored tokens into the OAuth client
   */
  private loadStoredTokens(): void {
    const tokens = this.tokenStore.getTokens();
    if (tokens) {
      this.oauth2Client.setCredentials(tokens);
      console.log('Loaded stored OAuth tokens');
    }
  }

  /**
   * Checks if the user is authenticated (has valid refresh token)
   *
   * @returns True if authenticated
   */
  isAuthenticated(): boolean {
    return this.tokenStore.hasTokens();
  }

  /**
   * Gets the OAuth2 client instance (for making API calls)
   *
   * @returns Authenticated OAuth2 client
   */
  getClient(): OAuth2Client {
    return this.oauth2Client;
  }

  /**
   * Opens the OAuth authorization URL in the user's default browser
   *
   * @param redirectUri - Loopback URI the callback server listens on
   * @returns The state the redirect must carry back
   */
  async startAuthFlow(redirectUri: string): Promise<string> {
    const { codeVerifier, codeChallenge } = await this.oauth2Client.generateCodeVerifierAsync();
    const state = randomUUID();
    this.pendingAuth = { codeVerifier, redirectUri };

    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: 'offline', // Request refresh token
      scope: SCOPES,
      prompt: 'consent', // Force consent screen to get refresh token
      redirect_uri: redirectUri,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
    });

    console.log('Opening authorization URL in browser...');
    await shell.openExternal(authUrl);
    return state;
  }

  /**
   * Exchanges authorization code for tokens
   *
   * @param code - Authorization code from OAuth callback
   * @returns Promise that resolves when tokens are saved
   */
  async handleAuthCode(code: string): Promise<void> {
    try {
      console.log('Exchanging authorization code for tokens...');

      // Exchange code for tokens
      const { tokens } = await this.oauth2Client.getToken({
        code,
        codeVerifier: this.pendingAuth?.codeVerifier,
        redirect_uri: this.pendingAuth?.redirectUri,
      });

      // Save tokens
      this.oauth2Client.setCredentials(tokens);
      await this.tokenStore.saveTokens(tokens);

      console.log('Authentication successful!');
    } catch (error) {
      console.error('Failed to exchange authorization code:', error);
      throw new Error('Failed to complete authentication');
    } finally {
      this.pendingAuth = null;
    }
  }

  /**
   * Refreshes the access token using the refresh token
   *
   * @returns Promise that resolves when token is refreshed
   */
  async refreshAccessToken(): Promise<void> {
    try {
      if (!this.tokenStore.hasTokens()) {
        throw new Error('No refresh token available');
      }

      console.log('Refreshing access token...');

      // Refresh the token
      const { credentials } = await this.oauth2Client.refreshAccessToken();

      // Save updated tokens
      this.oauth2Client.setCredentials(credentials);
      await this.tokenStore.saveTokens(credentials);

      console.log('Access token refreshed successfully');
    } catch (error) {
      console.error('Failed to refresh access token:', error);
      // invalid_grant: the refresh token was revoked or expired and will never work again
      const response = (error as { response?: { data?: { error?: string } } } | null)?.response;
      if (response?.data?.error === 'invalid_grant') {
        this.tokenStore.clearTokens();
      }
      throw new Error('Failed to refresh token. Re-authentication required.');
    }
  }

  /**
   * Ensures the access token is valid, refreshing if necessary
   *
   * @returns Promise that resolves when token is valid
   */
  async ensureValidToken(): Promise<void> {
    if (!this.isAuthenticated()) {
      throw new Error('Not authenticated. Please authenticate first.');
    }

    // Check if token is expired or expiring soon
    if (this.tokenStore.isAccessTokenExpired()) {
      console.log('Access token expired or expiring soon, refreshing...');
      await this.refreshAccessToken();
    }
  }

  /**
   * Revokes the tokens and clears stored credentials (logout)
   */
  async logout(): Promise<void> {
    try {
      // Revoke token with Google
      const tokens = this.tokenStore.getTokens();
      if (tokens?.access_token) {
        await this.oauth2Client.revokeToken(tokens.access_token);
      }
    } catch (error) {
      console.warn('Failed to revoke token with Google:', error);
      // Continue with local cleanup even if revocation fails
    }

    // Clear local storage
    this.tokenStore.clearTokens();
    this.oauth2Client.setCredentials({});

    console.log('Logged out successfully');
  }
}
