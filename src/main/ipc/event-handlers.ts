/**
 * Event IPC Handlers
 *
 * Handles IPC communication for calendar events, window management,
 * and app control. Keeps main.ts clean by encapsulating event-related IPC logic.
 */

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc-channels.js';
import { TIMING } from '../../shared/config.js';
import type { CalendarEvent } from '../../shared/types.js';
import type { WindowManager } from '../services/window-manager.js';
import type { CalendarService } from '../services/calendar-service.js';
import { isAutostartAvailable, isAutostartEnabled, setAutostart } from '../services/autostart.js';
import { readPreferences, savePreferences } from '../services/preferences.js';

/**
 * Event IPC Handler class
 *
 * Manages event-related IPC messages from renderer.
 */
export class EventIPCHandler {
  private windowManager: WindowManager;
  private calendarService: CalendarService;
  private app: Electron.App;

  constructor(windowManager: WindowManager, calendarService: CalendarService, app: Electron.App) {
    this.windowManager = windowManager;
    this.calendarService = calendarService;
    this.app = app;
  }

  /**
   * Registers all event-related IPC handlers
   */
  register(): void {
    // Window control handlers
    ipcMain.on(IPC_CHANNELS.SHOW_WINDOW, () => {
      this.windowManager.showWindow();
    });

    ipcMain.on(IPC_CHANNELS.SET_SHAPE, (_event, rects: unknown) => {
      if (!Array.isArray(rects)) return;
      const shape = rects
        .map((r) => ({
          x: Math.round(Number(r?.x)),
          y: Math.round(Number(r?.y)),
          width: Math.round(Number(r?.width)),
          height: Math.round(Number(r?.height)),
        }))
        .filter(
          (r) => [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width > 0 && r.height > 0
        );
      if (shape.length > 0) this.windowManager.setShape(shape);
    });

    ipcMain.handle(IPC_CHANNELS.GET_SIZE, () => this.windowManager.getSize());
    ipcMain.handle(IPC_CHANNELS.CYCLE_SIZE, () => this.windowManager.cycleSize());
    ipcMain.on(IPC_CHANNELS.DRAG_START, () => this.windowManager.startDrag());
    ipcMain.on(IPC_CHANNELS.DRAG_MOVE, () => this.windowManager.drag());
    ipcMain.on(IPC_CHANNELS.DRAG_END, () => this.windowManager.endDrag());

    ipcMain.handle(IPC_CHANNELS.GET_NEXT_EVENT, () => this.calendarService.getNextEvent());
    ipcMain.handle(IPC_CHANNELS.GET_AUTOSTART, () => ({
      available: isAutostartAvailable(),
      enabled: isAutostartEnabled(),
    }));
    ipcMain.handle(IPC_CHANNELS.TOGGLE_AUTOSTART, () => {
      if (isAutostartAvailable()) setAutostart(!isAutostartEnabled());
      return isAutostartEnabled();
    });

    this.calendarService.alertFreeEvents = readPreferences().alertFreeEvents;
    ipcMain.handle(IPC_CHANNELS.GET_ALERT_FREE, () => this.calendarService.alertFreeEvents);
    ipcMain.handle(IPC_CHANNELS.TOGGLE_ALERT_FREE, () => {
      const alertFreeEvents = !this.calendarService.alertFreeEvents;
      this.calendarService.alertFreeEvents = alertFreeEvents;
      savePreferences({ ...readPreferences(), alertFreeEvents });
      return alertFreeEvents;
    });

    this.calendarService.alertLeadMinutes = readPreferences().alertLeadMinutes;
    ipcMain.handle(IPC_CHANNELS.GET_LEAD_TIME, () => this.calendarService.alertLeadMinutes);
    ipcMain.handle(IPC_CHANNELS.CYCLE_LEAD_TIME, () => {
      const options = TIMING.ALERT_LEAD_MINUTES;
      const next =
        options[(options.indexOf(this.calendarService.alertLeadMinutes) + 1) % options.length];
      this.calendarService.alertLeadMinutes = next;
      savePreferences({ ...readPreferences(), alertLeadMinutes: next });
      return next;
    });

    ipcMain.on(IPC_CHANNELS.MINIMIZE_APP, () => {
      this.windowManager.minimizeWindow();
    });

    // App control handlers
    ipcMain.on(IPC_CHANNELS.QUIT_APP, () => {
      this.app.quit();
    });

    // Event management handlers
    ipcMain.on(IPC_CHANNELS.SNOOZE_EVENT, (_event, calendarEvent: CalendarEvent) => {
      this.calendarService.snoozeEvent(calendarEvent);
    });

    ipcMain.on(IPC_CHANNELS.DISMISS_EVENT, (_event, calendarEvent: CalendarEvent) => {
      this.calendarService.dismissEvent(calendarEvent);
    });
  }
}
