import type { CalendarEvent } from '../shared/types.js';
import { TIMING } from '../shared/config.js';
import {
  panelEl,
  titleEl,
  scheduledTimeEl,
  summaryEl,
  timeEl,
  statusEl,
  snoozeBtn,
  joinLink,
  fireCanvas,
  logoToggleBtn,
} from './dom-helpers.js';
import { showHUD, hideHUD, setFireVisible } from './transition-controller.js';
import { playAlertSound, playFireAnimation } from './alert-effects.js';

/**
 * Manages the event display state and relative time updates.
 * Handles the transition between idle and active states.
 */

let isActive = false;
let currentEvent: CalendarEvent | null = null;
/** Alerts that arrived while another not-yet-started alert was on screen */
const pendingEvents: CalendarEvent[] = [];
let relativeTimeInterval: ReturnType<typeof setInterval> | null = null;
let fireRunning = false;

/**
 * Updates the relative time display for the current event.
 * Also updates snooze button visibility as time progresses.
 */
function updateRelativeTime(): void {
  if (currentEvent) {
    timeEl.textContent = window.overlay.formatRelativeTime(currentEvent.startTime);
    statusEl.dataset.tone = getStatusTone(currentEvent);
    // Continuously check if snooze button should be hidden as time passes
    updateSnoozeButtonVisibility(currentEvent);
  }
}

/**
 * Status pill colour: upcoming (lavender), starting within a minute (yellow), started (red, warning icon).
 */
function getStatusTone(event: CalendarEvent): 'upcoming' | 'now' | 'started' {
  const msUntilStart = new Date(event.startTime).getTime() - Date.now();
  if (msUntilStart >= 60 * 1000) return 'upcoming';
  if (msUntilStart > -TIMING.STARTING_NOW_THRESHOLD_MS) return 'now';
  return 'started';
}

/**
 * Starts the interval to auto-update the relative time.
 */
function startRelativeTimeUpdates(): void {
  stopRelativeTimeUpdates();
  updateRelativeTime(); // Update immediately
  relativeTimeInterval = setInterval(updateRelativeTime, TIMING.RELATIVE_TIME_UPDATE_INTERVAL_MS);
}

/**
 * Stops the relative time update interval.
 */
function stopRelativeTimeUpdates(): void {
  if (relativeTimeInterval !== null) {
    clearInterval(relativeTimeInterval);
    relativeTimeInterval = null;
  }
}

/**
 * Updates snooze button visibility based on event timing.
 * Hides snooze button if less than 1 minute until event starts.
 *
 * @param event - The calendar event
 */
function updateSnoozeButtonVisibility(event: CalendarEvent): void {
  const now = new Date();
  const startTime = new Date(event.startTime);
  const timeUntilStart = startTime.getTime() - now.getTime();
  const oneMinuteMs = 60 * 1000;

  // Hide snooze button if less than 1 minute remaining
  const shouldHideSnooze = timeUntilStart < oneMinuteMs;

  if (shouldHideSnooze) {
    snoozeBtn.style.display = 'none';
  } else {
    snoozeBtn.style.display = '';
  }
}

/**
 * Sets the active/idle state of the HUD.
 * Uses the transition controller to handle window resizing.
 *
 * @param active - If true, shows the HUD; if false, hides it
 */
export function setActive(active: boolean): void {
  if (isActive === active) return;
  isActive = active;
  panelEl.classList.toggle('alerting', active);

  if (active) {
    showHUD();
  } else {
    hideHUD();
  }
}

/**
 * Gets the current active state.
 * @returns True if HUD is in active state
 */
export function getIsActive(): boolean {
  return isActive;
}

/**
 * Gets the currently displayed event.
 * @returns The current CalendarEvent or null if none is displayed
 */
export function getCurrentEvent(): CalendarEvent | null {
  return currentEvent;
}

/**
 * Displays a calendar event in the HUD.
 * Updates all HUD elements and brings overlay to front.
 * If an alert for an event that hasn't started yet is on screen, this one waits until
 * that alert is snoozed or dismissed; an alert for an already started event is replaced.
 * @param event - The calendar event to display
 */
export function showCalendarEvent(event: CalendarEvent): void {
  if (currentEvent && new Date(currentEvent.startTime).getTime() > Date.now()) {
    pendingEvents.push(event);
    return;
  }

  currentEvent = event;
  titleEl.textContent = event.title;
  scheduledTimeEl.textContent = window.overlay.formatScheduledTime(event.startTime, event.endTime);
  summaryEl.textContent = event.summary;
  joinLink.href = event.meetLink ?? '';
  joinLink.hidden = !event.meetLink;
  startRelativeTimeUpdates();

  // Hide snooze button if less than 1 minute until event starts
  updateSnoozeButtonVisibility(event);

  setActive(true);
  window.overlay.showWindow();

  // The dragon breathes fire as the card slides in
  playAlertSound();
  if (!fireRunning) {
    fireRunning = true;
    setFireVisible(true);
    void playFireAnimation(fireCanvas, logoToggleBtn).finally(() => {
      fireRunning = false;
      setFireVisible(false);
    });
  }
}

/**
 * Clears the calendar event display and returns to idle state.
 * Resets all HUD content to default values.
 */
export function clearCalendarEvent(): void {
  currentEvent = null;
  stopRelativeTimeUpdates();
  titleEl.textContent = 'Default Title';
  scheduledTimeEl.textContent = 'Default scheduledTime';
  summaryEl.textContent = 'Default Summary';
  timeEl.textContent = 'Default relativeTime';
  setActive(false);

  const next = pendingEvents.shift();
  if (next) showCalendarEvent(next);
}

/**
 * Initializes the event display in idle state.
 * Should be called once on DOMContentLoaded.
 */
export function initializeEventDisplay(): void {
  // Initial idle state (bypass setActive guard)
  isActive = true;
  clearCalendarEvent();

  // Note: Initial resize is handled by renderer.ts via initializeTransitionController
}
