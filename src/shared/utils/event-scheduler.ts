import { TIMING } from '../config.js';

/**
 * Determines whether the overlay should be shown for an event.
 * Shows overlay from `leadMs` before the event start until LATE_ALERT_MS after it.
 *
 * @param eventStartIso - ISO timestamp for when the event starts
 * @param nowIso - ISO timestamp for current time
 * @param leadMs - How long before the start the alert appears
 * @returns True if overlay should be shown, false otherwise
 */
export function shouldShowOverlay(
  eventStartIso: string,
  nowIso: string,
  leadMs: number = TIMING.DEFAULT_ALERT_LEAD_MINUTES * 60_000
): boolean {
  const eventStart = new Date(eventStartIso).getTime();
  const now = new Date(nowIso).getTime();
  if (isNaN(eventStart) || isNaN(now)) return false;
  const diffMs = eventStart - now;
  return diffMs <= leadMs && diffMs > -TIMING.LATE_ALERT_MS;
}
