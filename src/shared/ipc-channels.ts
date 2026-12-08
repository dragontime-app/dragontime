/**
 * IPC channel names for communication between main and renderer processes.
 * Centralized to ensure consistency and type-safety.
 */

/**
 * Channels for renderer -> main communication.
 */
export const IPC_CHANNELS = {
  /** Show the overlay window (an alert is being displayed) */
  SHOW_WINDOW: 'show-window',

  /** Mark an event as snoozed (prevent re-alerting) */
  SNOOZE_EVENT: 'snooze-event',

  /** Mark an event as dismissed (never alert again) */
  DISMISS_EVENT: 'dismiss-event',

  /** Quit the application */
  QUIT_APP: 'quit-app',

  /** Minimize the application window */
  MINIMIZE_APP: 'minimize-app',

  /** Set the window's drawn/clickable areas (renderer -> main) */
  SET_SHAPE: 'set-shape',

  /** Switch to the next overlay size; resolves to the new size name */
  CYCLE_SIZE: 'cycle-size',

  /** Get the current overlay size name */
  GET_SIZE: 'get-size',

  /** The logo is pressed, dragged or dropped (moving the overlay between displays) */
  DRAG_START: 'drag-start',
  DRAG_MOVE: 'drag-move',
  DRAG_END: 'drag-end',

  /** The overlay moved to another anchor (main -> renderer, with the Anchor) */
  ANCHOR_CHANGED: 'anchor-changed',

  /** Whether calendar sync works (main -> renderer, boolean) */
  SYNC_STATUS_CHANGED: 'sync-status-changed',

  /** Launch at login: get { available, enabled } / toggle, resolving to the new state */
  GET_AUTOSTART: 'get-autostart',
  TOGGLE_AUTOSTART: 'toggle-autostart',

  /** Alerts for "Free" events: get / toggle, resolving to the new state (boolean) */
  GET_ALERT_FREE: 'get-alert-free',
  TOGGLE_ALERT_FREE: 'toggle-alert-free',

  /** Alert lead time in minutes: get / switch to the next option, resolving to it */
  GET_LEAD_TIME: 'get-lead-time',
  CYCLE_LEAD_TIME: 'cycle-lead-time',

  /** The next upcoming event (CalendarEvent | null), for the "all set" card */
  GET_NEXT_EVENT: 'get-next-event',

  /** Show an event alert (main -> renderer) */
  SHOW_EVENT_ALERT: 'show-event-alert',

  // OAuth-related channels
  /** Start the OAuth flow to connect Google Calendar */
  START_OAUTH_FLOW: 'start-oauth-flow',

  /** Get the current authentication status */
  GET_AUTH_STATUS: 'get-auth-status',

  /** Disconnect from Google Calendar (logout) */
  DISCONNECT_CALENDAR: 'disconnect-calendar',

  /** OAuth flow completed successfully (main -> renderer) */
  OAUTH_SUCCESS: 'oauth-success',

  /** OAuth flow failed (main -> renderer) */
  OAUTH_FAILURE: 'oauth-failure',

  /** Auth status changed (main -> renderer) */
  AUTH_STATUS_CHANGED: 'auth-status-changed',
} as const;

/**
 * Type-safe channel names.
 */
export type IPCChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
