/**
 * Tests for Google Calendar mapper utilities
 */

import { describe, it, expect } from 'vitest';
import type { GoogleCalendarEvent } from '../src/lib/google-calendar/types/api-types';
import {
  mapGoogleEventToCalendarEvent,
  mapGoogleEventListToCalendarEvents,
} from '../src/lib/google-calendar/api/mapper';

describe('Google Calendar Mapper', () => {
  describe('mapGoogleEventToCalendarEvent', () => {
    it('should map a basic timed event correctly', () => {
      const googleEvent: GoogleCalendarEvent = {
        kind: 'calendar#event',
        etag: '"123"',
        id: 'test-event-1',
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=test',
        created: '2025-12-01T10:00:00Z',
        updated: '2025-12-01T10:00:00Z',
        summary: 'Test Meeting',
        description: 'This is a test meeting',
        start: {
          dateTime: '2025-12-07T14:00:00Z',
          timeZone: 'America/New_York',
        },
        end: {
          dateTime: '2025-12-07T15:00:00Z',
          timeZone: 'America/New_York',
        },
      };

      const result = mapGoogleEventToCalendarEvent(googleEvent);

      expect(result.title).toBe('Test Meeting');
      expect(result.summary).toBe('This is a test meeting');
      expect(result.startTime).toBe('2025-12-07T14:00:00Z');
      expect(result.endTime).toBe('2025-12-07T15:00:00Z');
    });

    it('should include location in summary', () => {
      const googleEvent: GoogleCalendarEvent = {
        kind: 'calendar#event',
        etag: '"123"',
        id: 'test-event-2',
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=test',
        created: '2025-12-01T10:00:00Z',
        updated: '2025-12-01T10:00:00Z',
        summary: 'Team Lunch',
        location: 'Downtown Bistro',
        start: {
          dateTime: '2025-12-07T12:00:00Z',
        },
        end: {
          dateTime: '2025-12-07T13:00:00Z',
        },
      };

      const result = mapGoogleEventToCalendarEvent(googleEvent);

      expect(result.title).toBe('Team Lunch');
      expect(result.summary).toContain('Location: Downtown Bistro');
    });

    it('should include conference link in summary', () => {
      const googleEvent: GoogleCalendarEvent = {
        kind: 'calendar#event',
        etag: '"123"',
        id: 'test-event-3',
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=test',
        created: '2025-12-01T10:00:00Z',
        updated: '2025-12-01T10:00:00Z',
        summary: 'Virtual Meeting',
        hangoutLink: 'https://meet.google.com/abc-defg-hij',
        conferenceData: {
          conferenceId: 'abc-defg-hij',
          conferenceSolution: {
            name: 'Google Meet',
          },
          entryPoints: [
            {
              entryPointType: 'video',
              uri: 'https://meet.google.com/abc-defg-hij',
            },
          ],
        },
        start: {
          dateTime: '2025-12-07T14:00:00Z',
        },
        end: {
          dateTime: '2025-12-07T15:00:00Z',
        },
      };

      const result = mapGoogleEventToCalendarEvent(googleEvent);

      expect(result.summary).toContain('Google Meet');
      expect(result.summary).toContain('https://meet.google.com/abc-defg-hij');
      expect(result.meetLink).toBe('https://meet.google.com/abc-defg-hij');
    });

    it('should include attendees in summary', () => {
      const googleEvent: GoogleCalendarEvent = {
        kind: 'calendar#event',
        etag: '"123"',
        id: 'test-event-4',
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=test',
        created: '2025-12-01T10:00:00Z',
        updated: '2025-12-01T10:00:00Z',
        summary: 'Team Meeting',
        attendees: [
          {
            email: 'alice@example.com',
            displayName: 'Alice',
            responseStatus: 'accepted',
          },
          {
            email: 'bob@example.com',
            displayName: 'Bob',
            responseStatus: 'tentative',
          },
        ],
        start: {
          dateTime: '2025-12-07T14:00:00Z',
        },
        end: {
          dateTime: '2025-12-07T15:00:00Z',
        },
      };

      const result = mapGoogleEventToCalendarEvent(googleEvent);

      expect(result.summary).toContain('Attendees:');
      expect(result.summary).toContain('Alice');
      expect(result.summary).toContain('Bob');
      expect(result.summary).toContain('accepted');
      expect(result.summary).toContain('tentative');
    });

    it('should handle all-day events', () => {
      const googleEvent: GoogleCalendarEvent = {
        kind: 'calendar#event',
        etag: '"123"',
        id: 'test-event-5',
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=test',
        created: '2025-12-01T10:00:00Z',
        updated: '2025-12-01T10:00:00Z',
        summary: 'All Day Event',
        start: {
          date: '2025-12-07',
        },
        end: {
          date: '2025-12-08',
        },
      };

      const result = mapGoogleEventToCalendarEvent(googleEvent);

      expect(result.title).toBe('All Day Event');
      expect(result.startTime).toBe('2025-12-07');
      expect(result.endTime).toBe('2025-12-08');
    });

    it('should throw error if event has no start time', () => {
      const googleEvent = {
        kind: 'calendar#event',
        id: 'invalid-event',
        summary: 'Invalid Event',
        start: {},
        end: { dateTime: '2025-12-07T15:00:00Z' },
      } as GoogleCalendarEvent;

      expect(() => mapGoogleEventToCalendarEvent(googleEvent)).toThrow(
        'Event invalid-event has no start time'
      );
    });

    it('should handle events without description', () => {
      const googleEvent: GoogleCalendarEvent = {
        kind: 'calendar#event',
        etag: '"123"',
        id: 'test-event-6',
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=test',
        created: '2025-12-01T10:00:00Z',
        updated: '2025-12-01T10:00:00Z',
        summary: 'Simple Event',
        start: {
          dateTime: '2025-12-07T14:00:00Z',
        },
        end: {
          dateTime: '2025-12-07T15:00:00Z',
        },
      };

      const result = mapGoogleEventToCalendarEvent(googleEvent);

      expect(result.title).toBe('Simple Event');
      expect(result.summary).toBe('No additional information');
    });
  });

  describe('mapGoogleEventListToCalendarEvents', () => {
    it('should filter out cancelled events by default', () => {
      const eventList = {
        kind: 'calendar#events' as const,
        etag: '"123"',
        summary: 'Test Calendar',
        updated: '2025-12-01T10:00:00Z',
        timeZone: 'UTC',
        items: [
          createMockGoogleEvent('1', 'Active Event', 'confirmed'),
          createMockGoogleEvent('2', 'Cancelled Event', 'cancelled'),
        ],
      };

      const result = mapGoogleEventListToCalendarEvents(eventList);

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Active Event');
    });

    it('should filter out all-day events by default', () => {
      const eventList = {
        kind: 'calendar#events' as const,
        etag: '"123"',
        summary: 'Test Calendar',
        updated: '2025-12-01T10:00:00Z',
        timeZone: 'UTC',
        items: [
          createMockGoogleEvent('1', 'Timed Event', 'confirmed', true),
          createMockGoogleEvent('2', 'All Day Event', 'confirmed', false),
        ],
      };

      const result = mapGoogleEventListToCalendarEvents(eventList);

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Timed Event');
    });

    it('should skip declined events, flag free ones, and keep the Google id', () => {
      const declined = createMockGoogleEvent('2', 'Declined', 'confirmed');
      declined.attendees = [
        { email: 'other@example.com', responseStatus: 'accepted' },
        { email: 'me@example.com', self: true, responseStatus: 'declined' },
      ];
      const free = {
        ...createMockGoogleEvent('3', 'Free', 'confirmed'),
        transparency: 'transparent' as const,
      };
      const othersDeclined = createMockGoogleEvent('4', 'Others declined', 'confirmed');
      othersDeclined.attendees = [{ email: 'other@example.com', responseStatus: 'declined' }];

      const result = mapGoogleEventListToCalendarEvents({
        kind: 'calendar#events' as const,
        etag: '"123"',
        summary: 'Test Calendar',
        updated: '2025-12-01T10:00:00Z',
        timeZone: 'UTC',
        items: [createMockGoogleEvent('1', 'Busy', 'confirmed'), declined, free, othersDeclined],
      });

      expect(result.map((e) => [e.id, !!e.free])).toEqual([
        ['1', false],
        ['3', true],
        ['4', false],
      ]);
    });
  });
});

// Helper function to create mock Google Calendar events
function createMockGoogleEvent(
  id: string,
  summary: string,
  status: 'confirmed' | 'tentative' | 'cancelled',
  timed: boolean = true,
  startTime: string = '2025-12-07T14:00:00Z',
  location?: string
): GoogleCalendarEvent {
  return {
    kind: 'calendar#event',
    etag: `"${id}"`,
    id,
    status,
    htmlLink: `https://calendar.google.com/event?eid=${id}`,
    created: '2025-12-01T10:00:00Z',
    updated: '2025-12-01T10:00:00Z',
    summary,
    location,
    start: timed ? { dateTime: startTime, timeZone: 'UTC' } : { date: startTime.split('T')[0] },
    end: timed
      ? {
          dateTime: new Date(new Date(startTime).getTime() + 3600000).toISOString(),
          timeZone: 'UTC',
        }
      : { date: new Date(new Date(startTime).getTime() + 86400000).toISOString().split('T')[0] },
  };
}
