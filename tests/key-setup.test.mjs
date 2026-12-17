import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

test('save Gemini key accepts authorization and legacy formats, deduplicates, and preserves login', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'pw-key-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const helper = fileURLToPath(new URL('../scripts/save-gemini.mjs', import.meta.url));
  const file = join(cwd, '.env.local');
  const original = 'SUPABASE_URL=https://example.supabase.co\nGEMINI_API_KEY=\n';
  writeFileSync(file, original);
  const run = (input) => spawnSync(process.execPath, [helper], { input, cwd, encoding: 'utf8' });
  for (const prefix of ['AQ.', 'AIza']) {
    const key = prefix + randomBytes(32).toString('base64url');
    for (const input of [key, key + key, key + ' ' + key]) {
      const r = run(input);
      assert.equal(r.status, 0);
      assert.ok(!(r.stdout + r.stderr).includes(key));
      assert.equal(readFileSync(file, 'utf8'), original.replace('GEMINI_API_KEY=', 'GEMINI_API_KEY=' + key));
      if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
    }
  }
  const before = readFileSync(file, 'utf8');
  for (const input of ['', '...short', 'sb_secret_' + randomBytes(22).toString('hex')]) {
    assert.equal(run(input).status, 1);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
});
