// node build.mjs [bhavaDir]  -> dist/index.html (one file)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
const root = dirname(fileURLToPath(import.meta.url));
const BH = resolve(process.argv[2] || process.env.BHAVA || join(root, '../bhava-release'));
const base = { bundle: true, minify: !process.env.DEV, format: 'iife', logLevel: 'warning', target: 'es2020', legalComments: 'none', nodePaths: [join(BH, 'node_modules')] };
// slice-side fix to the library, applied at build time so the library itself stays untouched:
// in the back view the bare torso was drawn over the dhoti (blue showed past the garment). Draw the torso
// first, then the legs and the garment over it.
const backOrder = { name: 'back-order', setup(b) {
  b.onLoad({ filter: /bhava-angles\.js$/ }, (a) => {
    const OLD = "back: ['frontDrape', 'farProps', 'props', 'farLeg', 'nearLeg', 'farLower', 'nearLower', 'lower', 'torso', 'torsoOver', ";
    const NEW = "back: ['frontDrape', 'farProps', 'props', 'torso', 'torsoOver', 'farLeg', 'nearLeg', 'farLower', 'nearLower', 'lower', ";
    const src = readFileSync(a.path, 'utf8');
    if (!src.includes(OLD) && !src.includes(NEW)) console.warn('back-order: bhava-angles.js changed, fix not applied');
    return { contents: src.replace(OLD, NEW), loader: 'js' };
  });
} };
const wk = await build({ ...base, entryPoints: [join(BH, 'src/world/bake-worker.js')], write: false });
const r = await build({ ...base, entryPoints: [join(root, 'src/main.js')], write: false, alias: { bhava: join(BH, 'src') }, plugins: [backOrder],
  define: { __BHAVA_BAKE_WORKER__: JSON.stringify(wk.outputFiles[0].text) }, logOverride: { 'empty-import-meta': 'silent' } });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const { CSS } = await import(join(root, 'src/ui.js'));
const page = readFileSync(join(root, 'page.html'), 'utf8').replace('/*CSS*/', () => CSS(readFileSync(join(root, 'kalam700.b64'), 'utf8').trim()) + `#start{background:radial-gradient(ellipse at 50% 55%,rgba(10,8,6,.15),rgba(10,8,6,.62)),url(data:image/jpeg;base64,${readFileSync(join(root, 'start-bg.jpg')).toString('base64')}) 0% 50%/cover;justify-content:flex-end;padding-right:4%;box-sizing:border-box}`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), page.replace('/*BUNDLE*/', () => js));
console.log('built dist/index.html', (js.length / 1024).toFixed(0) + ' KB');
