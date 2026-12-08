/**
 * DOM element references and DOM utility functions.
 * Centralizes all DOM queries for the overlay interface.
 */

/**
 * Panel element - the anchor component that contains all other elements.
 */
export const panelEl = document.querySelector('.panel')! as HTMLElement;

/**
 * HUD element - displays event information.
 */
export const hudEl = document.querySelector('.hud')! as HTMLElement;

/**
 * HUD content elements - display event information.
 */
export const titleEl = document.querySelector('.hud .title')!;
export const scheduledTimeEl = document.getElementById('scheduled-time')!;
export const summaryEl = document.getElementById('summary')!;
export const timeEl = document.getElementById('time')!;
export const statusEl = document.getElementById('status')!;
export const fireCanvas = document.getElementById('fire')! as HTMLCanvasElement;

/**
 * Control button elements.
 */
export const logoToggleBtn = document.getElementById('logo-toggle')!;
export const logoImg = logoToggleBtn.querySelector('img')!;
export const closeBtn = document.getElementById('close')!;
export const minimizeBtn = document.getElementById('minimize')!;
export const snoozeBtn = document.getElementById('snooze')!;
export const joinLink = document.getElementById('join')! as HTMLAnchorElement;
export const dismissBtn = document.getElementById('dismiss')!;

/**
 * Menu control elements.
 */
export const devMenuToggleBtn = document.getElementById('dev-menu-toggle')!;
export const devMenuEl = document.getElementById('dev-menu')!;
export const connectCalendarBtn = document.getElementById('connect-calendar')!;
export const aboutBtn = document.getElementById('about')!;
export const connectHintEl = document.getElementById('connect-hint')!;
export const connectLabelEl = document.getElementById('connect-label')!;
export const autostartToggleBtn = document.getElementById('autostart-toggle')!;
export const autostartHintEl = document.getElementById('autostart-hint')!;
export const alertFreeToggleBtn = document.getElementById('alert-free-toggle')!;
export const alertFreeHintEl = document.getElementById('alert-free-hint')!;
export const sizeToggleBtn = document.getElementById('size-toggle')!;
export const leadTimeToggleBtn = document.getElementById('lead-time-toggle')!;
export const leadTimeHintEl = document.getElementById('lead-time-hint')!;
export const sizeHintEl = document.getElementById('size-hint')!;
