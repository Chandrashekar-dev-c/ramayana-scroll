// node test/look.cjs x y time weather -> a still of the level at a spot
const { chromium } = require('playwright');
(async () => {
  const [x, , time, wx, lvl] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html?debug');
  await p.waitForTimeout(800);
  await p.evaluate(async ([x, time, wx, lvl]) => {
    document.getElementById('start').remove(); game.directing = true;
    if (lvl === 'B') { game.world.setPlace('fs-sunrise'); game.level = game.levels.B; game.cinema.setLevel(game.levels.B); }
    if (time) game.world.setTime(+time); if (wx) game.world.setWeather(wx, { instant: true });
    if (window.CT) setCamTop(+window.CT); game.player.place(+x); if (window.PY) { game.player.y = +window.PY; game.player.mode='air'; game.player.lastGroundY = +window.PY; } game.director.snap();
  }, [x, time, wx, lvl]);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: process.env.OUT || '/tmp/claude-0/look.png' });
  await b.close();
})();
