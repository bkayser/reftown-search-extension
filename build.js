// Bundles the extension into dist/, ready for Chrome's "Load unpacked".
import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';

export async function bundle({ outdir = 'dist', apiBase = 'https://api.anthropic.com' } = {}) {
  await rm(outdir, { recursive: true, force: true });
  await build({
    entryPoints: ['background', 'content', 'options'].map((n) => `extension/${n}.js`),
    outdir, bundle: true, format: 'iife', target: 'chrome120',
    define: { __API_BASE__: JSON.stringify(apiBase), __BUILD__: JSON.stringify(new Date().toISOString()) },
  });
  for (const f of ['manifest.json', 'options.html']) await cp(`extension/${f}`, `${outdir}/${f}`);
}
if (import.meta.filename === process.argv[1]) { await bundle(); console.log('Built dist/'); }
