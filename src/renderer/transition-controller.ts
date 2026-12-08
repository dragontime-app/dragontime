/**
 * Transition Controller
 *
 * Tracks which UI components are visible and keeps the window shape in sync:
 * only the visible components are drawn and clickable, the rest of the fixed-size
 * window lets clicks through to the windows below.
 *
 * While a component animates in or out, the shape covers both the old and the new
 * state so the CSS transition is not clipped; it shrinks to the new state afterwards.
 */

import type { ShapeRect } from '../shared/types.js';
import { TIMING } from '../shared/config.js';

/**
 * UI visibility state.
 */
export interface UIState {
  panelExpanded: boolean;
  hudVisible: boolean;
  infoVisible: boolean;
  devMenuVisible: boolean;
  fireVisible: boolean;
}

/** Extra pixels around each component so shadows (CSS --shadow) are not clipped */
const SHAPE_PADDING_PX = 16;

/**
 * Current UI state - tracks visibility of all components.
 */
let currentState: UIState = {
  panelExpanded: false,
  hudVisible: false,
  infoVisible: false,
  devMenuVisible: false,
  fireVisible: false,
};

/** State the current shape was built from (may be old ∪ new during a transition) */
let shapeState: UIState = currentState;
let shrinkTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * DOM element references (cached on first access).
 */
let panelEl: HTMLElement | null = null;
let hudEl: HTMLElement | null = null;
let infoEl: HTMLElement | null = null;
let devMenuEl: HTMLElement | null = null;
let fireEl: HTMLElement | null = null;

/**
 * Initialize DOM element references.
 */
function ensureElements(): void {
  if (!panelEl) {
    panelEl = document.querySelector('.panel');
    hudEl = document.querySelector('.hud');
    infoEl = document.getElementById('info-card');
    devMenuEl = document.getElementById('dev-menu');
    fireEl = document.getElementById('fire');
  }
}

/**
 * Element's layout rectangle, ignoring the translate of an in-progress CSS transition.
 */
function layoutRect(el: HTMLElement): ShapeRect {
  const rect = el.getBoundingClientRect();
  const transform = getComputedStyle(el).transform;
  const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
  return {
    x: Math.floor(rect.x - matrix.m41) - SHAPE_PADDING_PX,
    y: Math.floor(rect.y - matrix.m42) - SHAPE_PADDING_PX,
    width: Math.ceil(rect.width) + SHAPE_PADDING_PX * 2,
    height: Math.ceil(rect.height) + SHAPE_PADDING_PX * 2,
  };
}

/**
 * Send the rectangles of the components visible in `state` as the window shape.
 */
function updateShape(state: UIState): void {
  ensureElements();
  if (!panelEl) return;
  shapeState = state;

  const visible = [panelEl];
  if (state.hudVisible && hudEl) visible.push(hudEl);
  if (state.infoVisible && infoEl) visible.push(infoEl);
  if (state.devMenuVisible && devMenuEl) visible.push(devMenuEl);
  if (state.fireVisible && fireEl) visible.push(fireEl);

  window.overlay.setShape(visible.map(layoutRect));
}

/**
 * Apply UI state to DOM elements (toggle CSS classes).
 */
function applyStateToDOM(state: UIState): void {
  ensureElements();

  if (!panelEl || !hudEl || !devMenuEl) return;

  // Panel expansion
  if (state.panelExpanded) {
    panelEl.classList.remove('collapsed');
  } else {
    panelEl.classList.add('collapsed');
  }

  // HUD visibility
  if (state.hudVisible) {
    hudEl.classList.remove('idle');
    hudEl.classList.add('active');
  } else {
    hudEl.classList.remove('active');
    hudEl.classList.add('idle');
  }

  // Info card visibility
  infoEl?.classList.toggle('active', state.infoVisible);
  infoEl?.classList.toggle('idle', !state.infoVisible);

  // Dev menu visibility
  if (state.devMenuVisible) {
    devMenuEl.classList.remove('hidden');
  } else {
    devMenuEl.classList.add('hidden');
  }
}

/**
 * Transition to a new UI state.
 *
 * @param newState - The target UI state
 */
export function transitionToState(newState: UIState): void {
  applyStateToDOM(newState);
  currentState = { ...newState };

  // Cover the current shape ∪ new while animating (the current shape may still hold
  // components fading out from a transition started moments ago), then shrink
  updateShape({
    panelExpanded: shapeState.panelExpanded || newState.panelExpanded,
    hudVisible: shapeState.hudVisible || newState.hudVisible,
    infoVisible: shapeState.infoVisible || newState.infoVisible,
    devMenuVisible: shapeState.devMenuVisible || newState.devMenuVisible,
    fireVisible: shapeState.fireVisible || newState.fireVisible,
  });
  if (shrinkTimer) clearTimeout(shrinkTimer);
  shrinkTimer = setTimeout(() => {
    shrinkTimer = null;
    updateShape(currentState);
  }, TIMING.TRANSITION_DURATION_MS);
}

// ============================================================================
// Convenience methods for common operations
// ============================================================================

/**
 * Expand the panel (shows gear icon and system buttons).
 */
export function expandPanel(): void {
  transitionToState({ ...currentState, panelExpanded: true });
}

/**
 * Collapse the panel (logo bubble only).
 */
export function collapsePanel(): void {
  transitionToState({ ...currentState, panelExpanded: false });
}

/**
 * Toggle panel expansion state.
 */
export function togglePanel(): void {
  transitionToState({ ...currentState, panelExpanded: !currentState.panelExpanded });
}

/**
 * Show the HUD (event display).
 */
export function showHUD(): void {
  transitionToState({ ...currentState, hudVisible: true });
}

/**
 * Hide the HUD.
 */
export function hideHUD(): void {
  transitionToState({ ...currentState, hudVisible: false });
}

/**
 * Show or hide the info card (welcome / all set).
 */
export function setInfoVisible(visible: boolean): void {
  transitionToState({ ...currentState, infoVisible: visible });
}

/**
 * Show the dev menu dropdown.
 */
export function showDevMenu(): void {
  transitionToState({ ...currentState, devMenuVisible: true });
}

/**
 * Hide the dev menu dropdown.
 */
export function hideDevMenu(): void {
  transitionToState({ ...currentState, devMenuVisible: false });
}

/**
 * Include the fire breath canvas in the window shape while it animates.
 */
export function setFireVisible(visible: boolean): void {
  transitionToState({ ...currentState, fireVisible: visible });
}

/**
 * Toggle dev menu visibility.
 */
export function toggleDevMenu(): void {
  transitionToState({ ...currentState, devMenuVisible: !currentState.devMenuVisible });
}

/**
 * Resend the shape after the layout moved (e.g. mirrored for another anchor).
 */
export function refreshShape(): void {
  updateShape(shapeState);
}

/**
 * Get the current UI state (read-only copy).
 */
export function getCurrentState(): UIState {
  return { ...currentState };
}

/**
 * Initialize the transition controller with an initial state.
 * Should be called once after DOM is ready.
 *
 * @param initialState - The initial UI state
 */
export function initializeTransitionController(initialState: UIState): void {
  ensureElements();
  currentState = { ...initialState };

  // Apply initial state to DOM without transitions
  applyStateToDOM(currentState);
  updateShape(currentState);

  // Content changes (e.g. a longer event title) resize components: resend the shape
  const observer = new ResizeObserver(() => updateShape(shapeState));
  for (const el of [panelEl, hudEl, infoEl, devMenuEl]) {
    if (el) observer.observe(el);
  }
  // A size change sets the zoom before the window bounds, so components briefly lay out in a
  // wrong-sized viewport: resend the shape once the viewport settles
  window.addEventListener('resize', () => updateShape(shapeState));
}
