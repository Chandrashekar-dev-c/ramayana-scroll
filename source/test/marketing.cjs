// lay out the marketing images: in-game Bhava stills + the game's own title type (Kalam), graded a little
const { chromium } = require('playwright');
const fs = require('fs');
const MK = '/tmp/claude-0/mk', OUT = MK + '/out';
const font = fs.readFileSync(__dirname + '/../kalam700.b64', 'utf8').trim();
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(`${MK}/${f}`).toString('base64');
const flower = (s) => `<svg width="${s}" height="${s}" viewBox="-10 -10 20 20" style="vertical-align:middle">${[0, 72, 144, 216, 288].map(a => `<ellipse rx="2.6" ry="5.6" cy="-4.6" fill="#fffaf0" stroke="#e9d9b0" stroke-width=".5" transform="rotate(${a})"/>`).join('')}<circle r="1.8" fill="#f2c45c"/></svg>`;
const css = `@font-face{font-family:Kalam;src:url(data:font/woff2;base64,${font})}
*{margin:0;box-sizing:border-box}body{overflow:hidden;background:#111}
.f{position:relative;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:contrast(1.08) saturate(1.18) brightness(1.03)}
.warm{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,196,120,.16),rgba(255,170,90,0) 45%,rgba(30,16,6,.0) 60%,rgba(30,16,6,.42));mix-blend-mode:normal}
.vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 55%,rgba(18,10,4,.5) 100%)}
.t{position:absolute;color:#fff6e2;text-shadow:0 3px 22px rgba(40,20,6,.55),0 1px 3px rgba(40,20,6,.5)}
h1{font:700 1em Kalam,serif;line-height:1;letter-spacing:.01em;white-space:nowrap}
.sub{font:italic .3em Georgia,serif;margin-top:.35em;opacity:.95;letter-spacing:.02em}
.by{font:600 .16em system-ui,sans-serif;letter-spacing:.32em;text-transform:uppercase;opacity:.8;margin-top:1.1em}`;
const page = (W, H, bg, pos, title) => `<!doctype html><html><head><style>${css}</style></head><body><div class="f" style="width:${W}px;height:${H}px">
<img class="bg" src="${img(bg)}" style="object-position:${pos}"><div class="warm"></div><div class="vig"></div>${title || ''}</div></body></html>`;
const T = (style, size, align = 'left', sub = 'The Jasmine Thread · a journey to find Sita', by = 'Made with Bhava') =>
  `<div class="t" style="${style};font-size:${size}px;text-align:${align}"><h1>${align === 'left' ? flower(size * 0.62) + ' ' : ''}Ramayana Quest</h1><div class="sub">${sub}</div>${by ? `<div class="by">${by}</div>` : ''}</div>`;
const JOBS = [
  ['key-art-16x9.jpg', 1920, 1080, 'p-key.png', '30% 50%', T('right:6%;top:13%', 104, 'right')],
  ['banner-2x1.jpg', 2400, 1200, 'p-key.png', '50% 50%', T('right:7%;top:14%', 124, 'right')],
  ['social-preview-1200x630.jpg', 1200, 630, 'p-key.png', '35% 50%', T('right:6%;top:12%', 70, 'right')],
  ['square-memory-1080.jpg', 1080, 1080, 'p-memory.png', '84% 50%', T('left:7%;bottom:7%', 84, 'left', '“In any forest, I would know your footsteps.”')],
  ['phone-poster-9x16.jpg', 1080, 1920, 'p-vow.png', '11% 50%', T('left:0;right:0;top:6%', 98, 'center', 'Every step south is a step toward her')],
  ['start-bg.jpg', 1600, 800, 'p-key.png', '50% 50%', ''],
  ['screenshot-1-mist.jpg', 1920, 1080, 'p-mist.png', '40% 50%', ''],
  ['screenshot-2-ravine.jpg', 1920, 1080, process.env.LEAP || 's022_T44_z1.0.png', '50% 50%', ''],
  ['screenshot-3-memory.jpg', 1920, 1080, 'p-memory.png', '50% 50%', ''],
  ['screenshot-4-sunrise.jpg', 1920, 1080, 'p-vow.png', '25% 50%', ''],
];
(async () => {
  const b = await chromium.launch();
  for (const [name, W, H, bg, pos, title] of JOBS) {
    if (!fs.existsSync(`${MK}/${bg}`)) { console.log('missing', bg); continue; }
    const p = await b.newPage({ viewport: { width: W, height: H } });
    await p.setContent(page(W, H, bg, pos, title)); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${name}`, type: 'jpeg', quality: 90 }); await p.close();
    console.log(name);
  }
  await b.close();
})();
