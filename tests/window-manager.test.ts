import { describe, it, expect } from 'vitest';
import { WindowManager } from '../src/main/services/window-manager';

/**
 * Window Manager tests
 *
 * Note: These tests verify the WindowManager class structure and methods exist.
 * Full integration testing with Electron's BrowserWindow would require a test
 * environment with Electron runtime, which is beyond basic unit testing.
 *
 * For now, we verify the class exports correctly and has the expected API.
 */

describe('WindowManager', () => {
  describe('class structure', () => {
    it('should be a constructor function', () => {
      expect(typeof WindowManager).toBe('function');
    });

    it('should create an instance', () => {
      const manager = new WindowManager();
      expect(manager).toBeInstanceOf(WindowManager);
    });
  });

  describe('API methods', () => {
    const manager = new WindowManager();

    it.each(['createWindow', 'getWindow', 'showWindow', 'minimizeWindow', 'setShape'])(
      'should have %s method',
      (methodName) => {
        expect(typeof manager[methodName as keyof WindowManager]).toBe('function');
      }
    );
  });

  describe('initial state', () => {
    const manager = new WindowManager();

    it('should have null window initially', () => {
      expect(manager.getWindow()).toBeNull();
    });
  });
});
