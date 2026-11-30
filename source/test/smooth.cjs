// self-play and log the camera every frame; report the biggest jumps in pan and zoom while a story move runs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?auto');
  await p.evaluate(() => { window.__cam = []; const f = () => { const d = game.director, c = game.world.cam; __cam.push([game.T, c.x + 640, c.y + 320, d.z, !!d.tr, !!d.shotT]); requestAnimationFrame(f); }; f(); });
  for (let i = 0; i < 200; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!window.__done)) break; }
  const L = await p.evaluate(() => { const r = window.__cam; return { r, done: window.__done }; });
  console.log('^done', JSON.stringify(L.done));
  // per game-second speed while in story moves (pan in px/s on screen, zoom ratio/s)
  let worst = { pan: 0, z: 0, acc: 0 }, prev = null, pv = null;
  for (const [t, x, y, z, tr, sh] of L.r) {
    if (prev && t > prev[0] && (sh || tr || prev[5])) {
      const dt = t - prev[0], v = Math.hypot(x - prev[1], y - prev[2]) * z / dt, vz = Math.abs(Math.log(z / prev[3])) / dt;
      if (v > worst.pan) worst.pan = v, worst.panT = t;
      if (vz > worst.z) worst.z = vz, worst.zT = t;
      if (pv != null && dt > 0.01) { const a = Math.abs(v - pv) / dt; if (a > worst.acc) worst.acc = a, worst.accT = t; }
      pv = v;
    } else pv = null;
    prev = [t, x, y, z, tr, sh];
  }
  console.log(JSON.stringify(worst));
  for (const T of [worst.panT, worst.zT, worst.accT]) console.log(L.r.filter(r => Math.abs(r[0] - T) < 0.12).map(r => r.map(v => typeof v === "number" ? +v.toFixed(2) : v).join(" ")).join("\n"), "\n--");
  await b.close();
})();
