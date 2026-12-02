/**
 * OAuth/Authentication Type Definitions
 *
 * Centralized types for OAuth authentication, shared between
 * main process, preload, and renderer.
 */

/**
 * Authentication status returned from main process to renderer
 */
export interface AuthStatus {
  /** Whether the user has valid OAuth tokens */
  isAuthenticated: boolean;
  /** Whether credentials.json is configured */
  credentialsConfigured: boolean;
  /** Error message if authentication or credentials check failed */
  error?: string;
}
