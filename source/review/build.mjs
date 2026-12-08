// node review/build.mjs -> review/index.html: every painted cel on magenta at its bend limits
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..');
const BH = resolve(process.env.BHAVA || join(root, 'vendor/bhava'));
const r = await build({ entryPoints: [join(here, 'review.js')], bundle: true, format: 'iife', write: false, nodePaths: [join(BH, 'node_modules'), join(root, 'node_modules')], alias: { bhava: join(BH, 'src'), painted: join(root, 'painted/src'), rigs: join(root, 'painted/rigs'), motion: join(root, 'painted/motion') }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, logOverride: { 'empty-import-meta': 'silent' }, define: { __BHAVA_BAKE_WORKER__: '""' } });
writeFileSync(join(here, 'index.html'), readFileSync(join(here, 'page.html'), 'utf8').replace('/*BUNDLE*/', () => r.outputFiles[0].text.replace(/<\/script/g, '<\\/script')));
