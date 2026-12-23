import { contextBridge, ipcRenderer } from 'electron';
import { formatScheduledTime, formatRelativeTime } from '../shared/utils/time-utils';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import type { CalendarEvent, ShapeRect } from '../shared/types';
import type { AuthStatus } from '../lib/google-calendar/types/auth-types';

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
// Initial anchor, so the first frame already has the right (possibly mirrored) layout
const anchor = arg('anchor');
// For the About card (the renderer can't ask Electron's app object)
const version = arg('app-version');

contextBridge.exposeInMainWorld('overlay', {
  showWindow: () => ipcRenderer.send(IPC_CHANNELS.SHOW_WINDOW),
  snoozeEvent: (event: CalendarEvent) => ipcRenderer.send(IPC_CHANNELS.SNOOZE_EVENT, event),
  dismissEvent: (event: CalendarEvent) => ipcRenderer.send(IPC_CHANNELS.DISMISS_EVENT, event),
  quitApp: () => ipcRenderer.send(IPC_CHANNELS.QUIT_APP),
  minimizeApp: () => ipcRenderer.send(IPC_CHANNELS.MINIMIZE_APP),
  setShape: (rects: ShapeRect[]) => ipcRenderer.send(IPC_CHANNELS.SET_SHAPE, rects),
  onAnchorChanged: (callback: (anchor: string) => void) =>
    ipcRenderer.on(IPC_CHANNELS.ANCHOR_CHANGED, (_event, anchor: string) => callback(anchor)),
  getSize: (): Promise<string> => ipcRenderer.invoke(IPC_CHANNELS.GET_SIZE),
  cycleSize: (): Promise<string> => ipcRenderer.invoke(IPC_CHANNELS.CYCLE_SIZE),
  dragStart: () => ipcRenderer.send(IPC_CHANNELS.DRAG_START),
  dragMove: () => ipcRenderer.send(IPC_CHANNELS.DRAG_MOVE),
  dragEnd: () => ipcRenderer.send(IPC_CHANNELS.DRAG_END),
  formatScheduledTime,
  formatRelativeTime,
  onEventAlert: (callback: (event: CalendarEvent) => void) =>
    ipcRenderer.on(IPC_CHANNELS.SHOW_EVENT_ALERT, (_event, calendarEvent: CalendarEvent) => {
      callback(calendarEvent);
    }),

  // OAuth-related functions
  startOAuthFlow: () => ipcRenderer.send(IPC_CHANNELS.START_OAUTH_FLOW),
  getAuthStatus: (): Promise<AuthStatus> => ipcRenderer.invoke(IPC_CHANNELS.GET_AUTH_STATUS),
  disconnectCalendar: () => ipcRenderer.send(IPC_CHANNELS.DISCONNECT_CALENDAR),
  getNextEvent: (): Promise<CalendarEvent | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_NEXT_EVENT),
  onSyncStatusChanged: (callback: (healthy: boolean) => void) =>
    ipcRenderer.on(IPC_CHANNELS.SYNC_STATUS_CHANGED, (_event, healthy: boolean) =>
      callback(healthy)
    ),
  getAutostart: (): Promise<{ available: boolean; enabled: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_AUTOSTART),
  toggleAutostart: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_AUTOSTART),
  getAlertFree: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.GET_ALERT_FREE),
  toggleAlertFree: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_ALERT_FREE),
  getLeadTime: (): Promise<number> => ipcRenderer.invoke(IPC_CHANNELS.GET_LEAD_TIME),
  cycleLeadTime: (): Promise<number> => ipcRenderer.invoke(IPC_CHANNELS.CYCLE_LEAD_TIME),
  onOAuthSuccess: (callback: () => void) =>
    ipcRenderer.on(IPC_CHANNELS.OAUTH_SUCCESS, () => callback()),
  onOAuthFailure: (callback: (error: string) => void) =>
    ipcRenderer.on(IPC_CHANNELS.OAUTH_FAILURE, (_event, error: string) => callback(error)),
  onAuthStatusChanged: (callback: (status: AuthStatus) => void) =>
    ipcRenderer.on(IPC_CHANNELS.AUTH_STATUS_CHANGED, (_event, status: AuthStatus) =>
      callback(status)
    ),
});

contextBridge.exposeInMainWorld('config', {
  anchor,
  version,
});
