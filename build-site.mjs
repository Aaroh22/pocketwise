// Limit the deployment's web root to assets needed by the browser.
import { cp, mkdir } from 'node:fs/promises';
await mkdir('public', {recursive:true});
for (const asset of ['index.html','app.js','style.css','favicon.svg','lib/domain.js','examples/sample-receipt.png','vendor']) {
  await cp(asset, 'public/' + asset, {recursive:true});
}
