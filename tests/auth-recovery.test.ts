import { describe, it, expect, vi } from 'vitest';
import type { AuthManager } from '../src/lib/google-calendar/auth/auth-manager';

const fetchUpcomingEvents = vi.fn();
vi.mock('../src/lib/google-calendar/api/client', () => ({
  CalendarApiError: class extends Error {},
  GoogleCalendarClient: class {
    fetchUpcomingEvents = fetchUpcomingEvents;
  },
}));

const { createGoogleCalendarFetcher } = await import('../src/lib/google-calendar/api/fetcher');
const { runOAuthFlow } = await import('../src/lib/google-calendar/auth/oauth-server');

describe('createGoogleCalendarFetcher', () => {
  it('rejects instead of crashing when credentials are not configured', async () => {
    const fetcher = createGoogleCalendarFetcher(() => null, vi.fn());
    await expect(fetcher()).rejects.toThrow('not configured');
  });

  it('calls onAuthLost once, when the failing sync cleared the tokens', async () => {
    let authenticated = true;
    const authManager = { isAuthenticated: () => authenticated } as unknown as AuthManager;
    const onAuthLost = vi.fn();
    const fetcher = createGoogleCalendarFetcher(() => authManager, onAuthLost);

    fetchUpcomingEvents.mockImplementation(async () => {
      authenticated = false; // AuthManager clears tokens on invalid_grant
      throw new Error('Failed to authenticate');
    });
    await expect(fetcher()).rejects.toThrow();
    await expect(fetcher()).rejects.toThrow();

    expect(onAuthLost).toHaveBeenCalledTimes(1);
  });

  it('does not call onAuthLost on errors that keep the tokens (e.g. network)', async () => {
    const authManager = { isAuthenticated: () => true } as unknown as AuthManager;
    const onAuthLost = vi.fn();
    fetchUpcomingEvents.mockRejectedValue(new Error('ETIMEDOUT'));

    await expect(createGoogleCalendarFetcher(() => authManager, onAuthLost)()).rejects.toThrow();
    expect(onAuthLost).not.toHaveBeenCalled();
  });
});

describe('runOAuthFlow', () => {
  it('gives up and frees the port when the user never signs in', async () => {
    const authManager = { startAuthFlow: async () => 'state', handleAuthCode: vi.fn() };
    await expect(runOAuthFlow(authManager, 20)).rejects.toThrow('Timed out');
    expect(authManager.handleAuthCode).not.toHaveBeenCalled();
  });

  it('listens on loopback and only accepts the redirect carrying our state', async () => {
    let redirectUri = '';
    const authManager = {
      startAuthFlow: async (uri: string) => {
        redirectUri = uri;
        return 'expected-state';
      },
      handleAuthCode: vi.fn(async () => {}),
    };
    const flow = runOAuthFlow(authManager, 2000);
    await vi.waitFor(() => expect(redirectUri).not.toBe(''));

    expect(redirectUri).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/oauth\/callback$/);
    const forged = await fetch(`${redirectUri}?state=attacker&code=evil`);
    expect(forged.status).toBe(400);
    const real = await fetch(`${redirectUri}?state=expected-state&code=good`);
    expect(real.status).toBe(200);

    await flow;
    expect(authManager.handleAuthCode).toHaveBeenCalledExactlyOnceWith('good');
  });
});
