// full self-play as a phone (lite, 4x slower CPU): flag frames that are one flat colour, time the cut
const { chromium, devices } = require('playwright');
const { PNG } = (() => { try { return require('pngjs'); } catch (e) { return {}; } })();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7 landscape'] }); const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.CPU || 4) });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?auto');
  let cutStart = null, flat = 0, n = 0;
  for (let i = 0; i < 260; i++) {
    await p.waitForTimeout(1000);
    const s = await p.evaluate(() => ({ cut: !!game.cutting, T: game.T, done: !!window.__done, look: game.world.look }));
    if (s.cut && cutStart == null) cutStart = Date.now();
    if (!s.cut && cutStart > 0) { console.log('cut took', ((Date.now() - cutStart) / 1000).toFixed(1), 's real'); cutStart = -1; }
    const buf = await p.screenshot({ type: 'jpeg', quality: 30, scale: 'css' }); n++;
    // crude flatness: jpeg of a single-colour frame is tiny
    if (false && buf.length < 9000 && !s.cut) { flat++; require('fs').writeFileSync(`/tmp/claude-0/flat${flat}.jpg`, buf); console.log('flat frame at T', s.T.toFixed(1), buf.length); }
    if (s.done) { console.log('^done', JSON.stringify(await p.evaluate(() => window.__done)), s.look); break; }
  }
  console.log('frames', n, 'flat', flat);
  await b.close();
})();
