/**
 * Google Calendar to CalendarEvent Mapper
 *
 * This module provides utilities to convert Google Calendar API event data
 * into the application's CalendarEvent format.
 */

import type { GoogleCalendarEvent, GoogleCalendarEventList } from '../types/api-types.js';
import type { CalendarEvent } from '../../../shared/types.js';

/**
 * Converts a Google Calendar event to our application's CalendarEvent format
 *
 * @param googleEvent - Event from Google Calendar API
 * @returns CalendarEvent compatible with our application
 * @throws Error if the event doesn't have valid time information
 */
export function mapGoogleEventToCalendarEvent(googleEvent: GoogleCalendarEvent): CalendarEvent {
  // Extract start time
  const startTime = googleEvent.start.dateTime || googleEvent.start.date;
  if (!startTime) {
    throw new Error(`Event ${googleEvent.id} has no start time`);
  }

  // Extract end time
  const endTime = googleEvent.end.dateTime || googleEvent.end.date;
  if (!endTime) {
    throw new Error(`Event ${googleEvent.id} has no end time`);
  }

  // Build summary with location and description if available
  let summary = googleEvent.description || '';

  if (googleEvent.location) {
    summary = summary
      ? `${summary}\n\nLocation: ${googleEvent.location}`
      : `Location: ${googleEvent.location}`;
  }

  // Add conference link if available
  if (googleEvent.hangoutLink || googleEvent.conferenceData?.entryPoints?.[0]?.uri) {
    const conferenceLink =
      googleEvent.hangoutLink || googleEvent.conferenceData?.entryPoints?.[0]?.uri;
    const conferenceName = googleEvent.conferenceData?.conferenceSolution?.name || 'Video call';
    summary = summary
      ? `${summary}\n\n${conferenceName}: ${conferenceLink}`
      : `${conferenceName}: ${conferenceLink}`;
  }

  // Add attendees information if available
  if (googleEvent.attendees && googleEvent.attendees.length > 0) {
    const attendeeList = googleEvent.attendees
      .map((a) => `${a.displayName || a.email} (${a.responseStatus || 'unknown'})`)
      .join(', ');
    summary = summary ? `${summary}\n\nAttendees: ${attendeeList}` : `Attendees: ${attendeeList}`;
  }

  return {
    id: googleEvent.id,
    title: googleEvent.summary || 'Untitled Event',
    summary: summary.trim() || 'No additional information',
    startTime,
    endTime,
    meetLink: googleEvent.hangoutLink,
    free: googleEvent.transparency === 'transparent' || undefined,
  };
}

/**
 * Converts a list of Google Calendar events to CalendarEvents, skipping events that must
 * never alert: cancelled, all-day and declined ones. Free events are kept but flagged
 * (CalendarService decides, from the user's setting).
 *
 * @param googleEventList - Event list response from Google Calendar API
 * @returns Array of CalendarEvents
 */
export function mapGoogleEventListToCalendarEvents(
  googleEventList: GoogleCalendarEventList
): CalendarEvent[] {
  return (googleEventList.items ?? [])
    .filter((event) => {
      if (event.status === 'cancelled') return false;
      if (!event.start.dateTime) return false; // all-day

      // Never alert for events the user declined
      return !event.attendees?.some((a) => a.self && a.responseStatus === 'declined');
    })
    .map((event) => mapGoogleEventToCalendarEvent(event));
}
