import { describe, it, expect, vi, afterEach } from 'vitest';
import type { BrowserWindow } from 'electron';
import { CalendarService } from '../src/main/services/calendar-service';
import type { CalendarEvent } from '../src/shared/types';

const event = (id: string, startsInMs: number, title = id): CalendarEvent => ({
  id,
  title,
  summary: '',
  startTime: new Date(Date.now() + startsInMs).toISOString(),
  endTime: new Date(Date.now() + startsInMs + 30 * 60_000).toISOString(),
});

async function serviceWith(events: () => CalendarEvent[]) {
  const send = vi.fn();
  const service = new CalendarService(async () => events());
  service.setWindow({ webContents: { send } } as unknown as BrowserWindow);
  await service.start();
  const alertedIds = () => send.mock.calls.map(([, e]) => (e as CalendarEvent).id);
  return { service, alertedIds };
}

describe('CalendarService alerts', () => {
  let service: CalendarService;
  afterEach(() => service?.stop());

  it('alerts each event once, keyed by id (same title and time are distinct)', async () => {
    const events = [event('a', 2 * 60_000, 'Standup'), event('b', 2 * 60_000, 'Standup')];
    let alertedIds;
    ({ service, alertedIds } = await serviceWith(() => events));

    service.forceCheckAlerts();
    service.forceCheckAlerts();
    expect(alertedIds()).toEqual(['a', 'b']);
  });

  it('does not alert events outside the window, or dismissed ones', async () => {
    const soon = event('soon', 2 * 60_000);
    let alertedIds;
    ({ service, alertedIds } = await serviceWith(() => [soon, event('later', 30 * 60_000)]));

    service.dismissEvent(soon);
    service.forceCheckAlerts();
    expect(alertedIds()).toEqual([]);
  });

  it('re-alerts a rescheduled event', async () => {
    let events = [event('a', 2 * 60_000)];
    let alertedIds;
    ({ service, alertedIds } = await serviceWith(() => events));
    service.forceCheckAlerts();

    events = [event('a', 4 * 60_000)];
    await service.forceSyncNow();
    service.forceCheckAlerts();
    expect(alertedIds()).toEqual(['a', 'a']);
  });

  it('re-alerts a snoozed event 1 minute before it starts', async () => {
    vi.useFakeTimers();
    const soon = event('a', 3 * 60_000);
    let alertedIds;
    ({ service, alertedIds } = await serviceWith(() => [soon]));
    service.forceCheckAlerts();
    service.snoozeEvent(soon);

    service.forceCheckAlerts();
    expect(alertedIds()).toEqual(['a']);
    vi.setSystemTime(Date.now() + 2 * 60_000 + 1000);
    service.forceCheckAlerts();
    expect(alertedIds()).toEqual(['a', 'a']);
    vi.useRealTimers();
  });
});

describe('CalendarService free events', () => {
  it('skips events shown as Free unless the user turned their alerts on', async () => {
    const free = { ...event('free', 2 * 60_000), free: true };
    const { service, alertedIds } = await serviceWith(() => [free, event('busy', 2 * 60_000)]);

    service.forceCheckAlerts();
    expect(alertedIds()).toEqual(['busy']);

    service.alertFreeEvents = true;
    service.forceCheckAlerts();
    expect(alertedIds()).toEqual(['busy', 'free']);
    service.stop();
  });
});

describe('CalendarService next event', () => {
  it('returns the soonest event that has not started, whatever the UTC offset', async () => {
    const at = (ms: number, offset: string) => {
      // Same instant written with an offset, as Google does for other time zones
      const d = new Date(Date.now() + ms);
      const sign = offset.startsWith('-') ? -1 : 1;
      const [h, m] = offset.slice(1).split(':').map(Number);
      const local = new Date(d.getTime() + sign * (h * 60 + m) * 60_000);
      return local.toISOString().replace('Z', offset);
    };
    const started = { ...event('started', -60_000) };
    const later = { ...event('later', 30 * 60_000), startTime: at(30 * 60_000, '-05:00') };
    const sooner = { ...event('sooner', 10 * 60_000), startTime: at(10 * 60_000, '+09:00') };
    const { service } = await serviceWith(() => [started, later, sooner]);

    expect(service.getNextEvent()?.id).toBe('sooner');
    service.stop();
  });
});

describe('CalendarService sync health', () => {
  it('reports "not syncing" only after 10 minutes without a successful sync, then recovers', async () => {
    vi.useFakeTimers();
    let failing = false;
    const send = vi.fn();
    const service = new CalendarService(async () => {
      if (failing) throw new Error('offline');
      return [];
    });
    service.setWindow({ webContents: { send } } as unknown as BrowserWindow);
    await service.start();
    const health = () =>
      send.mock.calls.filter(([channel]) => channel === 'sync-status-changed').map(([, h]) => h);

    failing = true;
    vi.setSystemTime(Date.now() + 4 * 60_000);
    await service.forceSyncNow();
    expect(health()).toEqual([]); // a few failures are fine

    vi.setSystemTime(Date.now() + 7 * 60_000);
    await service.forceSyncNow();
    expect(health()).toEqual([false]);

    failing = false;
    await service.forceSyncNow();
    expect(health()).toEqual([false, true]);
    service.stop();
    vi.useRealTimers();
  });
});
