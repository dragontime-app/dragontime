import { describe, it, expect } from 'vitest';
import { shouldShowOverlay } from '../src/shared/utils/event-scheduler';

function iso(date: Date) {
  return date.toISOString();
}

describe('shouldShowOverlay', () => {
  const eventStart = new Date('2025-01-01T12:00:00.000Z');

  describe('within alert window (5 minutes before to 5 minutes after start)', () => {
    it.each([
      {
        name: 'exactly 5 minutes before',
        minutesBefore: 5,
        expected: true,
      },
      {
        name: '4 minutes before',
        minutesBefore: 4,
        expected: true,
      },
      {
        name: '2 minutes before',
        minutesBefore: 2,
        expected: true,
      },
      {
        name: '1 second before',
        secondsBefore: 1,
        expected: true,
      },
      {
        name: 'at event start time',
        secondsBefore: 0,
        expected: true,
      },
      {
        name: '4 minutes after start (e.g. woke from sleep)',
        minutesBefore: -4,
        expected: true,
      },
    ])('should return $expected when $name', ({ minutesBefore, secondsBefore, expected }) => {
      const timeOffset = minutesBefore ? minutesBefore * 60 * 1000 : (secondsBefore || 0) * 1000;
      const now = new Date(eventStart.getTime() - timeOffset);
      const result = shouldShowOverlay(iso(eventStart), iso(now));
      expect(result).toBe(expected);
    });
  });

  describe('outside alert window', () => {
    it.each([
      {
        name: '6 minutes before (too early)',
        minutesBefore: 6,
        expected: false,
      },
      {
        name: '5 minutes after start (too late)',
        minutesAfter: 5,
        expected: false,
      },
      {
        name: '6 minutes after start',
        minutesAfter: 6,
        expected: false,
      },
    ])('should return false when $name', ({ minutesBefore, minutesAfter, expected }) => {
      let now: Date;
      if (minutesBefore !== undefined) {
        now = new Date(eventStart.getTime() - minutesBefore * 60 * 1000);
      } else if (minutesAfter) {
        now = new Date(eventStart.getTime() + minutesAfter * 60 * 1000);
      } else {
        now = eventStart;
      }
      const result = shouldShowOverlay(iso(eventStart), iso(now));
      expect(result).toBe(expected);
    });
  });

  describe('invalid inputs', () => {
    it.each([
      {
        name: 'invalid event start time',
        eventStartIso: 'invalid-date',
        nowIso: iso(new Date()),
      },
      {
        name: 'invalid now time',
        eventStartIso: iso(eventStart),
        nowIso: 'invalid-date',
      },
      {
        name: 'both times invalid',
        eventStartIso: 'invalid-start',
        nowIso: 'invalid-now',
      },
    ])('should return false for $name', ({ eventStartIso, nowIso }) => {
      const result = shouldShowOverlay(eventStartIso, nowIso);
      expect(result).toBe(false);
    });
  });
  it('uses a custom lead time', () => {
    const now = '2026-12-08T10:00:00.000Z';
    expect(shouldShowOverlay('2026-12-08T10:10:00.000Z', now, 10 * 60_000)).toBe(true);
    expect(shouldShowOverlay('2026-12-08T10:10:01.000Z', now, 10 * 60_000)).toBe(false);
    expect(shouldShowOverlay('2026-12-08T10:03:00.000Z', now, 2 * 60_000)).toBe(false);
  });
});
