// phone held upright: the game should come up turned to landscape and fill the screen; also a lite run
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [['portrait', { ...devices['Pixel 7'] }], ['landscape', { ...devices['Pixel 7 landscape'] }], ['desktop169', { viewport: { width: 1280, height: 720 } }]]) {
    const p = await (await b.newContext(opts)).newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('file://' + __dirname + '/../dist/index.html?auto');
    await p.waitForTimeout(9000);
    console.log(name, JSON.stringify(await p.evaluate(() => ({ vw: innerWidth, vh: innerHeight, fr: document.getElementById('frame').getBoundingClientRect().toJSON(), world: [game.world.W, game.world.layers.cv.sky.width, game.world.layers.cv.sky.height], look: game.world.look }))));
    await p.screenshot({ path: `/tmp/claude-0/rot-${name}.png` });
  }
  await b.close();
})();
