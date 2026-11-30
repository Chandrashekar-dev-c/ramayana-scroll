// the old brown screen: resizes and a quality switch mid-level used to drop the pre-painted sunrise half,
// so the close-up cut sat dark for seconds. Do both, then time the cut.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?auto');
  await p.waitForTimeout(15000);
  await p.setViewportSize({ width: 1000, height: 640 }); await p.waitForTimeout(1500);
  await p.setViewportSize({ width: 1280, height: 600 }); await p.waitForTimeout(1500);
  await p.evaluate(() => { game.world.setQuality('lite'); }); await p.waitForTimeout(1500);
  console.log('pre', await p.evaluate(() => [...(game.world._pre || new Map()).values()].map(j => j.done)));
  let cutStart = 0;
  for (let i = 0; i < 1200; i++) {
    await p.waitForTimeout(100);
    const s = await p.evaluate(() => ({ cut: !!game.cutting, done: !!window.__done }));
    if (s.cut && !cutStart) cutStart = Date.now();
    if (!s.cut && cutStart > 0) { console.log('cut took', ((Date.now() - cutStart) / 1000).toFixed(1), 's'); cutStart = -1; }
    if (s.done) { console.log('^done'); break; }
  }
  await b.close();
})();
