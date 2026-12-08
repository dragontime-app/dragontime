/**
 * Copies console output to a log file that users can attach to "Report a problem" issues.
 * Logs carry event ids only, never titles or times (issues are public).
 */

import fs from 'fs';
import path from 'path';
import { format } from 'util';

/** Past this size the file moves to `<file>.old` (replacing the previous one) and starts over */
const MAX_BYTES = 1024 * 1024;

export function startLogFile(file: string, maxBytes = MAX_BYTES): void {
  let size = 0;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    size = fs.existsSync(file) ? fs.statSync(file).size : 0;
  } catch {
    return; // no log file, the console still works
  }

  for (const level of ['log', 'warn', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      const line = `${new Date().toISOString()} ${level} ${format(...args)}\n`;
      try {
        if (size > 0 && size + Buffer.byteLength(line) > maxBytes) {
          fs.renameSync(file, `${file}.old`);
          size = 0;
        }
        fs.appendFileSync(file, line);
        size += Buffer.byteLength(line);
      } catch {
        // A full disk must not break the app
      }
    };
  }
}
