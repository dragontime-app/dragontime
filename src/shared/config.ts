/**
 * Application configuration constants.
 * Centralized configuration to avoid magic numbers and improve maintainability.
 */

/**
 * Timing configuration for event alerts and UI updates.
 */
export const TIMING = {
  /** Time window (in milliseconds) before event start to show the overlay, unless the user picks another */
  ALERT_WINDOW_MS: 5 * 60 * 1000, // 5 minutes

  /** Alert lead times (minutes) the user can cycle through in the menu */
  ALERT_LEAD_MINUTES: [2, 5, 10, 15] as readonly number[],

  /** Still alert for an event that started this long ago (e.g. the laptop slept through the window) */
  LATE_ALERT_MS: 5 * 60 * 1000, // 5 minutes

  /** Interval (in milliseconds) to update relative time display */
  RELATIVE_TIME_UPDATE_INTERVAL_MS: 1000, // 1 second

  /** Threshold (in milliseconds) to consider event as "starting now" */
  STARTING_NOW_THRESHOLD_MS: 5000, // 5 seconds

  /** CSS transition duration (in milliseconds) - must match CSS transitions */
  TRANSITION_DURATION_MS: 200,
} as const;

/**
 * Window configuration for the overlay.
 */
export const WINDOW = {
  /** Fixed window width (in pixels). Must fit the HUD or dev menu plus the panel. */
  WIDTH: 400,

  /** Fixed window height (in pixels). Must fit the tallest HUD below the system buttons. */
  HEIGHT: 400,

  /** Margin (in pixels) from the left or right edge of the screen */
  SCREEN_MARGIN_SIDE: 16,

  /** Margin (in pixels) from the top or bottom edge of the screen */
  SCREEN_MARGIN_VERTICAL: 96,

  /** Distance (in pixels) from the window corner to the centre of the collapsed dock (logo) */
  LOGO_CENTER_PX: 16 + 24, // UI.INSET_PX + half the 48px dock
} as const;

/**
 * Display formatting configuration.
 */
export const DISPLAY = {
  /** Time format options for scheduled time display (12/24h follows the locale) */
  TIME_FORMAT: {
    hour: 'numeric' as const,
    minute: '2-digit' as const,
  },

  /** Locale for time formatting: undefined = the system locale */
  LOCALE: undefined,
} as const;

/* =============================================================================
   SYNCED UI CONSTANTS - Must stay in sync with CSS variables in src/renderer/styles.css
   Conversion: 1rem = 16px (browser default)
   ============================================================================= */
export const UI = {
  /** Distance from the window's top/right edge to the dock (CSS: --inset: 1rem = 16px) */
  INSET_PX: 16,
} as const;
/* === END SYNCED UI CONSTANTS === */
