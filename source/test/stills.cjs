// self-play at full quality and save clean high-resolution stills (no UI) through the whole slice
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 800 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?auto');
  await p.addStyleTag({ content: '#sub,#hint,#prompt,#pad,#title,#hud,#end,#start{display:none!important}' });
  await p.evaluate(() => { const w = game.world; w.setQuality('high'); w.quality = 'high'; });
  let n = 0, last = -9;
  for (let i = 0; i < 600; i++) {
    await p.waitForTimeout(150);
    const s = await p.evaluate(() => ({ T: game.T, done: !!window.__done, z: game.director.z, x: game.player.x | 0 }));
    if (s.T - last > 0.9) { last = s.T; n++; await p.screenshot({ path: `/tmp/claude-0/mk/s${String(n).padStart(3, '0')}_T${s.T.toFixed(0)}_z${s.z.toFixed(1)}.png` }); }
    if (s.done) break;
  }
  console.log('stills', n);
  await b.close();
})();
