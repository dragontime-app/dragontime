/**
 * Calendar Service
 *
 * Centralized service for managing calendar events in the main process.
 * Responsibilities:
 * - Periodically sync events from Google Calendar API
 * - Monitor events for upcoming alerts
 * - Track alert state for each event (shown, snoozed, dismissed)
 * - Notify renderer process when alerts should be shown
 */

import type { BrowserWindow } from 'electron';
import type { CalendarEvent } from '../../shared/types.js';
import { shouldShowOverlay } from '../../shared/utils/event-scheduler.js';
import { IPC_CHANNELS } from '../../shared/ipc-channels.js';
import { TIMING } from '../../shared/config.js';

/**
 * Configuration for calendar synchronization intervals
 */
const SYNC_CONFIG = {
  /** Interval to fetch events from Google Calendar API (2 minutes) */
  SYNC_INTERVAL_MS: 2 * 60 * 1000,

  /** Interval to check for alerts (5 seconds) */
  ALERT_CHECK_INTERVAL_MS: 5 * 1000,

  /** Time before event start to show snooze alert (1 minute) */
  SNOOZE_ALERT_TIME_MS: 1 * 60 * 1000,

  /** Report "not syncing" when no sync has succeeded for this long (a few failed attempts) */
  STALE_AFTER_MS: 10 * 60 * 1000,
} as const;

/**
 * Alert state for a calendar event
 */
type AlertState = 'shown' | 'snoozed' | 'dismissed';

/**
 * Tracked alert information for an event
 */
interface AlertedEventInfo {
  event: CalendarEvent;
  state: AlertState;
  /** For snoozed events: timestamp when to re-alert (1 min before event) */
  snoozeUntil?: number;
}

/**
 * Function type for fetching events from Google Calendar API
 */
export type EventFetcher = () => Promise<CalendarEvent[]>;

/**
 * CalendarService manages the lifecycle of calendar events and alerts.
 *
 * Features:
 * - Periodic sync with Google Calendar API
 * - In-memory event storage
 * - Alert state tracking (shown, snoozed, dismissed)
 * - Automatic cleanup of old events and alert history
 */
export class CalendarService {
  private events: CalendarEvent[] = [];
  private alertedEvents = new Map<string, AlertedEventInfo>();
  private syncIntervalId: NodeJS.Timeout | null = null;
  private checkIntervalId: NodeJS.Timeout | null = null;
  private window: BrowserWindow | null = null;
  private eventFetcher: EventFetcher;
  private syncIntervalMs: number;
  private isRunning = false;
  /** When the last sync succeeded, or when the service started if none has yet */
  private lastSuccessAt = 0;
  /** Last health sent to the renderer, so it is only sent on change */
  private reportedHealthy = true;
  /** Alert for events shown as "Free" in Google Calendar (off: they never alert) */
  alertFreeEvents = false;
  /** How many minutes before an event its alert appears */
  alertLeadMinutes: number = TIMING.DEFAULT_ALERT_LEAD_MINUTES;

  /**
   * Creates a new CalendarService instance
   *
   * @param eventFetcher - Function that fetches events from the calendar API
   * @param syncIntervalMs - How often to fetch events (default: 2 minutes)
   */
  constructor(eventFetcher: EventFetcher, syncIntervalMs: number = SYNC_CONFIG.SYNC_INTERVAL_MS) {
    this.eventFetcher = eventFetcher;
    this.syncIntervalMs = syncIntervalMs;
  }

  /**
   * Sets the browser window for sending IPC messages
   *
   * @param window - The BrowserWindow to send events to
   */
  setWindow(window: BrowserWindow): void {
    this.window = window;
  }

  /**
   * Starts the calendar service
   * - Performs initial sync
   * - Starts periodic sync loop (every 2 minutes by default)
   * - Starts alert check loop (every 5 seconds)
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('CalendarService is already running');
      return;
    }

    console.log('Starting CalendarService...');
    this.isRunning = true;
    this.lastSuccessAt = Date.now(); // grace period: the network may still be coming up at login

    // Perform initial sync
    await this.syncWithCalendar();

    // Start periodic sync
    this.syncIntervalId = setInterval(() => {
      this.syncWithCalendar().catch((error) => {
        console.error('Error during calendar sync:', error);
      });
    }, this.syncIntervalMs);

    // Start alert checking
    this.checkIntervalId = setInterval(() => {
      this.checkForAlerts();
    }, SYNC_CONFIG.ALERT_CHECK_INTERVAL_MS);

    console.log(
      `CalendarService started (sync: ${this.syncIntervalMs / 1000}s, ` +
        `check: ${SYNC_CONFIG.ALERT_CHECK_INTERVAL_MS / 1000}s)`
    );
  }

  /**
   * Stops the calendar service
   * - Clears sync interval
   * - Clears alert check interval
   * - Clears in-memory data
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    console.log('Stopping CalendarService...');

    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
    }

    if (this.checkIntervalId) {
      clearInterval(this.checkIntervalId);
      this.checkIntervalId = null;
    }

    this.events = [];
    this.alertedEvents.clear();
    this.isRunning = false;
    // Signed out: the auth status tells the renderer; don't also report a sync problem
    this.reportedHealthy = true;
    this.window?.webContents.send(IPC_CHANNELS.SYNC_STATUS_CHANGED, true);

    console.log('CalendarService stopped');
  }

  /**
   * Fetches events from Google Calendar API and updates in-memory storage
   * Also performs cleanup of old alerted event IDs
   */
  private async syncWithCalendar(): Promise<void> {
    try {
      console.log('Syncing with calendar...');
      const fetchedEvents = await this.eventFetcher();

      this.events = fetchedEvents;
      this.lastSuccessAt = Date.now();
      console.log(`Synced ${this.events.length} events`);

      // Clean up alerted event IDs for events that no longer exist
      this.cleanupAlertedEvents();
    } catch (error) {
      console.error('Failed to sync with calendar:', error);
      // Keep existing events on error - don't clear them
    }
    this.reportHealth();
  }

  /**
   * Whether syncing works: a sync succeeded recently. A few failed attempts (e.g. the network
   * coming back after sleep) don't count yet.
   */
  isSyncHealthy(): boolean {
    return Date.now() - this.lastSuccessAt < SYNC_CONFIG.STALE_AFTER_MS;
  }

  private reportHealth(): void {
    if (!this.isRunning) return; // e.g. the wake-up sync while signed out
    const healthy = this.isSyncHealthy();
    if (healthy === this.reportedHealthy) return;
    this.reportedHealthy = healthy;
    this.window?.webContents.send(IPC_CHANNELS.SYNC_STATUS_CHANGED, healthy);
  }

  /**
   * Checks all events to see if any should trigger an alert
   * - Respects event states (shown, snoozed, dismissed)
   * - Re-alerts snoozed events at 1 minute before start
   * - Sends IPC message to renderer to show alert
   */
  private checkForAlerts(): void {
    if (!this.window || !this.isRunning) {
      return;
    }

    const now = new Date();
    const nowISO = now.toISOString();
    const nowTimestamp = now.getTime();

    for (const event of this.events) {
      const eventId = this.getEventId(event);
      const alertInfo = this.alertedEvents.get(eventId);

      if (event.free && !this.alertFreeEvents) continue;

      // Case 1: Event was dismissed - never alert again
      if (alertInfo?.state === 'dismissed') {
        continue;
      }

      // Case 2: Event was snoozed - check if we should re-alert (1 min before start)
      if (alertInfo?.state === 'snoozed') {
        if (alertInfo.snoozeUntil && nowTimestamp >= alertInfo.snoozeUntil) {
          console.log(`Snooze expired for event ${event.id}: re-alerting`);
          this.showAlert(event);
        }
        continue;
      }

      // Case 3: Event was already shown - don't alert again
      if (alertInfo?.state === 'shown') {
        continue;
      }

      // Case 4: New event - check if it's in the alert window (lead time before)
      if (shouldShowOverlay(event.startTime, nowISO, this.alertLeadMinutes * 60_000)) {
        this.showAlert(event);
      }
    }
  }

  /**
   * Shows an alert for the given event
   * - Tracks event state as 'shown'
   * - Sends IPC message to renderer
   *
   * @param event - The event to alert about
   */
  private showAlert(event: CalendarEvent): void {
    const eventId = this.getEventId(event);

    // Ids only: logs may be attached to public issues, so no titles or times
    console.log(`Showing alert for event ${event.id}`);

    // Track as shown
    this.alertedEvents.set(eventId, {
      event,
      state: 'shown',
    });

    // Send to renderer
    if (this.window) {
      this.window.webContents.send(IPC_CHANNELS.SHOW_EVENT_ALERT, event);
    }
  }

  /**
   * Marks an event as snoozed
   * - Calculates snooze time (1 minute before event start)
   * - Will re-alert at that time
   *
   * @param event - The event to snooze
   */
  snoozeEvent(event: CalendarEvent): void {
    const eventId = this.getEventId(event);
    const startTime = new Date(event.startTime).getTime();
    const snoozeUntil = startTime - SYNC_CONFIG.SNOOZE_ALERT_TIME_MS;

    console.log(`Event snoozed: ${event.id}`);

    this.alertedEvents.set(eventId, {
      event,
      state: 'snoozed',
      snoozeUntil,
    });
  }

  /**
   * Marks an event as dismissed
   * - Will never alert again for this event
   *
   * @param event - The event to dismiss
   */
  dismissEvent(event: CalendarEvent): void {
    const eventId = this.getEventId(event);

    console.log(`Event dismissed: ${event.id}`);

    this.alertedEvents.set(eventId, {
      event,
      state: 'dismissed',
    });
  }

  /**
   * Removes tracked alerts for events that no longer exist in the calendar
   * This prevents the alertedEvents Map from growing indefinitely
   */
  private cleanupAlertedEvents(): void {
    const currentEventIds = new Set(this.events.map((e) => this.getEventId(e)));
    const alertedCount = this.alertedEvents.size;

    // Remove alerts for events that don't correspond to current events
    for (const alertedId of this.alertedEvents.keys()) {
      if (!currentEventIds.has(alertedId)) {
        this.alertedEvents.delete(alertedId);
      }
    }

    const removedCount = alertedCount - this.alertedEvents.size;
    if (removedCount > 0) {
      console.log(`Cleaned up ${removedCount} old alerted events`);
    }
  }

  /**
   * Identifier used to track alert state. Includes startTime so a rescheduled event alerts again.
   *
   * @param event - The calendar event
   * @returns Unique identifier string
   */
  private getEventId(event: CalendarEvent): string {
    return `${event.id}@${event.startTime}`;
  }

  /**
   * The next event that hasn't started yet, if any is in the synced window (the next hour).
   */
  getNextEvent(): CalendarEvent | null {
    const start = (e: CalendarEvent) => new Date(e.startTime).getTime();
    const upcoming = this.events.filter((e) => start(e) > Date.now());
    // Timestamps, not strings: Google's ISO times can carry different UTC offsets
    return upcoming.sort((a, b) => start(a) - start(b))[0] ?? null;
  }

  /**
   * Triggers a sync now (after wake from sleep, tests)
   */
  async forceSyncNow(): Promise<void> {
    await this.syncWithCalendar();
  }

  /**
   * Manually triggers alert check (for testing/development)
   */
  forceCheckAlerts(): void {
    this.checkForAlerts();
  }
}
