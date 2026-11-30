// node test/play.cjs  -> plays the slice by itself (?auto), screenshots along the way, reports the end
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?auto&debug');
  const out = process.env.OUT || '/tmp/claude-0/play';
  require('fs').mkdirSync(out, { recursive: true });
  const every = +(process.env.EVERY || 4), max = +(process.env.MAX || 240);
  let i = 0, t0 = Date.now();
  while ((Date.now() - t0) / 1000 < max) {
    await p.waitForTimeout(every * 1000);
    const s = await p.evaluate(() => ({ x: Math.round(game.player.x), y: Math.round(game.player.y), mode: game.player.mode, ctl: game.player.control, T: +game.T.toFixed(1), lvl: game.level.name, falls: game.falls, done: window.__done || null, fps: +Bhava.frame.stats.fps.toFixed(0) }));
    console.log(JSON.stringify(s));
    await p.screenshot({ path: `${out}/${String(i++).padStart(3, '0')}.png` });
    if (s.done) break;
  }
  console.log('errors:', errs.slice(0, 10));
  await b.close();
})();
