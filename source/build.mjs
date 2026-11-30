// node build.mjs [bhavaDir]  -> dist/index.html (one file)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
const root = dirname(fileURLToPath(import.meta.url));
const BH = resolve(process.argv[2] || process.env.BHAVA || join(root, '../bhava-release'));
const base = { bundle: true, minify: !process.env.DEV, format: 'iife', logLevel: 'warning', target: 'es2020', legalComments: 'none', nodePaths: [join(BH, 'node_modules')] };
const wk = await build({ ...base, entryPoints: [join(BH, 'src/world/bake-worker.js')], write: false });
const r = await build({ ...base, entryPoints: [join(root, 'src/main.js')], write: false, alias: { bhava: join(BH, 'src') },
  define: { __BHAVA_BAKE_WORKER__: JSON.stringify(wk.outputFiles[0].text) }, logOverride: { 'empty-import-meta': 'silent' } });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const { CSS } = await import(join(root, 'src/ui.js'));
const page = readFileSync(join(root, 'page.html'), 'utf8').replace('/*CSS*/', () => CSS(readFileSync(join(root, 'kalam700.b64'), 'utf8').trim()) + `#start{background:radial-gradient(ellipse at 50% 55%,rgba(10,8,6,.15),rgba(10,8,6,.62)),url(data:image/jpeg;base64,${readFileSync(join(root, 'start-bg.jpg')).toString('base64')}) 0% 50%/cover;justify-content:flex-end;padding-right:4%;box-sizing:border-box}`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), page.replace('/*BUNDLE*/', () => js));
console.log('built dist/index.html', (js.length / 1024).toFixed(0) + ' KB');
