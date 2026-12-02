/**
 * Credentials Loader
 *
 * Loads the OAuth client ID and secret from credentials.json (as downloaded from the
 * Google Cloud console for a desktop client).
 */

import fs from 'fs';

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
}

/** The OAuth config, or why it can't be used */
export type CredentialsResult =
  | { config: OAuthConfig; error?: undefined }
  | { error: string; config?: undefined };

/**
 * Reads the credentials.json file at the given path and checks it holds real client credentials.
 */
export function loadOAuthConfig(credentialsPath: string): CredentialsResult {
  if (!fs.existsSync(credentialsPath)) {
    console.warn('credentials.json not found:', credentialsPath);
    return {
      error: 'credentials.json not found.',
    };
  }

  let installed: { client_id?: string; client_secret?: string } | undefined;
  try {
    installed = JSON.parse(fs.readFileSync(credentialsPath, 'utf-8')).installed;
  } catch (error) {
    return { error: `Invalid credentials.json: ${(error as Error).message}` };
  }

  if (!installed?.client_id || !installed?.client_secret) {
    return { error: 'Missing client_id or client_secret' };
  }
  if (
    installed.client_id.includes('YOUR_CLIENT_ID') ||
    installed.client_secret.includes('YOUR_CLIENT_SECRET')
  ) {
    return {
      error: 'Credentials contain placeholder values. Please update with real OAuth credentials.',
    };
  }

  return { config: { clientId: installed.client_id, clientSecret: installed.client_secret } };
}
