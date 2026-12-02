import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadOAuthConfig } from '../src/lib/google-calendar/auth/credentials-loader';

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'credentials-')), 'credentials.json');
const write = (installed: object) => fs.writeFileSync(file, JSON.stringify({ installed }));

describe('loadOAuthConfig', () => {
  it('reads the client from the given file', () => {
    write({ client_id: 'id', client_secret: 'secret' });
    expect(loadOAuthConfig(file).config).toEqual({ clientId: 'id', clientSecret: 'secret' });
  });

  it('reports a missing file, a missing field and placeholder values', () => {
    expect(loadOAuthConfig(`${file}.missing`).error).toMatch('not found');
    write({ client_id: 'id' });
    expect(loadOAuthConfig(file).error).toMatch('Missing');
    write({ client_id: 'YOUR_CLIENT_ID', client_secret: 'x' });
    expect(loadOAuthConfig(file).error).toMatch('placeholder');
  });
});
