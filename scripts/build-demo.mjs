// Build the portable presentation from the same UI and calculation code as the server.
import { readFileSync, writeFileSync } from 'node:fs';
const read = (name) => readFileSync(new URL('../' + name, import.meta.url));
const inline = (name, mime) => 'data:' + mime + ';base64,' + read(name).toString('base64');
const style = read('style.css')
  .toString()
  .replace(/\/vendor\/[\w-]+\.woff2/g, (path) => inline(path.slice(1), 'font/woff2'));
const icon = inline('favicon.svg', 'image/svg+xml');
// Tesseract.js 6.0.1 uses a language object's data as the language name at
// initialization. Keep the bytes for loading, then initialize by language code.
const worker = read('vendor/worker.min.js').toString();
const fixedWorker = worker.replace('t?t:t.data})).join("+")', 't?t:t.code})).join("+")');
if (worker === fixedWorker) throw Error('Review the embedded OCR worker for this version.');
const assets = {
  sample: inline('examples/sample-receipt.png', 'image/png'),
  // Start the WASM core inside the worker. A file:// page cannot import sibling scripts.
  worker: Buffer.concat([
    read('vendor/tesseract-core-lstm.wasm.js'),
    Buffer.from('\n;\n'),
    Buffer.from(fixedWorker),
  ]).toString('base64'),
  english: read('vendor/eng.traineddata.gz').toString('base64'),
};
const script =
  read('lib/domain.js')
    .toString()
    .replace(/^export /gm, '') +
  '\n' +
  read('app.js')
    .toString()
    .replace(/^import\s*\{[^}]+\}\s*from ['"]\.\/lib\/domain.js['"];?/, '')
    .replaceAll('/favicon.svg', icon);
const notices = [
  'Tesseract-LICENSE',
  'Core-LICENSE',
  'manrope-LICENSE',
  'dm-sans-LICENSE',
  'worker.min.js.LICENSE',
  'tesseract.min.js.LICENSE',
  'NOTICE',
]
  .map((name) => read('vendor/' + name + '.txt').toString())
  .join('\n');
const html = read('index.html')
  .toString()
  .replace('/favicon.svg', icon)
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + style + '</style>')
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => `
    <script type="text/plain" id="licenses">${notices}</script>
    <script>${read('vendor/tesseract.min.js')}</script>
    <script type="module">
      window.pocketwiseBundle = ${JSON.stringify(assets)};
      ${script}
    </script>`,
  );
if (html.includes('src="/app.js"') || html.includes('from "./lib/domain.js"'))
  throw Error('Could not inline app');
writeFileSync(new URL('../Pocketwise.html', import.meta.url), html);
