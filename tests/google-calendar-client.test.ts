import { describe, it, expect, vi } from 'vitest';
import type { AuthManager } from '../src/lib/google-calendar/auth/auth-manager';
import { GoogleCalendarClient, EVENT_FIELDS } from '../src/lib/google-calendar/api/client';

describe('GoogleCalendarClient', () => {
  it('asks Google only for the event fields listed in the privacy policy', async () => {
    const requests: { params: Record<string, unknown> }[] = [];
    const authManager = {
      ensureValidToken: async () => {},
      getClient: () => ({
        request: async (opts: { params: Record<string, unknown> }) => {
          requests.push(opts);
          return { data: {} };
        },
      }),
    } as unknown as AuthManager;

    await new GoogleCalendarClient(authManager).fetchUpcomingEvents();

    expect(requests[0].params.fields).toBe(EVENT_FIELDS);
    expect(EVENT_FIELDS).not.toMatch(/organizer|creator|reminders|comment|pin|passcode/);
  });

  describe('when Google rejects an unexpired token (access revoked)', () => {
    const unauthorized = Object.assign(new Error('401'), { response: { status: 401 } });
    const setup = (refreshAccessToken: () => Promise<void>) => {
      const request = vi.fn().mockRejectedValueOnce(unauthorized).mockResolvedValue({ data: {} });
      const authManager = {
        ensureValidToken: async () => {},
        refreshAccessToken: vi.fn(refreshAccessToken),
        getClient: () => ({ request }),
      } as unknown as AuthManager;
      return { client: new GoogleCalendarClient(authManager), request, authManager };
    };

    it('refreshes once and retries', async () => {
      const { client, request, authManager } = setup(async () => {});
      await expect(client.fetchUpcomingEvents()).resolves.toEqual([]);
      expect(authManager.refreshAccessToken).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenCalledTimes(2);
    });

    it('fails as UNAUTHORIZED when the refresh is refused', async () => {
      const { client, request } = setup(async () => {
        throw new Error('invalid_grant');
      });
      await expect(client.fetchUpcomingEvents()).rejects.toMatchObject({ type: 'UNAUTHORIZED' });
      expect(request).toHaveBeenCalledTimes(1);
    });
  });
});
