import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { CalendarEvent } from '../src/shared/types';

// Minimal stand-ins for the DOM and effects the display touches
const el = () => ({ textContent: '', dataset: {}, style: {}, classList: { toggle: () => {} } });
vi.mock('../src/renderer/dom-helpers', () => ({
  panelEl: el(),
  titleEl: el(),
  scheduledTimeEl: el(),
  summaryEl: el(),
  timeEl: el(),
  statusEl: el(),
  snoozeBtn: el(),
  joinLink: el(),
  fireCanvas: el(),
  logoToggleBtn: el(),
}));
vi.mock('../src/renderer/transition-controller', () => ({
  showHUD: () => {},
  hideHUD: () => {},
  setFireVisible: () => {},
}));
vi.mock('../src/renderer/alert-effects', () => ({
  playAlertSound: () => {},
  playFireAnimation: () => Promise.resolve(),
}));
// The preload API the display calls, as the real preload exposes it
vi.stubGlobal('window', {
  overlay: {
    formatScheduledTime: () => '',
    formatRelativeTime: () => '',
    showWindow: () => {},
    setShape: () => {},
  },
});

const { showCalendarEvent, clearCalendarEvent, getCurrentEvent } =
  await import('../src/renderer/event-display');

const event = (id: string, startsInMs: number): CalendarEvent => ({
  id,
  title: id,
  summary: '',
  startTime: new Date(Date.now() + startsInMs).toISOString(),
  endTime: new Date(Date.now() + startsInMs + 30 * 60_000).toISOString(),
});

describe('overlapping alerts', () => {
  beforeEach(() => {
    while (getCurrentEvent()) clearCalendarEvent();
  });

  it('queues an alert behind an upcoming one and shows it after Snooze/Dismiss', () => {
    showCalendarEvent(event('a', 4 * 60_000));
    showCalendarEvent(event('b', 4 * 60_000));
    expect(getCurrentEvent()?.id).toBe('a');

    clearCalendarEvent();
    expect(getCurrentEvent()?.id).toBe('b');
    clearCalendarEvent();
    expect(getCurrentEvent()).toBeNull();
  });

  it('replaces an alert whose event already started', () => {
    showCalendarEvent(event('a', -60_000));
    showCalendarEvent(event('b', 4 * 60_000));
    expect(getCurrentEvent()?.id).toBe('b');
  });
});
