import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { startLogFile } from '../src/main/services/log-file';

describe('startLogFile', () => {
  const saved = { log: console.log, warn: console.warn, error: console.error };
  afterEach(() => Object.assign(console, saved));

  it('appends console output and moves a full file to .old', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dt-log-')), 'logs', 'app.log');
    startLogFile(file, 100);

    console.log('Synced %d events', 3);
    console.error('boom');
    expect(fs.readFileSync(file, 'utf8')).toMatch(/ log Synced 3 events\n.* error boom\n$/);

    console.log('x'.repeat(60)); // goes past 100 bytes
    expect(fs.readFileSync(`${file}.old`, 'utf8')).toContain('boom');
    expect(fs.readFileSync(file, 'utf8')).toMatch(/^\S+ log x{60}\n$/);
  });
});
