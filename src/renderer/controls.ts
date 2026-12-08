import {
  logoToggleBtn,
  panelEl,
  closeBtn,
  minimizeBtn,
  snoozeBtn,
  joinLink,
  dismissBtn,
  devMenuToggleBtn,
  devMenuEl,
  connectCalendarBtn,
  aboutBtn,
  connectHintEl,
  connectLabelEl,
  autostartToggleBtn,
  autostartHintEl,
  alertFreeToggleBtn,
  alertFreeHintEl,
  leadTimeToggleBtn,
  leadTimeHintEl,
  sizeToggleBtn,
  sizeHintEl,
} from './dom-helpers.js';
import { clearCalendarEvent, getCurrentEvent } from './event-display.js';
import { showAbout } from './onboarding.js';
import {
  togglePanel,
  collapsePanel,
  toggleDevMenu,
  hideDevMenu,
  getCurrentState,
} from './transition-controller.js';
import type { CalendarEvent } from '../shared/types.js';
import type { AuthStatus } from '../lib/google-calendar/types/auth-types.js';

/**
 * Sets up all control button event handlers and keyboard shortcuts.
 * Should be called once after DOM is loaded.
 */
export function initializeControls(): void {
  // Panel expansion toggle; dragging the logo moves the overlay to another screen instead
  logoToggleBtn.addEventListener('click', handleLogoToggle);
  initializeLogoDrag();

  sizeToggleBtn.addEventListener('click', handleSizeToggle);
  void window.overlay.getSize().then((size) => (sizeHintEl.textContent = size));

  alertFreeToggleBtn.addEventListener('click', handleAlertFreeToggle);
  void window.overlay
    .getAlertFree()
    .then((on) => (alertFreeHintEl.textContent = on ? 'On' : 'Off'));

  leadTimeToggleBtn.addEventListener('click', handleLeadTimeToggle);
  void window.overlay
    .getLeadTime()
    .then((minutes) => (leadTimeHintEl.textContent = `${minutes} min`));

  autostartToggleBtn.addEventListener('click', handleAutostartToggle);
  void window.overlay.getAutostart().then(({ available, enabled }) => {
    autostartToggleBtn.hidden = !available; // packaged builds only
    autostartHintEl.textContent = enabled ? 'On' : 'Off';
  });

  // Main control buttons
  closeBtn.addEventListener('click', handleClose);
  minimizeBtn.addEventListener('click', handleMinimize);
  snoozeBtn.addEventListener('click', handleSnooze);
  dismissBtn.addEventListener('click', handleDismiss);
  // The link opens the call in the browser; joining also dismisses the alert
  joinLink.addEventListener('click', handleDismiss);

  // Menu buttons
  devMenuToggleBtn.addEventListener('click', handleDevMenuToggle);
  connectCalendarBtn.addEventListener('click', handleConnectCalendar);
  aboutBtn.addEventListener('click', () => {
    showAbout();
    hideDevMenu();
  });

  // OAuth event listeners
  window.overlay.onOAuthSuccess(() => {
    console.log('OAuth flow completed successfully!');
    updateConnectButtonState();
  });
  window.overlay.onOAuthFailure((error: string) => {
    console.error('OAuth flow failed:', error);
    updateConnectButtonState();
  });

  // Initialize button state; keep it (and the dock's warning dot) current
  updateConnectButtonState();
  window.overlay.onAuthStatusChanged((status) => {
    authStatus = status;
    renderConnectionState();
  });
  window.overlay.onSyncStatusChanged((healthy) => {
    syncHealthy = healthy;
    renderConnectionState();
  });

  // Close panel/menus when clicking outside
  document.addEventListener('click', handleClickOutside);

  // Close panel/menus when window loses focus
  window.addEventListener('blur', handleWindowBlur);
}

/**
 * Toggles the panel expansion (logo bubble <-> full panel).
 */
function handleLogoToggle(e: Event): void {
  e.stopPropagation();
  if (logoDragged) {
    logoDragged = false;
    return;
  }
  if (getCurrentState().panelExpanded) {
    // Collapse like a click outside: the dev menu goes away with the panel
    hideDevMenu();
    collapsePanel();
  } else {
    togglePanel();
  }
}

/**
 * Closes the application.
 */
function handleClose(): void {
  window.overlay.quitApp();
}

/**
 * Minimizes the application window.
 */
function handleMinimize(): void {
  window.overlay.minimizeApp();
}

/**
 * Helper to handle event actions (snooze/dismiss).
 * Gets current event, performs action, logs, and clears display.
 */
function handleEventAction(action: (event: CalendarEvent) => void, actionName: string): void {
  const event = getCurrentEvent();
  if (event) {
    action(event);
    console.log(`${actionName} event ${event.id}`);
  }
  clearCalendarEvent();
}

/**
 * Snoozes the current event (clears display and returns to idle).
 * Notifies the calendar service to prevent re-alerting for this event.
 */
function handleSnooze(): void {
  handleEventAction((event) => window.overlay.snoozeEvent(event), 'Snoozed');
}

/**
 * Dismisses the current event (clears display and returns to idle).
 * Notifies the calendar service to never alert again for this event.
 */
function handleDismiss(): void {
  handleEventAction((event) => window.overlay.dismissEvent(event), 'Dismissed');
}

/**
 * Toggles the developer menu dropdown visibility.
 */
function handleDevMenuToggle(e: Event): void {
  e.stopPropagation();
  toggleDevMenu();
}

/**
 * Closes dev menu when clicking outside of it.
 * Also collapses panel when clicking outside.
 */
function handleClickOutside(e: Event): void {
  const target = e.target as HTMLElement;
  const state = getCurrentState();

  // Close dev menu if clicking outside of it
  if (state.devMenuVisible && !devMenuEl.contains(target) && !devMenuToggleBtn.contains(target)) {
    hideDevMenu();
  }

  // Collapse panel if clicking outside of it
  if (state.panelExpanded && !panelEl.contains(target)) {
    collapsePanel();
  }
}

/**
 * Closes dev menu and collapses panel when window loses focus.
 */
function handleWindowBlur(): void {
  hideDevMenu();
  collapsePanel();
}

/**
 * Connected: disconnects (signs out and revokes access). Otherwise starts the OAuth flow.
 */
function handleConnectCalendar(): void {
  if (authStatus?.isAuthenticated) {
    window.overlay.disconnectCalendar();
    hideDevMenu();
    return;
  }
  console.log('Starting OAuth flow to connect Google Calendar...');
  connectHintEl.textContent = 'Connecting…';
  connectCalendarBtn.setAttribute('disabled', 'true');
  window.overlay.startOAuthFlow();
  hideDevMenu();
}

/**
 * Updates the Connect Calendar button state based on auth status.
 */
async function updateConnectButtonState(): Promise<void> {
  try {
    authStatus = (await window.overlay.getAuthStatus()) ?? null;
  } catch (error) {
    console.error('Failed to get auth status:', error);
  }
  renderConnectionState();
}

/** Latest sign-in state and sync health from the main process */
let authStatus: AuthStatus | null = null;
let syncHealthy = true;

/**
 * Shows the sign-in and sync state in the menu row, and a warning dot on the dock when
 * alerts may be missed (signed out, or calendar sync failing).
 */
function renderConnectionState(): void {
  const signedIn = !!authStatus?.isAuthenticated;
  if (signedIn) {
    connectLabelEl.textContent = 'Disconnect';
    connectHintEl.textContent = syncHealthy ? 'Synced' : 'Not syncing';
    connectCalendarBtn.title = syncHealthy
      ? 'Sign out of Google Calendar'
      : 'Google Calendar hasn’t answered for over 10 minutes. Check your connection.';
  } else {
    connectLabelEl.textContent = 'Connect calendar';
    connectHintEl.textContent = authStatus?.credentialsConfigured ? 'Signed out' : 'Setup required';
    connectCalendarBtn.title = authStatus?.credentialsConfigured
      ? 'Connect to Google Calendar'
      : authStatus?.error || 'credentials.json not configured';
  }
  connectHintEl.dataset.tone = signedIn && syncHealthy ? '' : 'warning';
  connectCalendarBtn.removeAttribute('disabled');
  document.body.dataset.health = signedIn && syncHealthy ? 'ok' : 'problem';
}

/**
 * Turns alerts for "Free" events on or off and shows the new state.
 */
function handleAlertFreeToggle(): void {
  void window.overlay
    .toggleAlertFree()
    .then((on) => (alertFreeHintEl.textContent = on ? 'On' : 'Off'));
}

/**
 * Turns launch at login on or off and shows the new state.
 */
function handleAutostartToggle(): void {
  void window.overlay
    .toggleAutostart()
    .then((enabled) => (autostartHintEl.textContent = enabled ? 'On' : 'Off'));
}

/** Set when a drag ends, so the click that follows doesn't toggle the panel */
let logoDragged = false;

/**
 * Pressing the logo and moving it more than a few pixels drags the whole overlay;
 * the main process moves the window and snaps it to the display it is dropped on.
 */
function initializeLogoDrag(): void {
  const DRAG_THRESHOLD_PX = 4;
  let start: { x: number; y: number } | null = null;
  let dragging = false;

  logoToggleBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    start = { x: e.screenX, y: e.screenY };
    dragging = false;
    logoToggleBtn.setPointerCapture(e.pointerId);
    window.overlay.dragStart();
  });
  logoToggleBtn.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (!dragging && Math.hypot(e.screenX - start.x, e.screenY - start.y) > DRAG_THRESHOLD_PX) {
      dragging = true;
    }
    if (dragging) window.overlay.dragMove();
  });
  const end = () => {
    if (!start) return;
    start = null;
    if (dragging) {
      logoDragged = true;
      // The click (if any) fires right after pointerup; never swallow a later one
      setTimeout(() => (logoDragged = false));
      window.overlay.dragEnd();
    }
  };
  logoToggleBtn.addEventListener('pointerup', end);
  logoToggleBtn.addEventListener('pointercancel', end);
}

/**
 * Switches to the next alert lead time and shows it in the menu.
 */
function handleLeadTimeToggle(): void {
  void window.overlay
    .cycleLeadTime()
    .then((minutes) => (leadTimeHintEl.textContent = `${minutes} min`));
}

/**
 * Switches the overlay to the next size and shows it in the menu.
 */
function handleSizeToggle(): void {
  void window.overlay.cycleSize().then((size) => (sizeHintEl.textContent = size));
}
