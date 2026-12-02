import { describe, it, expect } from 'vitest';
import { formatRelativeTime, formatScheduledTime } from '../src/shared/utils/time-utils';

describe('formatRelativeTime', () => {
  describe('future events', () => {
    it.each([
      {
        name: '5 hours 30 minutes in future',
        now: new Date('2025-01-01T10:00:00.000Z'),
        eventTime: new Date('2025-01-01T15:30:00.000Z'),
        expectedParts: ['5h', '30m', 'Starts in'],
      },
      {
        name: '3 minutes 45 seconds in future',
        now: new Date('2025-01-01T10:00:00.000Z'),
        eventTime: new Date('2025-01-01T10:03:45.000Z'),
        expectedParts: ['3m', '45s', 'Starts in'],
      },
      {
        name: '30 seconds in future',
        now: new Date('2025-01-01T10:00:00.000Z'),
        eventTime: new Date('2025-01-01T10:00:30.000Z'),
        expectedParts: ['30s', 'Starts in'],
      },
    ])('should format $name correctly', ({ now, eventTime, expectedParts }) => {
      const result = formatRelativeTime(eventTime.toISOString(), now);
      expectedParts.forEach((part) => {
        expect(result).toContain(part);
      });
    });

    it('should say "Starting now" for events less than 5 seconds away', () => {
      const now = new Date('2025-01-01T10:00:00.000Z');
      const eventTime = new Date('2025-01-01T10:00:03.000Z');
      const result = formatRelativeTime(eventTime.toISOString(), now);
      expect(result).toBe('Starting now');
    });

    it('should not show hours when duration is less than 1 hour', () => {
      const now = new Date('2025-01-01T10:00:00.000Z');
      const eventTime = new Date('2025-01-01T10:45:30.000Z');
      const result = formatRelativeTime(eventTime.toISOString(), now);
      expect(result).not.toContain('h');
      expect(result).toContain('45m');
    });

    it('should not show minutes when duration is less than 1 minute', () => {
      const now = new Date('2025-01-01T10:00:00.000Z');
      const eventTime = new Date('2025-01-01T10:00:45.000Z');
      const result = formatRelativeTime(eventTime.toISOString(), now);
      expect(result).not.toContain('m');
      expect(result).toContain('45s');
    });
  });

  describe('past events', () => {
    it('should format past events with "ago"', () => {
      const now = new Date('2025-01-01T10:00:00.000Z');
      const eventTime = new Date('2025-01-01T09:57:30.000Z');
      const result = formatRelativeTime(eventTime.toISOString(), now);
      expect(result).toContain('2m');
      expect(result).toContain('30s');
      expect(result).toContain('ago');
    });
  });

  describe('edge cases', () => {
    it('should return empty string for invalid date', () => {
      const now = new Date('2025-01-01T10:00:00.000Z');
      const result = formatRelativeTime('invalid-date', now);
      expect(result).toBe('');
    });

    it('should use current time when now parameter is not provided', () => {
      const futureTime = new Date(Date.now() + 60000).toISOString();
      const result = formatRelativeTime(futureTime);
      expect(result).toBeTruthy();
      expect(typeof result).toBe('string');
    });
  });
});

describe('formatScheduledTime', () => {
  describe('valid time ranges', () => {
    it.each([
      {
        name: 'morning time range',
        start: '2025-01-01T10:00:00.000Z',
        end: '2025-01-01T10:30:00.000Z',
      },
      {
        name: 'afternoon time range',
        start: '2025-01-01T14:00:00.000Z',
        end: '2025-01-01T16:30:00.000Z',
      },
    ])('should format $name with separator', ({ start, end }) => {
      const result = formatScheduledTime(start, end);
      expect(result).toContain(' - ');
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('invalid inputs', () => {
    it.each([
      {
        name: 'invalid start time',
        start: 'invalid',
        end: '2025-01-01T10:30:00.000Z',
      },
      {
        name: 'invalid end time',
        start: '2025-01-01T10:00:00.000Z',
        end: 'invalid',
      },
      {
        name: 'both times invalid',
        start: 'invalid-start',
        end: 'invalid-end',
      },
    ])('should return empty string for $name', ({ start, end }) => {
      const result = formatScheduledTime(start, end);
      expect(result).toBe('');
    });
  });
});
