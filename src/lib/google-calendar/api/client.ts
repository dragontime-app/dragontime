/**
 * Google Calendar API Client
 *
 * Wrapper around the Google Calendar API that handles:
 * - Fetching upcoming events
 * - Automatic token refresh
 * - Error handling and retry logic
 * - Rate limiting awareness
 */

import type { AuthManager } from '../auth/auth-manager.js';
import type { CalendarEvent } from '../../../shared/types.js';
import { mapGoogleEventListToCalendarEvents } from './mapper.js';
import type { GoogleCalendarEventList } from '../types/api-types.js';

/** Partial response: the only event fields requested from Google (see api-types.ts). */
export const EVENT_FIELDS =
  'items(id,status,summary,description,location,start(date,dateTime),end(date,dateTime),' +
  'hangoutLink,conferenceData(conferenceSolution/name,entryPoints/uri),transparency,' +
  'attendees(email,displayName,self,responseStatus))';

/**
 * Error types for Google Calendar API operations
 */
export type CalendarApiErrorType =
  | 'UNAUTHORIZED' // 401 - Token invalid/expired
  | 'FORBIDDEN' // 403 - Rate limit or quota exceeded
  | 'NOT_FOUND' // 404 - Calendar doesn't exist
  | 'NETWORK' // Network/connection error
  | 'UNKNOWN'; // Unknown error

/**
 * Custom error class for Google Calendar API errors
 */
export class CalendarApiError extends Error {
  constructor(
    message: string,
    public readonly type: CalendarApiErrorType,
    public readonly statusCode?: number,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'CalendarApiError';
  }
}

/**
 * GoogleCalendarClient provides methods to interact with the Google Calendar API.
 *
 * Features:
 * - Fetches upcoming events from user's calendar
 * - Automatic token refresh before API calls
 * - Error handling with typed errors
 * - Converts Google Calendar format to application format
 */
export class GoogleCalendarClient {
  private readonly calendarId = 'primary';
  /** One page is enough: the request window is one hour */
  private readonly maxResults = 50;

  /**
   * @param authManager - AuthManager instance for authentication
   * @param apiUrl - Calendar API origin (default: Google)
   */
  constructor(
    private authManager: AuthManager,
    private apiUrl = 'https://www.googleapis.com'
  ) {}

  /**
   * Fetches upcoming events from the calendar
   *
   * @param lookAheadHours - Number of hours to look ahead (default: 1)
   * @returns Promise resolving to array of CalendarEvents
   * @throws CalendarApiError on API errors
   */
  async fetchUpcomingEvents(lookAheadHours: number = 1): Promise<CalendarEvent[]> {
    // Ensure we have a valid token before making API call
    await this.ensureAuthenticated();

    const now = new Date();
    const timeMax = new Date(now.getTime() + lookAheadHours * 60 * 60 * 1000);

    try {
      console.log(
        `Fetching events from ${now.toISOString()} to ${timeMax.toISOString()} ` +
          `(calendar: ${this.calendarId})`
      );

      // Calendar API v3 events.list, called through the OAuth client (adds auth, refreshes tokens)
      const list = () =>
        this.authManager.getClient().request<GoogleCalendarEventList>({
          url: `${this.apiUrl}/calendar/v3/calendars/${encodeURIComponent(this.calendarId)}/events`,
          params: {
            timeMin: now.toISOString(),
            timeMax: timeMax.toISOString(),
            singleEvents: true, // Expand recurring events
            orderBy: 'startTime',
            maxResults: this.maxResults,
            // Ask Google only for what the alert uses (matches the privacy policy)
            fields: EVENT_FIELDS,
          },
          // Without a limit a hung request never settles (gaxios has no default timeout)
          timeout: 30 * 1000,
        });

      let response;
      try {
        response = await list();
      } catch (error) {
        if ((error as { response?: { status?: number } })?.response?.status !== 401) throw error;
        // Rejected before its expiry: access was revoked (e.g. removed in the Google account).
        // The library only refreshes on 401 for tokens without an expiry, so refresh here: a
        // revoked sign-in gets invalid_grant, which clears the tokens and asks to sign in again.
        await this.refreshOrThrow();
        response = await list();
      }

      const googleEventList = response.data;

      if (!googleEventList.items) {
        console.log('No events found in calendar');
        return [];
      }

      // Convert Google Calendar events to our format
      const events = mapGoogleEventListToCalendarEvents(googleEventList);

      console.log(`Fetched ${events.length} events from Google Calendar`);

      return events;
    } catch (error) {
      throw this.handleApiError(error);
    }
  }

  /**
   * Ensures the client is authenticated before making API calls.
   * Refreshes the token if needed.
   *
   * @throws CalendarApiError if authentication fails
   */
  private async ensureAuthenticated(): Promise<void> {
    try {
      await this.authManager.ensureValidToken();
    } catch (error) {
      throw new CalendarApiError(
        'Failed to authenticate with Google Calendar',
        'UNAUTHORIZED',
        401,
        error
      );
    }
  }

  /**
   * Refreshes the access token, as an UNAUTHORIZED CalendarApiError if that fails
   */
  private async refreshOrThrow(): Promise<void> {
    try {
      await this.authManager.refreshAccessToken();
    } catch (error) {
      throw new CalendarApiError('Failed to refresh the access token', 'UNAUTHORIZED', 401, error);
    }
  }

  /**
   * Handles API errors and converts them to typed CalendarApiError
   *
   * @param error - The error from the API call
   * @returns CalendarApiError with appropriate type
   */
  private handleApiError(error: unknown): CalendarApiError {
    if (error instanceof CalendarApiError) return error;

    // Check if it's a Google API error with response
    if (error && typeof error === 'object' && 'response' in error) {
      const apiError = error as {
        response?: { status?: number; data?: { error?: { message?: string } } };
      };
      const status = apiError.response?.status;
      const message = apiError.response?.data?.error?.message || 'API error';

      switch (status) {
        case 401:
          return new CalendarApiError(
            'Authentication failed. Please re-authenticate.',
            'UNAUTHORIZED',
            401,
            error
          );
        case 403:
          return new CalendarApiError(
            'Access denied. This may be due to rate limiting or insufficient permissions.',
            'FORBIDDEN',
            403,
            error
          );
        case 404:
          return new CalendarApiError(
            `Calendar "${this.calendarId}" not found.`,
            'NOT_FOUND',
            404,
            error
          );
        default:
          return new CalendarApiError(message, 'UNKNOWN', status, error);
      }
    }

    // Check for network errors
    if (error && typeof error === 'object' && 'code' in error) {
      const networkError = error as { code?: string; message?: string };
      if (
        networkError.code === 'ENOTFOUND' ||
        networkError.code === 'ECONNREFUSED' ||
        networkError.code === 'ETIMEDOUT'
      ) {
        return new CalendarApiError(
          'Network error. Please check your internet connection.',
          'NETWORK',
          undefined,
          error
        );
      }
    }

    // Generic error
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return new CalendarApiError(message, 'UNKNOWN', undefined, error);
  }
}
