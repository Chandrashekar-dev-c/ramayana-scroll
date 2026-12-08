// npm run build
//   dist/bhava.min.js          script-tag build, sets window.Bhava (the whole character library)
//   dist/bhava-world.min.js    script-tag build, sets window.BhavaWorld (needs window.Bhava's Stage when used with characters)
//   dist/bhava-ravana.min.js   script-tag build of the optional Ravana add-on, sets window.BhavaRavana
//   dist/playground/index.html the playground, one self-contained file (open it by double-clicking)
// Bundlers (Vite, esbuild, webpack) don't need dist: import from 'bhava-js' and the source is used directly.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
mkdirSync(join(dist, 'playground'), { recursive: true });
const base = { bundle: true, minify: true, format: 'iife', logLevel: 'warning', target: 'es2020', legalComments: 'inline' };
// the world's background-thread baker, carried inside the script-tag builds as a string
const wk = await build({ ...base, entryPoints: [join(root, 'src/world/bake-worker.js')], write: false });
const common = { ...base, define: { __BHAVA_BAKE_WORKER__: JSON.stringify(wk.outputFiles[0].text) }, logOverride: { 'empty-import-meta': 'silent' } };

const glob = (name, file) => ({ contents: `import * as M from ${JSON.stringify(file)}; window.${name} = { ...M };`, resolveDir: root });
await build({ ...common, stdin: glob('Bhava', './src/index.js'), outfile: join(dist, 'bhava.min.js') });
await build({ ...common, stdin: glob('BhavaWorld', './src/bhava-world.js'), outfile: join(dist, 'bhava-world.min.js') });
// The add-on shares one Stage/Figure with the library, so in a script tag it is bundled with it.
await build({ ...common, stdin: { contents: `import * as B from './src/index.js'; import * as R from './src/addons/bhava-ravana.js'; window.Bhava = { ...B }; window.BhavaRavana = { ...R };`, resolveDir: root }, outfile: join(dist, 'bhava-ravana.min.js') });

const r = await build({ ...common, entryPoints: [join(root, 'examples/playground/entry.js')], write: false });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const page = readFileSync(join(root, 'examples/playground/page.html'), 'utf8');
if (!page.includes('/*BUNDLE*/')) throw new Error('page.html has no /*BUNDLE*/ marker');
writeFileSync(join(dist, 'playground/index.html'), page.replace('/*BUNDLE*/', () => js));
console.log('built dist/bhava.min.js, dist/bhava-world.min.js, dist/bhava-ravana.min.js, dist/playground/index.html');
