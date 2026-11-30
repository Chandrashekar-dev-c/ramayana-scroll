const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +(process.env.W||1280), height: +(process.env.H||640) } });
  p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/../dist/index.html' + (process.env.Q || ''));
  await p.waitForTimeout(+(process.env.WAIT || 2500));
  if (process.env.JS) console.log(JSON.stringify(await p.evaluate(process.env.JS)));
  await p.screenshot({ path: process.env.OUT || '/tmp/claude-0/shot.png' });
  await b.close();
})();
