// Flat build: bundles all *.ts into app.js (main app) and xr.js (lazy XR gallery) in this same folder.
import { build, context } from 'esbuild';
import { readdirSync, unlinkSync } from 'node:fs';

for (const f of readdirSync('.')) {
  if (/^(app|xr)\.js$/.test(f) && !f.endsWith('.ts')) unlinkSync(f);
}

const opts = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info',
  // Gaussian-splat loaders are optional XR Blocks features this app never uses.
  external: ['@sparkjsdev/radix', '@sparkjsdev/spark'],
  loader: { '.wasm': 'file' },
};

const entries = [
  { ...opts, entryPoints: ['index.ts'], outfile: 'app.js' },
  { ...opts, entryPoints: ['xr-xrPreview.ts'], outfile: 'xr.js' },
];

if (process.argv.includes('--serve')) {
  const ctxs = await Promise.all(entries.map((e) => context({ ...e, minify: false })));
  await Promise.all(ctxs.map((c) => c.watch()));
  const { port } = await ctxs[0].serve({ servedir: '.', port: 3000 });
  console.log(`http://localhost:${port}`);
} else {
  await Promise.all(entries.map((e) => build(e)));
}
