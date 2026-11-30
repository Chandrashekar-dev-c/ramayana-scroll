// self-play and grab a frame whenever the camera is pushed in on a story beat
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?auto');
  let lastShot = -9, n = 0;
  for (let i = 0; i < 400; i++) {
    await p.waitForTimeout(250);
    const s = await p.evaluate(() => ({ z: game.director.z, t: game.T, done: !!window.__done, x: game.player.x }));
    if (s.z > 1.3 && s.t - lastShot > 1.2) { lastShot = s.t; n++; await p.screenshot({ path: `/tmp/claude-0/zs/z${String(n).padStart(2,'0')}.png` }); console.log(n, s.t.toFixed(1), 'z', s.z.toFixed(2), 'x', s.x|0); }
    if (s.done) { console.log('^done', JSON.stringify(await p.evaluate(() => window.__done))); break; }
  }
  await b.close();
})();
