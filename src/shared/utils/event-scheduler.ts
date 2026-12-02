import { TIMING } from '../config.js';

/**
 * Determines whether the overlay should be shown for an event.
 * Shows overlay from ALERT_WINDOW_MS before the event start until LATE_ALERT_MS after it.
 *
 * @param eventStartIso - ISO timestamp for when the event starts
 * @param nowIso - ISO timestamp for current time
 * @returns True if overlay should be shown, false otherwise
 */
export function shouldShowOverlay(eventStartIso: string, nowIso: string): boolean {
  const eventStart = new Date(eventStartIso).getTime();
  const now = new Date(nowIso).getTime();
  if (isNaN(eventStart) || isNaN(now)) return false;
  const diffMs = eventStart - now;
  return diffMs <= TIMING.ALERT_WINDOW_MS && diffMs > -TIMING.LATE_ALERT_MS;
}
