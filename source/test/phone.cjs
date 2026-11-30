// node test/phone.cjs -> a phone in landscape: touch pad, layout, and frame time with the CPU slowed 4x
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7 landscape'] });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?debug');
  await p.waitForTimeout(800);
  await p.tap('#go');
  await p.waitForTimeout(9000);
  await p.screenshot({ path: '/tmp/claude-0/phone1.png' });
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.SLOW || 4) });
  // hold right on the pad for a while
  const r = await p.$eval('#pad button[data-k="right"]', (e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await p.evaluate(() => { const b = document.querySelector('#pad button[data-k="right"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await p.waitForTimeout(6000);
  const s = await p.evaluate(() => ({ sys: Bhava.frame.stats.systems, sec: Bhava.frame.stats.sections, fps: Bhava.frame.stats.fps, ms: Bhava.frame.stats.frameMs, p95: Bhava.frame.stats.p95Ms, look: game.world.look, q: Bhava.quality.level, x: game.player.x, K: game.world.K, mem: Bhava.memory.report().totalMB, w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
  console.log(JSON.stringify(s));
  await p.screenshot({ path: '/tmp/claude-0/phone2.png' });
  await b.close();
})();
