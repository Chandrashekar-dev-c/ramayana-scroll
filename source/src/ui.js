// Everything on the glass: subtitles that move the speaker's lips, a title, prompts, the touch pad,
// the start and end cards, and a quick fade for falls. Input from keys and touch, in one place.
export class UI {
  constructor(frameEl) {
    this.root = frameEl;
    const d = (id, html = '') => { const e = document.createElement('div'); e.id = id; e.innerHTML = html; frameEl.appendChild(e); return e; };
    this.title = d('title');
    this.sub = d('sub');
    this.prompt = d('prompt');
    this.hint = d('hint');
    this.fadeEl = d('fade');
    this.pad = d('pad', '<div class="l"><button data-k="left" aria-label="Left">◀</button><button data-k="right" aria-label="Right">▶</button></div><div class="r"><div class="ud"><button data-k="up" aria-label="Climb up or use">▲</button><button data-k="down" aria-label="Climb down">▼</button></div><button data-k="jump" class="big" aria-label="Jump">⤒</button></div>');
    this.startEl = d('start', '<div class="card"><div class="k">a Bhava forest slice</div><h1>The Jasmine Thread</h1><p>Rama searches the forest at first light.</p><button id="go">Begin</button><div class="keys">◀ ▶ run · Space jump (hold for higher) · ▲ ▼ climb · ▲ or E to use</div></div>');
    this.endEl = d('end');
    this.hud = d('hud');
    this.input = { left: false, right: false, up: false, down: false, jump: false, jumpPressed: false, usePressed: false, any: false };
    this._keys();
    this._touch();
  }
  /* ───────────── input ───────────── */
  _keys() {
    const I = this.input, map = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'jump', k: 'jump', z: 'jump' };
    addEventListener('keydown', (e) => {
      const k = map[e.key.toLowerCase()];
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') { I.usePressed = true; I.any = true; }
      if (!k) return;
      e.preventDefault();
      if (k === 'jump' && !I.jump) I.jumpPressed = true;
      if (k === 'up' && !I.up) I.usePressed = true;
      I[k] = true; I.any = true;
    });
    addEventListener('keyup', (e) => { const k = map[e.key.toLowerCase()]; if (k) I[k] = false; });
    addEventListener('blur', () => { for (const k of ['left', 'right', 'up', 'down', 'jump']) I[k] = false; });
  }
  _touch() {
    const I = this.input;
    if (matchMedia('(pointer: coarse)').matches) this.root.classList.add('touch');
    for (const b of this.pad.querySelectorAll('button')) {
      const k = b.dataset.k;
      const down = (e) => { e.preventDefault(); b.classList.add('on'); if (k === 'jump' && !I.jump) I.jumpPressed = true; if (k === 'up' && !I.up) I.usePressed = true; I[k] = true; I.any = true; this.root.classList.add('touch'); };
      const up = () => { b.classList.remove('on'); I[k] = false; };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    }
  }
  /** call once per fixed step, after the game read the edges */
  consume() { this.input.jumpPressed = false; this.input.usePressed = false; }
  showPad(on) { this.pad.classList.toggle('show', on); }

  /* ───────────── text ───────────── */
  /** a line of dialogue at the bottom; the speaker's mouth moves while it types */
  async say(fig, name, text, { hold = 1.6, rate = 34 } = {}) {
    const id = (this._sayId = (this._sayId || 0) + 1);
    this.sub.innerHTML = `<span class="who">${name}</span><span class="t"></span>`;
    this.sub.classList.add('on');
    const t = this.sub.querySelector('.t');
    for (let i = 0; i < text.length; i++) {
      if (id !== this._sayId) return;
      t.textContent = text.slice(0, i + 1);
      if (fig && fig._viseme) fig._viseme(text[i].toLowerCase());
      await this.wait(1 / rate);
    }
    if (fig) fig._talk = 0;
    await this.wait(hold + text.length * 0.02);
    if (id === this._sayId) this.sub.classList.remove('on');
  }
  setTitle(h, sub = '', on = true) { this.title.innerHTML = h ? `<h2>${h}</h2><p>${sub}</p>` : ''; this.title.classList.toggle('on', on && !!h); }
  setPrompt(text) { if (text === this._pt) return; this._pt = text; this.prompt.textContent = text || ''; this.prompt.classList.toggle('on', !!text); }
  setHint(text) { this.hint.innerHTML = text || ''; this.hint.classList.toggle('on', !!text); }
  fade(to, dur = 0.3) { this.fadeEl.style.transition = `opacity ${dur}s ease`; this.fadeEl.style.opacity = String(to); return this.wait(dur); }
  /** waits run on the game's clock (set by main), so a paused game pauses its story too */
  wait(s) { return this.clock ? this.clock(s) : new Promise((r) => setTimeout(r, s * 1000)); }
}

export const CSS = (font) => `
@font-face{font-family:Kalam;font-weight:700;src:url(data:font/woff2;base64,${font}) format('woff2')}
html,body{margin:0;height:100%;background:#0b0907;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
#frame{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);overflow:hidden;font-family:Georgia,'Times New Roman',serif;color:#fff8ea}
#world{position:absolute;inset:0}
#title{position:absolute;left:0;right:0;top:16%;text-align:center;z-index:20;opacity:0;transition:opacity 1.6s ease;pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.6)}
#title.on{opacity:1}#title h2{font:700 clamp(22px,4.4vw,54px) Kalam,Georgia,serif;margin:0;letter-spacing:.02em}#title p{margin:.3em 0 0;font-size:clamp(11px,1.6vw,18px);font-style:italic;opacity:.9}
#sub{position:absolute;left:10%;right:10%;bottom:7%;text-align:center;z-index:20;opacity:0;transition:opacity .4s;font-size:clamp(13px,2vw,22px);text-shadow:0 1px 3px #000,0 0 14px rgba(0,0,0,.8);pointer-events:none}
#sub.on{opacity:1}#sub .who{display:block;font:700 .62em Kalam,Georgia,serif;letter-spacing:.12em;text-transform:uppercase;color:#f6cf7a;margin-bottom:.15em}
#prompt{position:absolute;left:50%;bottom:20%;transform:translateX(-50%);z-index:20;background:rgba(20,14,8,.55);border:1px solid rgba(255,236,190,.5);border-radius:999px;padding:.35em 1em;font:700 clamp(12px,1.6vw,17px) Kalam,Georgia,serif;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap}
#prompt.on{opacity:1}
#hint{position:absolute;left:0;right:0;top:5%;text-align:center;z-index:20;opacity:0;transition:opacity .8s;font-size:clamp(11px,1.4vw,15px);pointer-events:none;text-shadow:0 1px 4px #000}
#hint.on{opacity:.92}
#fade{position:absolute;inset:0;background:#0b0907;opacity:0;z-index:30;pointer-events:none}
#pad{position:absolute;inset:auto 0 0 0;height:0;z-index:25;display:none}
#frame.touch #pad.show{display:block}
#pad .l{position:absolute;left:3%;bottom:4vh;display:flex;gap:2.4vw}
#pad .r{position:absolute;right:3%;bottom:4vh;display:flex;gap:2.4vw;align-items:flex-end}
#pad .ud{display:flex;flex-direction:column;gap:1.6vh}
#pad button{width:min(15vh,74px);height:min(15vh,74px);border-radius:50%;border:2px solid rgba(255,240,210,.55);background:rgba(20,14,8,.32);color:#fff4dc;font-size:min(6vh,28px);touch-action:none;-webkit-tap-highlight-color:transparent}
#pad .ud button{width:min(11vh,56px);height:min(11vh,56px);font-size:min(4.5vh,22px)}
#pad button.big{width:min(20vh,96px);height:min(20vh,96px)}
#pad button.on{background:rgba(255,220,150,.45)}
#start,#end{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(10,8,6,.2),rgba(10,8,6,.72));transition:opacity 1.2s}
#end{opacity:0;pointer-events:none}#end.on{opacity:1;pointer-events:auto}
.card{text-align:center;max-width:80%;text-shadow:0 2px 14px rgba(0,0,0,.7)}
.card .k{font-size:clamp(10px,1.3vw,14px);letter-spacing:.3em;text-transform:uppercase;opacity:.8}
.card h1{font:700 clamp(28px,6vw,72px) Kalam,Georgia,serif;margin:.1em 0 .1em}
.card p{font-style:italic;font-size:clamp(12px,1.8vw,20px);margin:0 0 1.2em}
.card button{font:700 clamp(14px,2vw,22px) Kalam,Georgia,serif;color:#2a1a0c;background:#f6d48a;border:0;border-radius:999px;padding:.45em 1.6em;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.4)}
.card .keys{margin-top:1.4em;font-size:clamp(10px,1.3vw,14px);opacity:.85}
#frame.touch .card .keys{display:none}
.card .stats{font-size:clamp(11px,1.4vw,16px);opacity:.9;margin:0 0 1.2em}
#hud{position:absolute;left:6px;bottom:6px;z-index:50;font:11px/1.3 monospace;color:#fff;background:rgba(0,0,0,.45);padding:3px 6px;border-radius:4px;display:none;white-space:pre}
#rotate{display:none}
@media (orientation:portrait) and (pointer:coarse){#rotate{display:flex;position:fixed;inset:auto 0 6% 0;justify-content:center;z-index:60;color:#f6e6c8;font:700 14px Kalam,Georgia,serif;pointer-events:none}}
`;
