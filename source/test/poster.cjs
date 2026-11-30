const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const name of (process.env.P || 'key,vow,memory,mist').split(',')) {
    const p = await b.newPage({ viewport: { width: 1600, height: 800 }, deviceScaleFactor: 2 });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('file://' + __dirname + '/../dist/index.html?poster=' + name);
    await p.addStyleTag({ content: '#sub,#hint,#prompt,#pad,#title,#hud,#end,#start{display:none!important}' });
    await p.evaluate(() => { game.world.setQuality('high'); });
    await p.waitForFunction(() => window.__posed, null, { timeout: 60000 });
    await p.screenshot({ path: `/tmp/claude-0/mk/p-${name}.png` });
    console.log(name);
  }
  await b.close();
})();
