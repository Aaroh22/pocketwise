// Read the key on stdin to keep it out of process arguments and shell history.
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const input = readFileSync(0, 'utf8').trim();
// AI Studio authorization keys can contain periods. Accept old and new keys.
const repeated = input.match(/^((?:AQ\.|AIza)[A-Za-z0-9_.~+\/-]{20,}={0,2})(?:\s*\1)+$/);
const key = repeated ? repeated[1] : input;
if (!/^(?:AQ\.|AIza)[A-Za-z0-9_.~+\/-]{20,}={0,2}$/.test(key) || key.length > 2048) {
  console.error('Nothing was changed. Copy the full key using the copy icon in Google AI Studio.');
  process.exit(1);
}
const file = '.env.local';
const text = readFileSync(existsSync(file) ? file : '.env.example', 'utf8');
const line = 'GEMINI_API_KEY=' + key;
const pattern = /^[ \t]*(?:export\s+)?GEMINI_API_KEY\s*=.*$/gm;
const updated = pattern.test(text) ? text.replace(pattern, () => line) : text.trimEnd() + '\n' + line + '\n';
const temp = file + '.' + randomUUID();
writeFileSync(temp, updated, { flag: 'wx', mode: 0o600 });
renameSync(temp, file);
if (repeated) console.log('Duplicate paste detected. Only one copy was saved.');
console.log('Gemini key saved locally. Reload the Pocketwise tab if it is already open.');
