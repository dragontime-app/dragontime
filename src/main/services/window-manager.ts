import { app, BrowserWindow, screen, type Rectangle } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WINDOW, UI } from '../../shared/config.js';
import { IPC_CHANNELS } from '../../shared/ipc-channels.js';
import { ANCHORS, type Anchor } from '../../shared/types.js';

/** Overlay sizes the user can pick from the menu, as zoom factors */
const SIZES = { Small: 0.85, Medium: 1, Large: 1.25 } as const;
export type OverlaySize = keyof typeof SIZES;

/** What the user chose for the window, kept across restarts */
interface WindowSettings {
  size: OverlaySize;
  /** Where on the display the user dropped the overlay */
  anchor: Anchor;
  /** The display the user dragged the overlay to (primary if gone) */
  displayId?: number;
}

/** How long the overlay glides from where it was dropped to its anchor */
const GLIDE_MS = 250;

/** Logo height as a fraction of the way from the top anchor down to the bottom anchor */
const HEIGHTS = { top: 0, upper: 0.25, middle: 0.5, lower: 0.75, bottom: 1 } as const;

/** Whether the dock sits on the window's right edge (else left) */
const isRight = (anchor: Anchor) => anchor.endsWith('-right');
/** Whether the dock sits on the window's bottom edge and grows upwards (else top, downwards) */
const isBottom = (anchor: Anchor) => anchor.startsWith('bottom-') || anchor.startsWith('lower-');

/**
 * Window bounds for an anchor of a work area, at zoom z: the dock sits SCREEN_MARGIN_SIDE
 * from the side edge; top and bottom keep SCREEN_MARGIN_VERTICAL from the work area edges and
 * the other heights are spread evenly between them (the window adds UI.INSET_PX around the
 * dock). Margins scale too, so the window never reaches past the display edge.
 */
export function boundsFor(workArea: Rectangle, anchor: Anchor, z: number): Rectangle {
  const width = WINDOW.WIDTH * z;
  const height = WINDOW.HEIGHT * z;
  const side = (WINDOW.SCREEN_MARGIN_SIDE - UI.INSET_PX) * z;
  const x = isRight(anchor) ? workArea.x + workArea.width - side - width : workArea.x + side;

  // Logo centre: from just below the top margin down to just above the bottom margin
  const edge = (WINDOW.SCREEN_MARGIN_VERTICAL - UI.INSET_PX + WINDOW.LOGO_CENTER_PX) * z;
  const fraction = HEIGHTS[anchor.split('-')[0] as keyof typeof HEIGHTS];
  const logoY = workArea.y + edge + (workArea.height - 2 * edge) * fraction;
  const offset = WINDOW.LOGO_CENTER_PX * z;
  const y = isBottom(anchor) ? logoY + offset - height : logoY - offset;
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/** Screen position of the logo's centre for a window at `bounds` laid out for `anchor` */
function logoCenter(bounds: Rectangle, anchor: Anchor, z: number): { x: number; y: number } {
  const offset = WINDOW.LOGO_CENTER_PX * z;
  return {
    x: isRight(anchor) ? bounds.x + bounds.width - offset : bounds.x + offset,
    y: isBottom(anchor) ? bounds.y + bounds.height - offset : bounds.y + offset,
  };
}

/**
 * Manages the overlay window lifecycle, position and click-through shape.
 *
 * The window sits at one of ten anchors of one display, at one of SIZES. Only the areas reported
 * by the renderer (via setShape) are drawn and receive clicks; everything else falls through
 * to the windows below.
 */
export class WindowManager {
  private window: BrowserWindow | null = null;
  private windowShown = false;
  /** Shape as the renderer reported it (CSS pixels, before zoom) */
  private cssShapeRects: Rectangle[] = [];
  private shapeRects: Rectangle[] = [];
  private clickThroughTimer: NodeJS.Timeout | null = null;
  private settings: WindowSettings = { size: 'Medium', anchor: 'top-right' };
  /** Window position minus cursor position while the logo is dragged */
  private dragOffset: { x: number; y: number } | null = null;
  private glideTimer: NodeJS.Timeout | null = null;

  private get settingsPath(): string {
    return path.join(app.getPath('userData'), 'window-settings.json');
  }

  private get zoom(): number {
    return SIZES[this.settings.size];
  }

  /**
   * Creates and configures the overlay window.
   * @returns The created BrowserWindow instance
   */
  createWindow(): BrowserWindow {
    this.windowShown = false;
    this.loadSettings();

    this.window = new BrowserWindow({
      ...this.getBounds(),
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      // Shown on the first setShape, so the window never appears unshaped
      show: false,
      webPreferences: {
        preload: path.join(
          path.dirname(fileURLToPath(import.meta.url)),
          '..',
          '..',
          'preload',
          'preload.js'
        ),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        // Alert sound plays without a click
        autoplayPolicy: 'no-user-gesture-required',
        additionalArguments: [
          `--anchor=${this.settings.anchor}`,
          `--app-version=${app.getVersion()}`,
        ],
      },
    });

    this.window.webContents.on('did-finish-load', () => {
      this.window?.webContents.setZoomFactor(this.zoom);
    });
    this.window.loadFile(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'renderer', 'index.html')
    );

    this.window.on('closed', () => {
      if (this.clickThroughTimer) clearInterval(this.clickThroughTimer);
      this.clickThroughTimer = null;
      this.stopGlide();
      this.window = null;
    });

    // Keep the panel anchored after resolution or monitor changes
    const reanchor = () => this.window?.setBounds(this.getBounds());
    screen.on('display-metrics-changed', reanchor);
    screen.on('display-removed', reanchor);

    return this.window;
  }

  /** Window bounds at the chosen anchor of the chosen display */
  private getBounds(): Rectangle {
    const display =
      screen.getAllDisplays().find((d) => d.id === this.settings.displayId) ??
      screen.getPrimaryDisplay();
    return boundsFor(display.workArea, this.settings.anchor, this.zoom);
  }

  private loadSettings(): void {
    try {
      const saved = JSON.parse(fs.readFileSync(this.settingsPath, 'utf8')) as WindowSettings;
      if (saved.size in SIZES) this.settings.size = saved.size;
      if (ANCHORS.includes(saved.anchor)) this.settings.anchor = saved.anchor;
      if (Number.isInteger(saved.displayId)) this.settings.displayId = saved.displayId;
    } catch {
      // First run or unreadable file: keep the defaults
    }
  }

  private saveSettings(): void {
    try {
      fs.writeFileSync(this.settingsPath, JSON.stringify(this.settings));
    } catch (error) {
      console.error('Could not save window settings:', error);
    }
  }

  getSize(): OverlaySize {
    return this.settings.size;
  }

  /** Switches to the next size (Small → Medium → Large → Small) and returns it. */
  cycleSize(): OverlaySize {
    const names = Object.keys(SIZES) as OverlaySize[];
    this.settings.size = names[(names.indexOf(this.settings.size) + 1) % names.length];
    this.saveSettings();
    this.window?.webContents.setZoomFactor(this.zoom);
    this.window?.setBounds(this.getBounds());
    this.applyShape();
    return this.settings.size;
  }

  /** The logo is pressed: remember where the window sits relative to the cursor. */
  startDrag(): void {
    if (!this.window) return;
    this.stopGlide();
    const [x, y] = this.window.getPosition();
    const cursor = screen.getCursorScreenPoint();
    this.dragOffset = { x: x - cursor.x, y: y - cursor.y };
  }

  /** The logo is dragged: the window follows the cursor. */
  drag(): void {
    if (!this.window || !this.dragOffset) return;
    const cursor = screen.getCursorScreenPoint();
    this.window.setPosition(cursor.x + this.dragOffset.x, cursor.y + this.dragOffset.y);
  }

  /**
   * The logo is dropped: glide to the anchor nearest to the logo, on the display under the
   * cursor. The layout flips first if the side changes, with the logo kept where it was.
   */
  endDrag(): void {
    if (!this.dragOffset || !this.window) return;
    this.dragOffset = null;
    const z = this.zoom;
    const logo = logoCenter(this.window.getBounds(), this.settings.anchor, z);
    const { id, workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());

    const distance = (a: Anchor) => {
      const c = logoCenter(boundsFor(workArea, a, z), a, z);
      return Math.hypot(c.x - logo.x, c.y - logo.y);
    };
    const anchor = ANCHORS.reduce((best, a) => (distance(a) < distance(best) ? a : best));

    this.settings = { ...this.settings, anchor, displayId: id };
    this.saveSettings();
    this.window.webContents.send(IPC_CHANNELS.ANCHOR_CHANGED, anchor);

    const target = boundsFor(workArea, anchor, z);
    const here = logoCenter(target, anchor, z);
    this.glide({ x: target.x + logo.x - here.x, y: target.y + logo.y - here.y }, target);
  }

  /** Moves the window from `from` to `target` with an ease-out over GLIDE_MS. */
  private glide(from: { x: number; y: number }, target: Rectangle): void {
    if (!this.window) return;
    this.stopGlide();
    this.window.setBounds({ ...target, ...from });
    const start = Date.now();
    this.glideTimer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / GLIDE_MS);
      const eased = 1 - (1 - t) ** 3;
      this.window?.setPosition(
        Math.round(from.x + (target.x - from.x) * eased),
        Math.round(from.y + (target.y - from.y) * eased)
      );
      if (t === 1) this.stopGlide();
    }, 16);
  }

  private stopGlide(): void {
    if (this.glideTimer) clearInterval(this.glideTimer);
    this.glideTimer = null;
  }

  /**
   * Gets the current window instance.
   * @returns The BrowserWindow instance or null if not created
   */
  getWindow(): BrowserWindow | null {
    return this.window;
  }

  /**
   * Restricts drawing and mouse input to the given rectangles (window coordinates).
   * Shows the window on the first call.
   */
  setShape(rects: Rectangle[]): void {
    if (!this.window) return;

    this.cssShapeRects = rects;
    this.applyShape();

    if (!this.windowShown) {
      this.windowShown = true;
      this.window.show();
    }
  }

  /** Applies the renderer's shape, scaled from CSS pixels to window pixels. */
  private applyShape(): void {
    if (!this.window) return;
    const z = this.zoom;
    this.shapeRects = this.cssShapeRects.map((r) => ({
      x: Math.floor(r.x * z),
      y: Math.floor(r.y * z),
      width: Math.ceil(r.width * z),
      height: Math.ceil(r.height * z),
    }));
    if (process.platform === 'darwin') {
      this.startClickThroughPolling();
    } else {
      this.window.setShape(this.shapeRects);
    }
  }

  /**
   * macOS has no setShape: toggle whole-window click-through based on whether the
   * cursor is over one of the shape rectangles.
   * shortcut: polls the cursor every 50ms and is untested on macOS; switch to
   * setIgnoreMouseEvents(true, { forward: true }) + renderer hover events if it misbehaves.
   */
  private startClickThroughPolling(): void {
    if (this.clickThroughTimer) return;
    let ignoring: boolean | null = null;
    this.clickThroughTimer = setInterval(() => {
      if (!this.window) return;
      const cursor = screen.getCursorScreenPoint();
      const win = this.window.getBounds();
      const inside = this.shapeRects.some(
        (r) =>
          cursor.x >= win.x + r.x &&
          cursor.x < win.x + r.x + r.width &&
          cursor.y >= win.y + r.y &&
          cursor.y < win.y + r.y + r.height
      );
      if (ignoring !== !inside) {
        ignoring = !inside;
        this.window.setIgnoreMouseEvents(ignoring);
      }
    }, 50);
  }

  /**
   * Shows the overlay window, restoring it if minimized.
   * Never takes keyboard focus: an alert must not swallow what the user is typing.
   */
  showWindow(): void {
    if (this.window) {
      if (this.window.isMinimized()) {
        this.window.restore();
      }
      this.window.showInactive();
    }
  }

  /**
   * Minimizes the window.
   */
  minimizeWindow(): void {
    if (this.window) {
      this.window.minimize();
    }
  }
}
