/**
 * Google Calendar API v3 Type Definitions
 *
 * Only the event fields DragonTime requests from Google (see EVENT_FIELDS in client.ts).
 * The privacy policy lists the same fields: add one here only together with the policy.
 *
 * Based on: https://developers.google.com/calendar/api/v3/reference/events
 */

export interface GoogleCalendarEventList {
  items?: GoogleCalendarEvent[];
}

export interface GoogleCalendarEvent {
  id: string;
  status?: 'confirmed' | 'tentative' | 'cancelled';
  summary?: string;
  description?: string;
  location?: string;
  start: GoogleCalendarDateTime;
  end: GoogleCalendarDateTime;
  hangoutLink?: string;
  conferenceData?: {
    conferenceSolution?: { name?: string };
    entryPoints?: { uri?: string }[];
  };
  transparency?: 'opaque' | 'transparent';
  attendees?: {
    email?: string;
    displayName?: string;
    self?: boolean;
    responseStatus?: string;
  }[];
}

export interface GoogleCalendarDateTime {
  date?: string; // Format: "yyyy-mm-dd" for all-day events
  dateTime?: string; // RFC3339 format: "2025-12-07T14:00:00-05:00"
}
