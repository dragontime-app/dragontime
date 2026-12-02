/**
 * OAuth Callback Server
 *
 * Runs a loopback HTTP server for the OAuth 2.0 redirect.
 * Listens on 127.0.0.1 on a free port (Google desktop clients accept any loopback port)
 * and only accepts the redirect that carries the state of the auth URL we opened.
 */

import fs from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';

/**
 * Callback path that Google will redirect to
 */
const CALLBACK_PATH = '/oauth/callback';

/**
 * How long to wait for the user to finish signing in before freeing the port
 */
const CALLBACK_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * App logo, inlined so the pages make no requests. Same relative path from src/ and dist/
 * (postbuild copies the icons); the pages still render without it.
 */
const LOGO_SVG = (() => {
  try {
    const logoUrl = new URL('../../../renderer/icons/logo.svg', import.meta.url);
    return fs.readFileSync(logoUrl, 'utf8').replace(/^<\?xml[^>]*>/, '');
  } catch {
    return '';
  }
})();

/**
 * Static result page (Figma: "Calendar Events Alerter — OAuth pages").
 * Only ever called with the constants below: never pass request data into it.
 */
function resultPage(
  title: string,
  body: string,
  status: { color: string; subtle: string; iconPaths: string }
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · DragonTime</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #1e1724;
      font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #f3eef8;
      -webkit-font-smoothing: antialiased;
    }
    .card {
      box-sizing: border-box;
      width: min(420px, 100% - 32px);
      padding: 40px 40px 32px;
      background: #2d2435;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 14px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), 0 1px 2px rgba(0, 0, 0, 0.2);
      text-align: center;
    }
    .mark { position: relative; width: 112px; height: 112px; margin: 0 auto 24px; }
    .mark > svg { width: 100%; height: 100%; }
    .badge {
      position: absolute;
      right: -6px;
      bottom: -6px;
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: #2d2435;
    }
    .badge span {
      width: 36px;
      height: 36px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: ${status.subtle};
    }
    .badge svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: ${status.color};
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    h1 { margin: 0 0 8px; font-size: 20px; font-weight: 600; letter-spacing: -0.01em; }
    p { margin: 0; font-size: 14px; line-height: 1.5; color: #b9aec4; text-wrap: balance; }
    hr { margin: 24px 0 16px; border: 0; border-top: 1px solid rgba(255, 255, 255, 0.1); }
    .hint { font-size: 12px; color: #8a7f95; }
  </style>
</head>
<body>
  <main class="card">
    <div class="mark">
      ${LOGO_SVG}
      <div class="badge"><span><svg viewBox="0 0 24 24" aria-hidden="true">${status.iconPaths}</svg></span></div>
    </div>
    <h1>${title}</h1>
    <p>${body}</p>
    <hr>
    <p class="hint">You can close this tab.</p>
  </main>
</body>
</html>
`;
}

/**
 * HTML response shown to user after successful authorization
 */
const SUCCESS_HTML = resultPage(
  'You’re connected',
  'DragonTime can now read your Google Calendar and will alert you before your events start.',
  {
    color: '#ceb4ef',
    subtle: 'rgba(206, 180, 239, 0.16)',
    iconPaths: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>', // Lucide circle-check
  }
);

/**
 * HTML response shown to user on error.
 * Static on purpose: echoing query parameters back would allow script injection.
 */
const ERROR_HTML = resultPage(
  'Sign-in didn’t complete',
  'Google didn’t authorize DragonTime. Go back to the app and choose Connect calendar to try again.',
  {
    color: '#f07178',
    subtle: 'rgba(240, 113, 120, 0.16)',
    iconPaths: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>', // Lucide circle-x
  }
);

/**
 * Runs the complete OAuth flow
 *
 * @param authManager - Opens the browser for a redirect URI and returns the auth URL's state,
 *   then exchanges the code
 * @param timeoutMs - Give up if the user hasn't signed in by then (default: 5 minutes)
 * @returns Promise that resolves when authentication is complete
 */
export async function runOAuthFlow(
  authManager: {
    startAuthFlow(redirectUri: string): Promise<string>;
    handleAuthCode(code: string): Promise<void>;
  },
  timeoutMs: number = CALLBACK_TIMEOUT_MS
): Promise<void> {
  let state: string | null = null;
  let timer: NodeJS.Timeout | undefined;
  let settle!: { resolve: (code: string) => void; reject: (error: Error) => void };
  const codePromise = new Promise<string>((resolve, reject) => (settle = { resolve, reject }));

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== CALLBACK_PATH) {
      res.writeHead(404).end('Not Found');
      return;
    }

    // Only Google's redirect for the auth URL we opened carries our state (CSRF protection)
    if (!state || url.searchParams.get('state') !== state) {
      res.writeHead(400).end('Invalid state');
      return;
    }

    const code = url.searchParams.get('code');
    res.writeHead(200, { 'Content-Type': 'text/html' });
    if (code) {
      console.log('Authorization code received');
      res.end(SUCCESS_HTML);
      settle.resolve(code);
    } else {
      const error = url.searchParams.get('error') ?? 'No authorization code received';
      console.error('OAuth error:', error);
      res.end(ERROR_HTML);
      settle.reject(new Error(`OAuth error: ${error}`));
    }
  });

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    const redirectUri = `http://127.0.0.1:${port}${CALLBACK_PATH}`;
    console.log(`OAuth callback server listening on ${redirectUri}`);

    // Open browser for user to authenticate
    state = await authManager.startAuthFlow(redirectUri);

    // Wait for the callback with the authorization code, or give up (e.g. browser tab closed)
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Timed out waiting for Google sign-in')),
        timeoutMs
      );
    });
    const code = await Promise.race([codePromise, timeout]);

    // Exchange the code for tokens
    await authManager.handleAuthCode(code);

    console.log('OAuth flow completed successfully!');
  } finally {
    // Always stop the server when done
    clearTimeout(timer);
    server.close();
  }
}
