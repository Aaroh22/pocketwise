import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const arg = process.argv.indexOf('--port');
const port = Number(process.env.PORT || (arg >= 0 && process.argv[arg + 1])) || 3000;
const root = fileURLToPath(new URL('.', import.meta.url));
// Refresh the locally saved key on page load so the presenter need only reload the tab.
async function refreshLocalKey() {
  try {
    const env = parseEnv(await fs.readFile(path.join(root, '.env.local'), 'utf8'));
    if (env.SUPABASE_URL === process.env.SUPABASE_URL && env.GEMINI_API_KEY !== undefined)
      process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.gz': 'application/gzip',
  '.png': 'image/png',
};
const files = new Set([
  'index.html',
  'app.js',
  'style.css',
  'lib/domain.js',
  'favicon.svg',
  'examples/sample-receipt.png',
  'vendor/manrope.woff2',
  'vendor/dm-sans.woff2',
  'vendor/tesseract.min.js',
  'vendor/worker.min.js',
  'vendor/tesseract-core-lstm.wasm.js',
  'vendor/eng.traineddata.gz',
]);

const address = 'http://localhost:' + port;
function ready() {
  console.log('Pocketwise → ' + address);
  if (process.argv.includes('--open') && process.platform === 'darwin') {
    spawn('/usr/bin/open', [address], {
      stdio: 'ignore',
      env: { PATH: '/usr/bin:/bin', HOME: process.env.HOME },
    });
  }
}
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/config') await refreshLocalKey();
      if (['/api/config', '/api/data', '/api/chat'].includes(url.pathname)) {
        const m = await import(`.${url.pathname}.js`);
        return await m.default(req, res);
      }
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!files.has(name)) {
        res.writeHead(404);
        return res.end('Not found');
      }
      const bytes = await fs.readFile(path.join(root, name));
      res.setHeader('Content-Type', mime[path.extname(name)]);
      res.end(bytes);
    } catch {
      res.writeHead(500);
      res.end('Request failed');
    }
  })
  .on('error', async (error) => {
    if (error.code === 'EADDRINUSE' && process.argv.includes('--open')) {
      const config = await fetch(address + '/api/config', { signal: AbortSignal.timeout(2500) })
        .then((r) => r.json())
        .catch(() => null);
      if (config?.cloud && config.supabaseUrl === process.env.SUPABASE_URL) {
        if (config.ai !== !!process.env.GEMINI_API_KEY)
          console.log('Stop the earlier server with Control+C and start again to reload the Gemini key.');
        return ready();
      }
    }
    console.error('Could not start Pocketwise on port ' + port + ' (' + error.code + ').');
    process.exitCode = 1;
  })
  .listen(port, 'localhost', ready);
