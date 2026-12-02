import { TIMING, DISPLAY } from '../config.js';

/**
 * Formats the time difference between now and an event start time as a human-readable string.
 * @param startTime - ISO timestamp for event start
 * @param now - Current time (defaults to new Date())
 * @returns Formatted string like "Starts in 4m 32s", "Started 2m ago", or "Starting now"
 */
export function formatRelativeTime(startTime: string, now: Date = new Date()): string {
  const start = new Date(startTime);

  if (isNaN(start.getTime())) {
    return '';
  }

  const diffMs = start.getTime() - now.getTime();
  const absDiffMs = Math.abs(diffMs);

  // Less than configured threshold - consider it "now"
  if (absDiffMs < TIMING.STARTING_NOW_THRESHOLD_MS) {
    return 'Starting now';
  }

  const totalSeconds = Math.floor(absDiffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  let timeStr: string;
  if (hours > 0) {
    timeStr = `${hours}h ${minutes}m`;
  } else if (minutes > 0) {
    timeStr = `${minutes}m ${seconds}s`;
  } else {
    timeStr = `${seconds}s`;
  }

  if (diffMs > 0) {
    return `Starts in ${timeStr}`;
  } else {
    return `Started ${timeStr} ago`;
  }
}

/**
 * Formats start and end timestamps into a human-readable scheduled time string.
 * @param startTime - ISO timestamp for event start
 * @param endTime - ISO timestamp for event end
 * @returns Formatted string like "10:00 AM - 10:30 AM"
 */
export function formatScheduledTime(startTime: string, endTime: string): string {
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return '';
  }

  const formatTime = (date: Date): string => {
    return date.toLocaleTimeString(DISPLAY.LOCALE, DISPLAY.TIME_FORMAT);
  };

  return `${formatTime(start)} - ${formatTime(end)}`;
}
