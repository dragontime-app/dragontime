import type { AuthStatus } from '../lib/google-calendar/types/auth-types.js';
import type { CalendarEvent } from '../shared/types.js';
import { showCalendarEvent } from './event-display.js';
import { setInfoVisible } from './transition-controller.js';

/**
 * First run without instructions: a welcome card that explains the app and connects Google
 * Calendar, then an "all set" card naming the next alert, with a test alert to see one.
 * Shown in the alert card's spot; the welcome card comes back whenever the user is signed out.
 */

const titleEl = document.getElementById('info-title')!;
const bodyEl = document.getElementById('info-body')!;
const primaryBtn = document.getElementById('info-primary') as HTMLButtonElement;
const secondaryBtn = document.getElementById('info-secondary') as HTMLButtonElement;
const closeBtn = document.getElementById('info-close')!;

let onPrimary = () => {};
let onSecondary = () => {};
/** The user closed the welcome card: don't bring it back until the next start */
let welcomeClosed = false;
let showing: 'welcome' | 'all-set' | null = null;

type Line = { text: string; muted?: boolean } | { links: { label: string; href: string }[] };

function show(
  title: string,
  lines: Line[],
  primary: { label: string; action: () => void },
  secondary?: { label: string; action: () => void }
): void {
  titleEl.textContent = title;
  bodyEl.replaceChildren(
    ...lines.map((line) => {
      const p = document.createElement('p');
      if ('links' in line) {
        p.className = 'links';
        // Opened in the browser by the main process's window-open handler
        p.append(
          ...line.links.map(({ label, href }) => {
            const a = document.createElement('a');
            a.textContent = label;
            a.href = href;
            a.target = '_blank';
            return a;
          })
        );
      } else {
        p.textContent = line.text;
        if (line.muted) p.className = 'muted';
      }
      return p;
    })
  );
  primaryBtn.textContent = primary.label;
  primaryBtn.disabled = false;
  onPrimary = primary.action;
  secondaryBtn.hidden = !secondary;
  secondaryBtn.textContent = secondary?.label ?? '';
  onSecondary = secondary?.action ?? (() => {});
  setInfoVisible(true);
}

export function hideInfoCard(): void {
  showing = null;
  setInfoVisible(false);
}

function showWelcome(retry = false): void {
  showing = 'welcome';
  show(
    "Hi, I'm DragonTime",
    [
      { text: 'I alert you a few minutes before your Google Calendar meetings.' },
      { text: 'I only read your events, on this computer. Nothing is sent anywhere else.' },
      { text: 'Drag me anywhere on your screen; click me for settings.' },
      retry
        ? { text: "Sign-in didn't finish. Try again when you're ready.", muted: true }
        : {
            text: "Google will warn that DragonTime isn't verified yet. That's expected until Google finishes reviewing it.",
            muted: true,
          },
    ],
    {
      label: 'Connect Google Calendar',
      action: () => {
        primaryBtn.disabled = true;
        primaryBtn.textContent = 'Waiting for Google…';
        window.overlay.startOAuthFlow();
      },
    }
  );
}

function showAllSet(next: CalendarEvent | null, leadMinutes: number): void {
  showing = 'all-set';
  const at = (iso: string) =>
    new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  show(
    'All set',
    [
      {
        text: next
          ? `Next alert: ${next.title}, at ${at(next.startTime)}.`
          : "No meetings in the next hour. I'll keep watching.",
      },
      {
        text: `Alerts appear here, ${leadMinutes} minutes before each meeting.`,
        muted: true,
      },
    ],
    { label: 'Send a test alert', action: sendTestAlert },
    { label: 'Got it', action: hideInfoCard }
  );
}

const REPO_URL = 'https://github.com/dragontime-app/dragontime';

/** Version and the GPL's "Appropriate Legal Notices" (GPLv3 section 5(d)), with the legal links */
export function showAbout(): void {
  showing = null;
  show(
    `DragonTime ${window.config.version ?? ''}`.trim(),
    [
      { text: '© 2026 Ferran Parés' },
      {
        text: 'Free software under the GNU GPL, version 3 or later, without any warranty.',
        muted: true,
      },
      {
        links: [
          { label: 'Terms of use', href: 'https://dragontime.app/terms' },
          { label: 'Privacy policy', href: 'https://dragontime.app/privacy' },
          { label: 'Licence', href: `${REPO_URL}/blob/master/LICENSE` },
          { label: 'Source code', href: REPO_URL },
        ],
      },
    ],
    { label: 'Close', action: hideInfoCard }
  );
}

/** A made-up event starting in a few minutes, so the user sees a real alert (fire and sound) */
function sendTestAlert(): void {
  hideInfoCard();
  const start = Date.now() + 4 * 60_000;
  showCalendarEvent({
    id: `test-alert-${start}`,
    title: 'Test alert',
    summary: 'This is how DragonTime alerts you before a meeting. Snooze or dismiss it.',
    startTime: new Date(start).toISOString(),
    endTime: new Date(start + 30 * 60_000).toISOString(),
  });
}

function onAuthStatus(status: AuthStatus | null | undefined): void {
  if (status?.credentialsConfigured && !status.isAuthenticated && !welcomeClosed) showWelcome();
}

/**
 * Wires the info card. Call once after the DOM is ready.
 */
export function initializeOnboarding(): void {
  primaryBtn.addEventListener('click', () => onPrimary());
  secondaryBtn.addEventListener('click', () => onSecondary());
  closeBtn.addEventListener('click', () => {
    if (showing === 'welcome') welcomeClosed = true;
    hideInfoCard();
  });

  void window.overlay.getAuthStatus().then(onAuthStatus);
  window.overlay.onAuthStatusChanged(onAuthStatus);
  window.overlay.onOAuthSuccess(() => {
    void Promise.all([window.overlay.getNextEvent(), window.overlay.getLeadTime()]).then(
      ([next, leadMinutes]) => showAllSet(next ?? null, leadMinutes)
    );
  });
  window.overlay.onOAuthFailure(() => {
    if (showing === 'welcome') showWelcome(true);
  });
}
