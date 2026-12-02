import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { WindowManager, boundsFor } from '../src/main/services/window-manager';
import { ANCHORS } from '../src/shared/types';

vi.mock('electron', async () => {
  const { mkdtempSync } = await import('fs');
  const { tmpdir } = await import('os');
  const { join } = await import('path');
  const userData = mkdtempSync(join(tmpdir(), 'dragontime-'));
  const primary = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 } };
  const second = { id: 2, workArea: { x: 1920, y: 0, width: 2560, height: 1440 } };
  return {
    app: { getPath: () => userData, isPackaged: false },
    BrowserWindow: class {},
    screen: {
      getAllDisplays: () => [primary, second],
      getPrimaryDisplay: () => primary,
      getCursorScreenPoint: () => ({ x: 2290, y: 720 }),
      getDisplayNearestPoint: () => second,
    },
  };
});

const workArea = { x: 0, y: 0, width: 1920, height: 1080 };

describe('window placement', () => {
  it('keeps every anchor inside the work area, on its side', () => {
    for (const z of [0.85, 1, 1.25]) {
      for (const anchor of ANCHORS) {
        const b = boundsFor(workArea, anchor, z);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(1920);
        expect(b.y + b.height).toBeLessThanOrEqual(1080);
        expect(b.x < 960).toBe(anchor.endsWith('-left'));
      }
    }
  });

  it('centres the logo for the middle anchors and spaces the five heights evenly', () => {
    const b = boundsFor(workArea, 'middle-left', 1);
    expect(b.y + 40).toBe(540); // WINDOW.LOGO_CENTER_PX

    // Logo centre per height: the lower two are laid out from the window's bottom edge
    const logoY = (['top', 'upper', 'middle', 'lower', 'bottom'] as const).map((v) => {
      const w = boundsFor(workArea, `${v}-right`, 1);
      return v === 'lower' || v === 'bottom' ? w.y + w.height - 40 : w.y + 40;
    });
    const steps = logoY.slice(1).map((y, i) => y - logoY[i]);
    expect(new Set(steps).size).toBe(1);
    expect(steps[0]).toBeGreaterThan(0);
  });

  it('glides to the nearest anchor of the drop display, mirrored, and remembers it', () => {
    vi.useFakeTimers();
    const m = new WindowManager();
    const win = {
      // Laid out for top-right, so the logo centre is at (1930 + 400 - 40, 680 + 40) = the cursor
      bounds: { x: 1930, y: 680, width: 400, height: 400 },
      getBounds() {
        return { ...this.bounds };
      },
      setBounds(b: typeof this.bounds) {
        this.bounds = { ...b };
      },
      setPosition(x: number, y: number) {
        this.bounds = { ...this.bounds, x, y };
      },
      webContents: { send: vi.fn() },
    };
    Object.assign(m, { window: win, dragOffset: { x: 0, y: 0 } });

    m.endDrag();
    // Flipped to the left layout without moving the logo: window starts 320 px further right
    expect(win.bounds.x).toBe(1930 + 320);
    expect(win.webContents.send).toHaveBeenCalledWith('anchor-changed', 'middle-left');

    vi.advanceTimersByTime(400);
    expect(win.bounds).toEqual(
      boundsFor({ x: 1920, y: 0, width: 2560, height: 1440 }, 'middle-left', 1)
    );

    const file = path.join(app.getPath('userData'), 'window-settings.json');
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
      size: 'Medium',
      anchor: 'middle-left',
      displayId: 2,
    });
    vi.useRealTimers();
  });
});
