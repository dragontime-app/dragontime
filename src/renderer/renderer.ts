import { initializeEventDisplay, showCalendarEvent } from './event-display.js';
import { initializeControls } from './controls.js';
import { initializeTransitionController, refreshShape } from './transition-controller.js';
import { logoImg } from './dom-helpers.js';
import { initializeOnboarding, hideInfoCard } from './onboarding.js';
import type { CalendarEvent, ShapeRect } from '../shared/types.js';
import type { AuthStatus } from '../lib/google-calendar/types/auth-types.js';

// Declare the window.overlay and window.config interfaces exposed by preload
declare global {
  interface Window {
    overlay: {
      showWindow: () => void;
      snoozeEvent: (event: CalendarEvent) => void;
      dismissEvent: (event: CalendarEvent) => void;
      quitApp: () => void;
      minimizeApp: () => void;
      setShape: (rects: ShapeRect[]) => void;
      onAnchorChanged: (callback: (anchor: string) => void) => void;
      getSize: () => Promise<string>;
      cycleSize: () => Promise<string>;
      dragStart: () => void;
      dragMove: () => void;
      dragEnd: () => void;
      formatScheduledTime: (startTime: string, endTime: string) => string;
      formatRelativeTime: (startTime: string, now?: Date) => string;
      onEventAlert: (callback: (event: CalendarEvent) => void) => void;
      // OAuth-related functions
      startOAuthFlow: () => void;
      getAuthStatus: () => Promise<AuthStatus>;
      disconnectCalendar: () => void;
      getNextEvent: () => Promise<CalendarEvent | null>;
      onSyncStatusChanged: (callback: (healthy: boolean) => void) => void;
      getAutostart: () => Promise<{ available: boolean; enabled: boolean }>;
      toggleAutostart: () => Promise<boolean>;
      getAlertFree: () => Promise<boolean>;
      toggleAlertFree: () => Promise<boolean>;
      getLeadTime: () => Promise<number>;
      cycleLeadTime: () => Promise<number>;
      onOAuthSuccess: (callback: () => void) => void;
      onOAuthFailure: (callback: (error: string) => void) => void;
      onAuthStatusChanged: (callback: (status: AuthStatus) => void) => void;
    };
    config: {
      anchor?: string;
      version?: string;
    };
  }
}

/**
 * Lays the overlay out for an anchor; on the left the dragon faces right, towards the cards.
 */
function applyAnchor(anchor: string): void {
  document.body.dataset.anchor = anchor;
  logoImg.src = anchor.endsWith('-left') ? 'icons/logo-left.svg' : 'icons/logo.svg';
}

/**
 * Main renderer entry point.
 * Initializes the overlay interface when DOM is ready.
 */
window.addEventListener('DOMContentLoaded', () => {
  // The layout follows the anchor (styles.css: mirrored on the left, bottom-aligned at the bottom)
  applyAnchor(window.config.anchor ?? 'top-right');
  window.overlay.onAnchorChanged((anchor) => {
    applyAnchor(anchor);
    refreshShape();
  });

  // Initialize transition controller with default state (collapsed panel, no HUD, no dev-menu)
  // This must happen first: its initial shape is what shows the window
  initializeTransitionController({
    panelExpanded: false,
    hudVisible: false,
    infoVisible: false,
    devMenuVisible: false,
    fireVisible: false,
  });

  // Initialize event display (sets up HUD elements)
  initializeEventDisplay();

  // Initialize controls (sets up button handlers)
  initializeControls();

  // Welcome card when signed out, "all set" card after connecting
  initializeOnboarding();

  // Listen for event alerts from main process
  window.overlay.onEventAlert((event: CalendarEvent) => {
    console.log(`Received event alert ${event.id}`);
    // Display the event in the overlay
    hideInfoCard(); // a real alert takes the info card's place
    showCalendarEvent(event);
  });
});
