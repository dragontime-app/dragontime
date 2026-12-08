import os from 'os';
import path from 'path';
import { app, BrowserWindow, powerMonitor, shell } from 'electron';
import { WindowManager } from './services/window-manager.js';
import { CalendarService } from './services/calendar-service.js';
import { createGoogleCalendarFetcher } from '../lib/google-calendar/api/fetcher.js';
import { OAuthIPCHandler } from './ipc/oauth-handlers.js';
import { EventIPCHandler } from './ipc/event-handlers.js';
import { IPC_CHANNELS } from '../shared/ipc-channels.js';
import { CONFIG } from './config.js';
import { initAutostart } from './services/autostart.js';
import { startLogFile } from './services/log-file.js';

// Dev runs never share data (tokens, preferences, log) with an installed DragonTime;
// an explicit --user-data-dir (dev/run-mock.sh) still wins. Must run before any path is read
if (!app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', path.join(app.getPath('appData'), 'DragonTime-dev'));
}

// A log users can attach to issues (also written in dev runs, next to the terminal output)
const LOG_FILE = path.join(app.getPath('logs'), 'dragontime.log');
startLogFile(LOG_FILE);

// A second instance would add a second overlay and fight over the OAuth callback port
if (!app.requestSingleInstanceLock()) {
  app.exit();
}

const windowManager = new WindowManager();

// The fetcher resolves the auth manager on each sync, so missing credentials don't crash startup
const calendarService = new CalendarService(
  createGoogleCalendarFetcher(
    () => oauthHandler.getAuthManagerInstance(),
    () => {
      const window = windowManager.getWindow();
      if (!window) return;
      // Show "signed out" (dot and Connect card); the user reconnects from there
      window.webContents.send(IPC_CHANNELS.AUTH_STATUS_CHANGED, oauthHandler.getAuthStatus());
    },
    CONFIG.googleApiUrl
  ),
  CONFIG.syncIntervalMs
);
const oauthHandler: OAuthIPCHandler = new OAuthIPCHandler(calendarService);
oauthHandler.register();
new EventIPCHandler(windowManager, calendarService, app).register();

const REPO_URL = 'https://github.com/dragontime-app/dragontime';
const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;

/** A new GitHub issue from the bug form, prefilled with the app version, OS and log file (issues are public) */
function problemReportUrl(): string {
  const environment = [
    `DragonTime ${app.getVersion()} on ${process.platform} ${os.release()} (${process.arch})`,
    `Log file: ${LOG_FILE.replace(os.homedir(), '~')}`, // `~` keeps the user name out of a public issue
  ].join('\n');
  return `${NEW_ISSUE_URL}?${new URLSearchParams({ template: 'bug.yml', environment })}`;
}

// Only our own page runs in the window: block navigation and new windows. Links to the
// meeting, the website and this app's repo (new issue, licence, source) open in the browser
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    if (url === NEW_ISSUE_URL) {
      void shell.openExternal(problemReportUrl());
      // The log sits in a hidden folder: show it, ready to drag onto the form
      shell.showItemInFolder(LOG_FILE);
    } else if (
      url.startsWith('https://meet.google.com/') ||
      url.startsWith('https://dragontime.app/') ||
      url === REPO_URL ||
      url.startsWith(`${REPO_URL}/`)
    ) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
});

// Disable GPU to avoid GLX/MESA issues on WSL/Wayland/headless
app.disableHardwareAcceleration();

/**
 * Initializes the application after the window is ready.
 * Checks authentication status and starts services accordingly.
 */
async function initializeApp(window: BrowserWindow): Promise<void> {
  // Get current authentication status
  const authStatus = oauthHandler.getAuthStatus();

  console.log('Application initialization - Auth status:', {
    isAuthenticated: authStatus.isAuthenticated,
    credentialsConfigured: authStatus.credentialsConfigured,
    error: authStatus.error,
  });

  // Send auth status to renderer so it can show appropriate UI
  window.webContents.send(IPC_CHANNELS.AUTH_STATUS_CHANGED, authStatus);

  if (authStatus.isAuthenticated) {
    // User is authenticated - start calendar service
    console.log('User is authenticated. Starting calendar service...');
    await calendarService.start();
  } else if (!authStatus.credentialsConfigured) {
    // Credentials not configured - user needs to set up credentials.json
    console.log('OAuth credentials not configured. Please set up credentials.json');
    // Calendar service will not start until credentials are configured
  } else {
    // Not signed in: the renderer shows the welcome card, whose button starts the OAuth flow
    console.log('Not authenticated. Waiting for the user to connect.');
  }
}

function createWindow() {
  const window = windowManager.createWindow();

  // Connect calendar service to window
  calendarService.setWindow(window);

  // Initialize app when window is ready
  window.webContents.on('did-finish-load', () => {
    initializeApp(window).catch((error) => {
      console.error('Failed to initialize app:', error);
    });
  });
}

/** Delay before syncing after wake-up, so the network has time to reconnect */
const RESUME_SYNC_DELAY_MS = 10 * 1000;

app.whenReady().then(async () => {
  // Before the window exists: the renderer asks for the auth status as soon as it loads
  await oauthHandler.init();
  initAutostart();
  createWindow();

  // Events may have changed while asleep; don't wait for the next 2-minute sync.
  // shortcut: one delayed attempt; if the network is still down, the regular sync catches up
  powerMonitor.on('resume', () => {
    setTimeout(() => void calendarService.forceSyncNow(), RESUME_SYNC_DELAY_MS);
  });
});

// The overlay is the whole app: without it there is nothing to keep running, on macOS too
app.on('window-all-closed', () => app.quit());
