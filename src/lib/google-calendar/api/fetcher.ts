/**
 * Event Fetchers
 *
 * Provides the EventFetcher that reads events from the Google Calendar API.
 */

import type { EventFetcher } from '../../../main/services/calendar-service.js';
import { GoogleCalendarClient, CalendarApiError } from './client.js';
import type { AuthManager } from '../auth/auth-manager.js';

/**
 * Creates a real event fetcher that fetches events from Google Calendar API
 *
 * @param getAuthManager - Returns the AuthManager, or null while credentials are not configured
 * @param onAuthLost - Called once when the stored tokens stop working and were cleared
 * @param apiUrl - Calendar API origin (default: Google)
 * @param lookAheadHours - How many hours into the future to fetch events (default: 1).
 *   Alerts fire minutes ahead and sync runs every 2 minutes, so a short window is enough
 *   and keeps the result under one page (maxResults).
 * @returns EventFetcher function that returns real calendar events
 *
 * @example
 * ```typescript
 * const fetcher = createGoogleCalendarFetcher(() => authManager, () => promptSignIn());
 * const calendarService = new CalendarService(fetcher);
 * await calendarService.start();
 * ```
 */
export function createGoogleCalendarFetcher(
  getAuthManager: () => AuthManager | null,
  onAuthLost: () => void,
  apiUrl?: string,
  lookAheadHours: number = 1
): EventFetcher {
  let client: GoogleCalendarClient | null = null;

  return async () => {
    const authManager = getAuthManager();
    if (!authManager) {
      throw new Error('Google Calendar credentials are not configured');
    }
    client ??= new GoogleCalendarClient(authManager, apiUrl);
    const wasAuthenticated = authManager.isAuthenticated();

    try {
      const events = await client.fetchUpcomingEvents(lookAheadHours);
      console.log(`Google Calendar fetcher: Retrieved ${events.length} upcoming events`);
      return events;
    } catch (error) {
      if (error instanceof CalendarApiError) {
        console.error(`Google Calendar API error (${error.type}):`, error.message);
      } else {
        console.error('Unexpected error fetching calendar events:', error);
      }

      // AuthManager clears revoked/expired tokens during this call: ask the user to sign in again
      if (wasAuthenticated && !authManager.isAuthenticated()) {
        onAuthLost();
      }

      // Re-throw so CalendarService can handle the error
      throw error;
    }
  };
}

export { GoogleCalendarClient, CalendarApiError };
