/**
 * Represents a calendar event from the data source (e.g., Google Calendar API).
 * This is the raw event data before any display transformations.
 */
export interface CalendarEvent {
  /** Google Calendar event id (unique per occurrence of recurring events) */
  id: string;
  /** Event title (e.g., "Team Standup") */
  title: string;
  /** Event summary/description */
  summary: string;
  /** ISO 8601 timestamp for event start */
  startTime: string;
  /** ISO 8601 timestamp for event end */
  endTime: string;
  /** Google Meet link, if the event has one */
  meetLink?: string;
  /** Shown as "Free" (Disponible) in Google Calendar: only alerts when the user turned that on */
  free?: boolean;
}

/**
 * Where on its display the overlay sits: one of five heights on the left or right edge.
 * On the left the layout is mirrored (cards open to the right of the dock); on the lower
 * two the dock grows upwards.
 */
export const ANCHORS = (['top', 'upper', 'middle', 'lower', 'bottom'] as const).flatMap(
  (v) => [`${v}-right`, `${v}-left`] as const
);
export type Anchor = (typeof ANCHORS)[number];

/**
 * A rectangle in window coordinates (CSS pixels) that is drawn and receives clicks.
 */
export interface ShapeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
