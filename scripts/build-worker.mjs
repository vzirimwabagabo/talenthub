import { build } from 'esbuild';
import { rm, mkdir } from 'node:fs/promises';

const outdir = 'dist';
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

await build({
  entryPoints: ['worker/index.js'],
  outfile: `${outdir}/worker.js`,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  legalComments: 'none',
  logLevel: 'info',
});

console.log('Worker bundled to dist/worker.js');
