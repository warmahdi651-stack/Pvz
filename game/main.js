/* PvZ Remake — Phaser 3 frontend.
   Simulation lives in game/logic.js (window.PVZLogic, tested headless);
   every sprite/background/menu texture is pre-painted once by game/sprites.js
   (window.PVZPaint) and blitted by the engine. This file only renders state,
   handles input and plays synthesized sound. */
(function () {
'use strict';
const L = window.PVZLogic;
const PAINT = window.PVZPaint;
if (!L || !PAINT) { document.getElementById('game').textContent = 'خطا: فایل‌های بازی بارگذاری نشدند'; return; }

const W = L.W, H = L.H, GX = L.GX, GY = L.GY, CW = L.CW, CH = L.CH;
const FONT = 'Nunito,"Segoe UI",Tahoma,sans-serif';
const PLANT_TEX = { w: 240, h: 260 };           // baked plant texture pixels (2x)
const ZOM_TEX = {};                              // per-type baked zombie texture pixels
const ZOMBIE_TYPES = ['basic', 'flag', 'cone', 'newspaper', 'pole', 'bucket', 'football', 'gargantuar', 'imp'];
for (const t of ZOMBIE_TYPES) ZOM_TEX[t] = t === 'gargantuar' ? [260, 380] : t === 'imp' ? [130, 150] : [180, 230];
const ZDESC = {
  basic: 'زامبی معمولی', flag: 'سریع‌تر حرکت می‌کند و موج را شروع می‌کند', cone: 'مخروط روی سرش سپر است',
  newspaper: 'روزنامه‌اش که پاره شود عصبانی و سریع می‌شود!', pole: 'با نیزه می‌پرد؛ بعد از پرش کندتر می‌شود',
  bucket: 'سطل فلزی خیلی سخت جان دارد', football: 'کلاه فوتبال و سرعت بالا', gargantuar: 'غول بزرگ؛ با چوب گیاه را له می‌کند و ایمپ پرت می‌کند!',
  imp: 'کوچک و خیلی سریع — از دست گارگانتور پرت می‌شود'
};

function ensureBaked(scene) {
  if (!scene.textures.exists('lawn_bg')) PAINT.bakeAll(scene);
}
/* Real sprite images (img_keyed/) — heights in logical px for world objects */
const PLANT_H = { sunflower: 112, peashooter: 98, snowpea: 98, repeater: 100, wallnut: 104, potatomine: 62, cherrybomb: 98, chomper: 112, torchwood: 108, cabbagepult: 104, squash: 104 };
const ZOM_H = { basic: 126, flag: 142, cone: 126, newspaper: 120, pole: 150, bucket: 126, football: 126, gargantuar: 198, imp: 64 };
function texWH(scene, key) {
  const tex = scene.textures.get(key);
  const src = tex && tex.getSourceImage();
  return { w: (src && src.width) || 100, h: (src && src.height) || 100 };
}
function fitH(scene, img, h) { const s = texWH(scene, img.texture.key); img.setDisplaySize(h * s.w / s.h, h); return img; }
function fitBox(scene, img, mw, mh) { const s = texWH(scene, img.texture.key); const sc = Math.min(mw / s.w, mh / s.h); img.setDisplaySize(s.w * sc, s.h * sc); return img; }
function plantDisp(scene, tp) { const s = texWH(scene, 'pimg_' + tp); const h = PLANT_H[tp] || 108; return { w: h * s.w / s.h, h }; }
function zomDisp(scene, tp) { const s = texWH(scene, 'zimg_' + tp); const h = ZOM_H[tp] || 126; return { w: h * s.w / s.h, h }; }
function zomDispKey(scene, key, tp) { const s = texWH(scene, key); const h = ZOM_H[tp] || 126; return { w: h * s.w / s.h, h }; }
function plantDispKey(scene, key, tp) { const s = texWH(scene, key); const h = PLANT_H[tp] || 108; return { w: h * s.w / s.h, h }; }
function faNum(n) { return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]); }
function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* unsupported */ } }
function hexNum(css) { return parseInt(String(css).replace('#', ''), 16) || 0xffffff; }
function makeButton(scene, x, y, w, label, cb, opts) {
  opts = opts || {};
  const t = scene.add.text(x, y, label, {
    fontFamily: FONT, fontSize: (opts.fontSize || 22) + 'px', fontStyle: 'bold',
    color: opts.color || '#fff6d8', backgroundColor: opts.bg || '#6e4a26',
    padding: { x: 18, y: 10 },
  }).setOrigin(0.5).setDepth(opts.depth || 50);
  t.setStroke('#2a1a08', 4);
  t.setInteractive({ useHandCursor: true });
  t.on('pointerover', () => t.setScale(1.06));
  t.on('pointerout', () => t.setScale(1));
  t.on('pointerdown', () => { Sfx.play('click'); cb(); });
  return t;
}
function shadowedText(scene, x, y, str, size, color, depth) {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT, fontSize: size + 'px', fontStyle: 'bold', color,
    stroke: '#1d2a10', strokeThickness: Math.max(3, size / 9),
  }).setOrigin(0.5);
  t.setShadow(3, 4, 'rgba(0,0,0,0.45)', 4);
  if (depth !== undefined) t.setDepth(depth);
  return t;
}

/* ================= synthesized sound (WebAudio) ================= */
const Sfx = {
  ctx: null, master: null, muted: false, last: {},
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  throttle(name, ms) {
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < ms) return true;
    this.last[name] = now; return false;
  },
  tone(f0, f1, dur, type, vol, delay) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol, freq, type, delay, sweepTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.setValueAtTime(freq || 800, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  },
  play(name) {
    this.init();
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'click': this.tone(700, 900, 0.06, 'sine', 0.10); break;
      case 'error': this.tone(150, 110, 0.13, 'square', 0.10); break;
      case 'plant': this.tone(200, 90, 0.12, 'triangle', 0.20); this.noise(0.06, 0.10, 500); break;
      case 'shovel': this.noise(0.12, 0.16, 1200, 'bandpass'); this.tone(320, 120, 0.10, 'triangle', 0.12); break;
      case 'pop': this.tone(600, 960, 0.08, 'sine', 0.12); break;
      case 'sun': { const nw = performance.now(); this.sunStreak = (nw - (this.lastSunT || 0) < 1200) ? Math.min((this.sunStreak || 0) + 1, 8) : 0; this.lastSunT = nw; const m = Math.pow(2, this.sunStreak / 12); this.tone(880 * m, 1320 * m, 0.14, 'sine', 0.12); this.tone(1320 * m, 1760 * m, 0.18, 'sine', 0.08, 0.05); break; }
      case 'shoot': if (!this.throttle('shoot', 55)) { this.tone(520, 280, 0.06, 'square', 0.045); } break;
      case 'splat': if (!this.throttle('splat', 60)) { this.noise(0.07, 0.10, 900); this.tone(180, 90, 0.07, 'triangle', 0.08); } break;
      case 'splatS': this.noise(0.20, 0.22, 600); this.tone(130, 40, 0.22, 'sine', 0.25); break;
      case 'chomp': if (!this.throttle('chomp', 90)) { this.noise(0.07, 0.14, 700, 'bandpass'); this.tone(220, 80, 0.07, 'triangle', 0.12); } break;
      case 'gulp': this.tone(300, 720, 0.18, 'sine', 0.16); this.noise(0.10, 0.06, 900); break;
      case 'rip': this.noise(0.25, 0.20, 2500, 'highpass'); this.tone(500, 200, 0.2, 'sawtooth', 0.06); break;
      case 'groan': if (!this.throttle('groan', 1500)) { this.tone(95, 62, 0.5, 'sawtooth', 0.05); this.tone(140, 90, 0.4, 'sawtooth', 0.03, 0.08); } break;
      case 'horn': this.tone(220, 220, 0.4, 'square', 0.12); this.tone(277, 277, 0.4, 'square', 0.09, 0.02); this.tone(165, 165, 0.45, 'square', 0.10, 0.02); break;
      case 'boom': this.noise(0.5, 0.35, 400); this.tone(85, 30, 0.5, 'sine', 0.35); break;
      case 'boomBig': this.noise(0.8, 0.45, 500); this.tone(65, 24, 0.8, 'sine', 0.45); this.tone(120, 40, 0.5, 'triangle', 0.2, 0.03); break;
      case 'smash': this.noise(0.15, 0.25, 500); this.tone(110, 45, 0.18, 'sine', 0.25); break;
      case 'windup': this.tone(600, 920, 0.3, 'sine', 0.06); break;
      case 'vaultStart': case 'vault': this.noise(0.20, 0.12, 600, 'bandpass', 0, 2400); break;
      case 'whoosh': this.noise(0.18, 0.12, 500, 'bandpass', 0, 1800); break;
      case 'mower': this.tone(75, 170, 0.45, 'sawtooth', 0.14); this.noise(0.35, 0.10, 900); break;
      case 'mowerChug': this.tone(95, 55, 0.07, 'square', 0.05); this.noise(0.05, 0.04, 500); break;
      case 'arm': this.tone(420, 840, 0.10, 'sine', 0.12); break;
      case 'squashJump': this.tone(300, 720, 0.15, 'sine', 0.12); break;
      case 'impThrow': this.noise(0.25, 0.14, 700, 'bandpass', 0, 200); this.tone(700, 200, 0.3, 'sine', 0.08); break;
      case 'ignite': this.noise(0.15, 0.12, 3000, 'highpass'); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.16, i * 0.12)); break;
      case 'lose': [392, 330, 262, 165].forEach((f, i) => this.tone(f, f * 0.94, 0.3, 'sawtooth', 0.10, i * 0.18)); break;
    }
  }
};
window.addEventListener('pointerdown', () => { Sfx.init(); Music.ensure(); }, { passive: true });

/* ================= settings (persisted) + background music ================= */
function storeGet(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function storeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }
const SETTINGS = { sound: storeGet('pvz_sound', '1') !== '0', music: storeGet('pvz_music', '1') !== '0' };
Sfx.muted = !SETTINGS.sound;
function setSound(on) { SETTINGS.sound = on; Sfx.muted = !on; storeSet('pvz_sound', on ? '1' : '0'); }
function setMusic(on) { SETTINGS.music = on; storeSet('pvz_music', on ? '1' : '0'); if (on) Music.start(); else Music.stop(); }
function unlockedLevel() { return Math.min(5, Math.max(1, parseInt(storeGet('pvz_unlocked_level', '1'), 10) || 1)); }
function completedSet() { return new Set(storeGet('pvz_completed', '').split(',').filter(Boolean)); }
function markLevelComplete(level) {
  storeSet('pvz_unlocked_level', String(Math.min(5, Math.max(unlockedLevel(), level + 1))));
  const done = completedSet(); done.add(String(level));
  storeSet('pvz_completed', Array.from(done).join(','));
}
const Music = {
  started: false, timer: null, step: 0, nextNote: 0, gain: null, melIdx: 2,
  ensure() { if (SETTINGS.music) this.start(); },
  start() {
    if (this.started) { if (this.gain) this.gain.gain.value = 0.45; return; }
    Sfx.init(); if (!Sfx.ctx) return;
    const ctx = Sfx.ctx;
    this.gain = ctx.createGain(); this.gain.gain.value = 0.45; this.gain.connect(ctx.destination);
    this.started = true; this.nextNote = ctx.currentTime + 0.15; this.step = 0;
    this.timer = setInterval(() => this.schedule(), 120);
  },
  stop() { if (this.gain) this.gain.gain.value = 0; },
  toneAt(freq, t, dur, type, vol) {
    const ctx = Sfx.ctx; if (!ctx || !this.gain) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.gain);
    o.start(t); o.stop(t + dur + 0.05);
  },
  schedule() {
    if (!this.started || !SETTINGS.music || !Sfx.ctx) return;
    const beat = 0.66;
    if (this.nextNote < Sfx.ctx.currentTime) this.nextNote = Sfx.ctx.currentTime + 0.05;
    while (this.nextNote < Sfx.ctx.currentTime + 0.4) {
      this.playStep(this.step, this.nextNote);
      this.nextNote += beat; this.step++;
    }
  },
  playStep(step, t) {
    const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66], [164.81, 196, 246.94]];
    const chord = chords[Math.floor(step / 4) % 4];
    if (step % 4 === 0) for (const f of chord) this.toneAt(f, t, 2.6, 'triangle', 0.045);
    if (step % 4 === 2) for (const f of chord) this.toneAt(f * 2, t, 1.1, 'sine', 0.016);
    if (Math.random() < 0.74) {
      const scale = [0, 2, 4, 7, 9, 12, 14, 16];
      const f = chord[0] * 2 * Math.pow(2, scale[this.melIdx] / 12);
      this.toneAt(f, t, 0.55, 'sine', 0.05);
    }
    if (Math.random() < 0.55) {
      this.melIdx = Math.max(0, Math.min(7, this.melIdx + (Math.random() < 0.5 ? -1 : 1)));
    }
  },
};

/* ================= Boot scene: load real sprite images ================= */
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    for (const tp of L.PLANT_ORDER) this.load.image('pimg_' + tp, 'img_keyed/' + tp + '.png');
    for (const tp of ZOMBIE_TYPES) {
      this.load.image('zimg_' + tp, 'img_keyed/z_' + tp + '.png');
      this.load.image('zimg_' + tp + '_b', 'img_keyed/z_' + tp + '_b.png');
    }
    this.load.image('zimg_newspaper_rage', 'img_keyed/z_newspaper_rage.png');
    this.load.image('lawn_photo', 'img_keyed/lawn_bg.jpg');
    // loading screen (drawn while assets stream in)
    this.add.rectangle(0, 0, W, H, 0x1d3310).setOrigin(0, 0);
    this.add.text(W / 2, 250, 'PLANTS vs ZOMBIES', { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: '#8fe35a' }).setOrigin(0.5).setStroke('#1d2a10', 6);
    this.add.text(W / 2, 292, 'در حال بارگذاری…', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#f3e5b8' }).setOrigin(0.5);
    this.add.rectangle(W / 2 - 210, 332, 420, 18, 0x0a1406).setOrigin(0, 0.5).setStrokeStyle(2, 0xf3e5b8);
    this._loadBar = this.add.rectangle(W / 2 - 208, 332, 416, 12, 0x7ec850).setOrigin(0, 0.5);
    this._loadBar.scaleX = 0.001;
    this.load.on('progress', (v) => { if (this._loadBar) this._loadBar.scaleX = Math.max(0.001, v); });
  }
  create() {
    ensureBaked(this);
    this.scene.start('Title');
  }
}

/* ================= Title scene ================= */
class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  create() {
    ensureBaked(this);
    this.add.image(W / 2, H / 2, 'lawn_photo').setDisplaySize(W, H).setDepth(0);
    this.add.rectangle(0, 0, W, H, 0x0a1406, 0.38).setOrigin(0, 0).setDepth(1);
    for (let i = 0; i < 3; i++) {
      const cg = this.add.graphics().setDepth(2).setAlpha(0.55);
      const cx = 130 + i * 370, cy = 36 + i * 20;
      cg.fillStyle(0xffffff, 0.8);
      cg.fillEllipse(cx, cy, 118, 32); cg.fillEllipse(cx - 36, cy + 6, 72, 24); cg.fillEllipse(cx + 40, cy + 6, 80, 26); cg.fillCircle(cx - 6, cy - 12, 20);
      this.tweens.add({ targets: cg, x: 70, duration: 24000 + i * 8000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    const t1 = shadowedText(this, W / 2, 92, 'PLANTS', 72, '#8fe35a', 10);
    const t2 = shadowedText(this, W / 2, 148, '- vs -', 34, '#ffd94d', 10);
    const t3 = shadowedText(this, W / 2, 212, 'ZOMBIES', 72, '#c9a0ff', 10);
    [t1, t3].forEach((t, i) => this.tweens.add({ targets: t, scale: { from: 1, to: 1.03 }, duration: 1400 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    shadowedText(this, W / 2, 268, 'بازسازی کامل با موتور Phaser ۳ — گرافیک نقاشی‌شده', 20, '#f3e5b8', 10);

    const pea = this.add.image(228, 472, 'pimg_peashooter').setOrigin(0.5, 0.98).setDepth(5);
    fitH(this, pea, 168);
    this._peaImg = pea;
    this._titlePeas = [];
    for (let i = 0; i < 3; i++) {
      const pim = this.add.image(300 + i * 150, 350, 'pea').setOrigin(0.5).setDisplaySize(19, 19).setDepth(5);
      this._titlePeas.push(pim);
    }
    const walker = this.add.image(W + 90, 548, 'zimg_basic').setOrigin(0.5, 0.98).setDepth(3);
    fitH(this, walker, 138);
    this._walker = walker;
    this.tweens.add({ targets: walker, x: -90, duration: 18000, repeat: -1, ease: 'None' });
    this.tweens.add({ targets: pea, y: 462, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const zom = this.add.image(742, 488, 'zimg_basic').setOrigin(0.5, 0.98).setDepth(5);
    fitH(this, zom, 208);
    this.tweens.add({ targets: zom, x: 722, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const garg = this.add.image(842, 494, 'zimg_gargantuar').setOrigin(0.5, 0.98).setDepth(4);
    fitH(this, garg, 218);
    this.tweens.add({ targets: garg, y: 488, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    makeButton(this, W / 2, 318, 330, '▶  ماجراجویی', () => this.scene.start('LevelMap'), { fontSize: 26, bg: '#b83a1e' });
    makeButton(this, W / 2, 384, 330, 'آلبوم گیاهان و زامبی‌ها', () => this.scene.start('Almanac'), { fontSize: 22 });
    makeButton(this, W / 2, 450, 330, 'تنظیمات', () => { this.settingsBox.setVisible(true); this.helpBox.setVisible(false); }, { fontSize: 22 });
    makeButton(this, W / 2, 516, 330, 'راهنما', () => { this.helpBox.setVisible(!this.helpBox.visible); this.settingsBox.setVisible(false); }, { fontSize: 22 });
    shadowedText(this, W / 2, 576, 'لمسی: خورشید = جمع  •  بذر چپ + خانهٔ چمن = کاشت  •  بیل و MENU بالا', 16, '#e8f2d0', 10);

    // help panel
    const box = this.add.container(0, 0).setDepth(100).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0x1c1408, 0.88); g.fillRect(0, 0, W, H);
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(180, 120, 600, 350, 18);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(180, 120, 600, 350, 18);
    box.add(g);
    const lines = [
      ['راهنمای بازی', 26, '#7a3b00'],
      ['خورشیدهای روی چمن را لمس کن تا جمع شوند؛ آفتابگردون هم خورشید می‌سازد.', 18, '#332211'],
      ['بذر را از ستون چپ لمس کن (یا بکش) و روی خانهٔ چمن رها کن تا کاشته شود.', 18, '#332211'],
      ['بیل بالای صفحه گیاه را برمی‌دارد. MENU منوی توقف است.', 18, '#332211'],
      ['موج‌های بزرگ را در نوار پیشرفت بالای صفحه ببین.', 18, '#332211'],
      ['اگر زامبی از سمت چپ چمن رد شود، چمن‌زن نجاتت می‌دهد؛', 18, '#332211'],
      ['اگر زامبی دیگری رد شود، بازی تمام است. از خانه‌ات محافظت کن!', 18, '#332211'],
    ];
    lines.forEach((ln, i) => {
      const t = this.add.text(W / 2, 158 + i * 44, ln[0], { fontFamily: FONT, fontSize: ln[1] + 'px', fontStyle: 'bold', color: ln[2] }).setOrigin(0.5);
      box.add(t);
    });
    const back = makeButton(this, W / 2, 436, 200, 'بستن', () => box.setVisible(false), { fontSize: 20 });
    back.setDepth(101); box.add(back);
    this.helpBox = box;

    // settings panel
    const sbox = this.add.container(0, 0).setDepth(100).setVisible(false);
    const sg = this.add.graphics();
    sg.fillStyle(0x1c1408, 0.88); sg.fillRect(0, 0, W, H);
    sg.fillStyle(0xf3e5b8); sg.fillRoundedRect(280, 150, 400, 300, 18);
    sg.lineStyle(4, 0x7a5c2e); sg.strokeRoundedRect(280, 150, 400, 300, 18);
    sbox.add(sg);
    const st = this.add.text(W / 2, 198, 'تنظیمات', { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5);
    sbox.add(st);
    this.titleSoundBtn = makeButton(this, W / 2, 262, 260, '', () => { setSound(!SETTINGS.sound); this.refreshTitleSettings(); }, { fontSize: 21 });
    this.titleSoundBtn.setDepth(101); sbox.add(this.titleSoundBtn);
    this.titleMusicBtn = makeButton(this, W / 2, 322, 260, '', () => { setMusic(!SETTINGS.music); this.refreshTitleSettings(); }, { fontSize: 21 });
    this.titleMusicBtn.setDepth(101); sbox.add(this.titleMusicBtn);
    const sback = makeButton(this, W / 2, 392, 200, 'بستن', () => sbox.setVisible(false), { fontSize: 20 });
    sback.setDepth(101); sbox.add(sback);
    this.settingsBox = sbox;
    this.refreshTitleSettings();
  }
  refreshTitleSettings() {
    if (this.titleSoundBtn) this.titleSoundBtn.setText(SETTINGS.sound ? 'صدا: روشن' : 'صدا: خاموش');
    if (this.titleMusicBtn) this.titleMusicBtn.setText(SETTINGS.music ? 'موسیقی: روشن' : 'موسیقی: خاموش');
  }
  update(time) {
    if (this._titlePeas && this._peaImg) {
      for (const pim of this._titlePeas) {
        pim.x += 3.4;
        pim.y = this._peaImg.y - 124;
        if (pim.x > W + 26) pim.x = this._peaImg.x + 66;
      }
    }
    if (this._walker) {
      this._walker.setTexture(Math.floor(time / 430) % 2 === 0 ? 'zimg_basic' : 'zimg_basic_b');
    }
  }
}

/* ================= Almanac scene ================= */
const ZLABEL = { basic: 'Zombie', flag: 'Flag Zombie', cone: 'Conehead', newspaper: 'Newspaper', pole: 'Pole Vaulting', bucket: 'Buckethead', football: 'Football', gargantuar: 'Gargantuar', imp: 'Imp' };
class AlmanacScene extends Phaser.Scene {
  constructor() { super('Almanac'); }
  create() {
    ensureBaked(this);
    this.tab = 'plants';
    this.add.image(W / 2, H / 2, 'lawn_photo').setDisplaySize(W, H).setAlpha(0.5).setDepth(0);
    this.add.rectangle(0, 0, W, H, 0x0a1406, 0.35).setOrigin(0, 0).setDepth(1);
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0xf3e5b8, 0.97); g.fillRoundedRect(24, 18, W - 48, H - 36, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(24, 18, W - 48, H - 36, 16);
    shadowedText(this, W / 2, 48, 'آلبوم مهاجمان و مدافعان', 30, '#7a3b00', 3);
    makeButton(this, 86, 48, 116, 'بازگشت', () => this.scene.start('Title'), { fontSize: 18 });
    this.tabPlantBtn = makeButton(this, 336, 94, 190, 'گیاهان', () => { this.tab = 'plants'; this.buildTab(); }, { fontSize: 21 });
    this.tabZomBtn = makeButton(this, 546, 94, 190, 'زامبی‌ها', () => { this.tab = 'zombies'; this.buildTab(); }, { fontSize: 21 });
    this.content = this.add.container(0, 0).setDepth(3);
    this.buildDetail();
    this.buildTab();
  }
  refreshTabs() {
    if (this.tabPlantBtn) this.tabPlantBtn.style.setBackgroundColor(this.tab === 'plants' ? '#b83a1e' : '#6e4a26');
    if (this.tabZomBtn) this.tabZomBtn.style.setBackgroundColor(this.tab === 'zombies' ? '#b83a1e' : '#6e4a26');
  }
  buildTab() {
    this.refreshTabs();
    for (const ch of this.content.list.slice()) ch.destroy();
    if (this.tab === 'plants') this.buildPlantGrid(); else this.buildZombieGrid();
  }
  buildPlantGrid() {
    L.PLANT_ORDER.forEach((tp, i) => {
      const def = L.DEFS[tp];
      const col = i % 4, row = (i / 4) | 0;
      const x = 44 + col * 228, y = 122 + row * 120;
      const card = this.add.graphics();
      card.fillStyle(0xfff6d8); card.fillRoundedRect(x, y, 214, 110, 10);
      card.lineStyle(2.5, 0xa8843c); card.strokeRoundedRect(x, y, 214, 110, 10);
      this.content.add(card);
      const icon = this.add.image(x + 52, y + 96, 'pimg_' + tp).setOrigin(0.5, 0.98).setDepth(4);
      fitBox(this, icon, 86, 84);
      this.content.add(icon);
      const name = this.add.text(x + 96, y + 12, def.fa, { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#4a2c08' }).setDepth(4);
      const en = this.add.text(x + 96, y + 36, def.label, { fontFamily: FONT, fontSize: '12px', color: '#8a7a5a' }).setDepth(4);
      const desc = this.add.text(x + 96, y + 54, def.desc, { fontFamily: FONT, fontSize: '14px', color: '#5a4632', wordWrap: { width: 112 } }).setDepth(4);
      const sun = this.add.image(x + 104, y + 98, 'sun_small').setDisplaySize(15, 15).setDepth(4);
      const cost = this.add.text(x + 116, y + 98, String(def.cost), { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#b06a00' }).setOrigin(0, 0.5).setDepth(4);
      this.content.add([name, en, desc, sun, cost]);
      const zone = this.add.zone(x + 107, y + 55, 214, 110).setInteractive({ useHandCursor: true }).setDepth(5);
      zone.on('pointerdown', () => { Sfx.play('click'); this.openDetail('plant', tp); });
      this.content.add(zone);
    });
  }
  buildZombieGrid() {
    ZOMBIE_TYPES.forEach((tp, i) => {
      const col = i % 5, row = (i / 5) | 0;
      const x = 40 + col * 182, y = 126 + row * 188;
      const card = this.add.graphics();
      card.fillStyle(0xe8e2d0); card.fillRoundedRect(x, y, 170, 172, 10);
      card.lineStyle(2.5, 0x8a8474); card.strokeRoundedRect(x, y, 170, 172, 10);
      this.content.add(card);
      const icon = this.add.image(x + 85, y + 126, 'zimg_' + tp).setOrigin(0.5, 0.98).setDepth(4);
      fitBox(this, icon, 132, 108);
      this.content.add(icon);
      const name = this.add.text(x + 85, y + 140, L.ZOMBIE_INFO[tp].fa, { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#3a3428' }).setOrigin(0.5).setDepth(4);
      this.content.add(name);
      const zone = this.add.zone(x + 85, y + 86, 170, 172).setInteractive({ useHandCursor: true }).setDepth(5);
      zone.on('pointerdown', () => { Sfx.play('click'); this.openDetail('zombie', tp); });
      this.content.add(zone);
    });
  }
  buildDetail() {
    const box = this.add.container(0, 0).setDepth(100).setVisible(false);
    const dim = this.add.rectangle(0, 0, W, H, 0x060a04, 0.72).setOrigin(0, 0).setInteractive();
    box.add(dim);
    const g = this.add.graphics();
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(250, 62, 460, 476, 18);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(250, 62, 460, 476, 18);
    box.add(g);
    this.detailImg = this.add.image(W / 2, 344, 'pimg_sunflower').setOrigin(0.5, 0.98);
    box.add(this.detailImg);
    this.tweens.add({ targets: this.detailImg, y: 332, duration: 750, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.detailName = this.add.text(W / 2, 104, '', { fontFamily: FONT, fontSize: '29px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5);
    this.detailSub = this.add.text(W / 2, 140, '', { fontFamily: FONT, fontSize: '15px', color: '#8a7a5a' }).setOrigin(0.5);
    this.detailDesc = this.add.text(W / 2, 358, '', { fontFamily: FONT, fontSize: '17px', color: '#4a3420', align: 'center', wordWrap: { width: 400 } }).setOrigin(0.5, 0);
    this.detailStats = this.add.text(W / 2, 452, '', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#7a4a00', align: 'center' }).setOrigin(0.5);
    box.add([this.detailName, this.detailSub, this.detailDesc, this.detailStats]);
    const closeBtn = makeButton(this, W / 2, 502, 190, 'بستن', () => box.setVisible(false), { fontSize: 20 });
    closeBtn.setDepth(101); box.add(closeBtn);
    this.detailBox = box;
  }
  openDetail(kind, tp) {
    if (kind === 'plant') {
      const def = L.DEFS[tp];
      this.detailImg.setTexture('pimg_' + tp);
      fitBox(this, this.detailImg, 310, 225);
      this.detailName.setText(def.fa);
      this.detailSub.setText(def.label);
      this.detailDesc.setText(def.desc);
      this.detailStats.setText('هزینه: ' + def.cost + ' خورشید  •  جان: ' + def.hp + '\nخنک‌شدن: ' + def.cooldown + ' ثانیه');
    } else {
      const d = L.ZDEF[tp];
      this.detailImg.setTexture('zimg_' + tp);
      fitBox(this, this.detailImg, 310, 225);
      this.detailName.setText(L.ZOMBIE_INFO[tp].fa);
      this.detailSub.setText(ZLABEL[tp]);
      this.detailDesc.setText(ZDESC[tp]);
      this.detailStats.setText('جان: ' + d.hp + (d.accHp ? '  •  زره: ' + d.accHp : '') + '\nسرعت: ' + d.speed);
    }
    this.detailBox.setVisible(true);
  }
}

/* ================= Seed chooser scene ================= */
class ChooserScene extends Phaser.Scene {
  constructor() { super('Chooser'); }
  create(data) {
    ensureBaked(this);
    this.level = (data && data.level) || 1;
    const unlocked = L.levelPlantUnlocks(this.level);
    const DEF_ORDER = L.DEFAULT_LOADOUT.concat(['torchwood', 'cabbagepult', 'squash']);
    this.unlocked = unlocked;
    this.selected = DEF_ORDER.filter(t => unlocked.indexOf(t) >= 0).slice(0, 8);
    this.add.image(W / 2, H / 2, 'lawn_photo').setDisplaySize(W, H).setAlpha(0.55).setDepth(0);
    this.add.rectangle(0, 0, W, H, 0x0a1406, 0.35).setOrigin(0, 0).setDepth(1);
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0xf3e5b8, 0.97); g.fillRoundedRect(24, 18, W - 48, H - 36, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(24, 18, W - 48, H - 36, 16);
    shadowedText(this, 322, 42, 'بذرهایت را انتخاب کن', 27, '#7a3b00', 3);
    this.add.text(610, 42, 'روز ' + faNum(this.level), { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#b83a1e' }).setOrigin(0.5).setDepth(3);
    // loadout slots (top-left)
    this.slotImgs = [];
    for (let i = 0; i < 8; i++) {
      const x = 34 + i * 72, y = 62;
      const sg = this.add.graphics().setDepth(3);
      sg.fillStyle(0xfff6d8); sg.fillRoundedRect(x, y, 66, 76, 8);
      sg.lineStyle(2.5, 0xa8843c); sg.strokeRoundedRect(x, y, 66, 76, 8);
      const im = this.add.image(x + 33, y + 68, 'pimg_sunflower').setOrigin(0.5, 0.98).setDepth(4).setVisible(false);
      this.slotImgs.push(im);
    }
    this.startBtn = makeButton(this, 800, 100, 204, 'شروع!', () => {
      if (this.selected.length) this.scene.start('Game', { loadout: this.selected.slice(), level: this.level });
      else Sfx.play('error');
    }, { fontSize: 27, bg: '#b83a1e' });
    makeButton(this, 800, 158, 180, 'بازگشت', () => this.scene.start('LevelMap'), { fontSize: 18 });
    // zombies of this level
    this.add.text(650, 192, 'زامبی‌های این مرحله:', { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0, 0.5).setDepth(3);
    L.levelZombiePool(this.level).forEach((zt, i) => {
      const im = this.add.image(662 + i * 37, 234, 'zimg_' + zt).setOrigin(0.5, 0.98).setDepth(4);
      fitBox(this, im, 33, 40);
    });
    // preview panel (right)
    const pg = this.add.graphics().setDepth(3);
    pg.fillStyle(0xfff6d8); pg.fillRoundedRect(648, 252, 288, 300, 12);
    pg.lineStyle(3, 0xa8843c); pg.strokeRoundedRect(648, 252, 288, 300, 12);
    this.previewName = this.add.text(792, 276, '', { fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5).setDepth(4);
    this.previewImg = this.add.image(792, 412, 'pimg_sunflower').setOrigin(0.5, 0.98).setDepth(4);
    this.previewDesc = this.add.text(792, 426, '', { fontFamily: FONT, fontSize: '15px', color: '#5a4632', align: 'center', wordWrap: { width: 260 } }).setOrigin(0.5, 0).setDepth(4);
    this.previewStats = this.add.text(792, 498, '', { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#7a4a00', align: 'center' }).setOrigin(0.5).setDepth(4);
    this.tweens.add({ targets: this.previewImg, y: 404, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // plant cards grid (unlocked only)
    this.cardGs = [];
    unlocked.forEach((tp, i) => {
      const col = i % 4, row = (i / 4) | 0;
      const x = 30 + col * 154, y = 164 + row * 126;
      const cg = this.add.graphics().setDepth(3);
      this.cardGs.push({ g: cg, x, y, tp });
      const im = this.add.image(x + 74, y + 80, 'pimg_' + tp).setOrigin(0.5, 0.98).setDepth(4);
      fitBox(this, im, 100, 58);
      this.add.text(x + 74, y + 8, L.DEFS[tp].fa, { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#4a2c08' }).setOrigin(0.5).setDepth(4);
      const sun = this.add.image(x + 40, y + 102, 'sun_small').setDisplaySize(15, 15).setDepth(4);
      this.add.text(x + 58, y + 102, String(L.DEFS[tp].cost), { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#b06a00' }).setOrigin(0, 0.5).setDepth(4);
      const zone = this.add.zone(x + 74, y + 58, 148, 116).setInteractive({ useHandCursor: true }).setDepth(5);
      zone.on('pointerdown', () => {
        const ix = this.selected.indexOf(tp);
        if (ix >= 0) this.selected.splice(ix, 1);
        else if (this.selected.length < 8) this.selected.push(tp);
        else { Sfx.play('error'); this.refreshPreview(tp); return; }
        Sfx.play('click');
        this.refreshChooser();
        this.refreshPreview(tp);
      });
    });
    this.add.text(322, 566, 'کارت را لمس کن: انتخاب / حذف — پیش‌نمایش گیاه سمت راست است (حداکثر ۸ بذر)', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#7a5c2e' }).setOrigin(0.5).setDepth(3);
    this.refreshChooser();
    this.refreshPreview('sunflower');
  }
  refreshPreview(tp) {
    const def = L.DEFS[tp];
    this.previewImg.setTexture('pimg_' + tp);
    fitBox(this, this.previewImg, 210, 150);
    this.previewName.setText(def.fa);
    this.previewDesc.setText(def.desc);
    this.previewStats.setText('هزینه: ' + def.cost + ' خورشید  •  جان: ' + def.hp + '\nخنک‌شدن: ' + def.cooldown + ' ثانیه');
  }
  refreshChooser() {
    this.slotImgs.forEach((im, i) => {
      const tp = this.selected[i];
      if (tp) { im.setTexture('pimg_' + tp); fitBox(this, im, 56, 56); im.setVisible(true); }
      else im.setVisible(false);
    });
    for (const c of this.cardGs) {
      const sel = this.selected.indexOf(c.tp) >= 0;
      c.g.clear();
      c.g.fillStyle(sel ? 0xd8f2b0 : 0xfff6d8); c.g.fillRoundedRect(c.x, c.y, 148, 116, 10);
      c.g.lineStyle(3.5, sel ? 0x4c9427 : 0xa8843c); c.g.strokeRoundedRect(c.x, c.y, 148, 116, 10);
      if (sel) {
        c.g.fillStyle(0x4c9427); c.g.fillCircle(c.x + 132, c.y + 15, 11);
        c.g.lineStyle(2.5, 0xffffff); c.g.lineBetween(c.x + 127, c.y + 15, c.x + 131, c.y + 20);
        c.g.lineBetween(c.x + 131, c.y + 20, c.x + 138, c.y + 9);
      }
    }
    this.startBtn.setText(this.selected.length ? 'شروع! (' + this.selected.length + '/۸)' : 'حداقل یک بذر انتخاب کن');
    this.startBtn.setAlpha(this.selected.length ? 1 : 0.55);
  }
}

/* ================= Level map scene ================= */
class LevelMapScene extends Phaser.Scene {
  constructor() { super('LevelMap'); }
  create() {
    ensureBaked(this);
    this.add.image(W / 2, H / 2, 'lawn_photo').setDisplaySize(W, H).setAlpha(0.5).setDepth(0);
    this.add.rectangle(0, 0, W, H, 0x0a1406, 0.35).setOrigin(0, 0).setDepth(1);
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0xf3e5b8, 0.97); g.fillRoundedRect(24, 18, W - 48, H - 36, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(24, 18, W - 48, H - 36, 16);
    shadowedText(this, W / 2, 52, 'ماجراجویی — روزها', 30, '#7a3b00', 3);
    makeButton(this, 86, 52, 116, 'بازگشت', () => this.scene.start('Title'), { fontSize: 18 });
    const unlocked = unlockedLevel(), done = completedSet();
    const pts = [[150, 452], [335, 318], [512, 402], [688, 266], [842, 352]];
    const path = this.add.graphics().setDepth(3);
    path.lineStyle(12, 0xc9a869, 0.95);
    for (let i = 0; i < pts.length - 1; i++) path.lineBetween(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    path.lineStyle(3, 0x8a6a3f, 0.9);
    for (let i = 0; i < pts.length - 1; i++) path.lineBetween(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    pts.forEach((pt, i) => {
      const lv = i + 1;
      const isDone = done.has(String(lv));
      const isLocked = lv > unlocked;
      const sg = this.add.graphics().setDepth(4);
      sg.fillStyle(0x2a1a08, 0.35); sg.fillCircle(pt[0] + 3, pt[1] + 5, 46);
      sg.fillStyle(isLocked ? 0x9a9585 : isDone ? 0x7ec850 : 0xf3e5b8);
      sg.fillCircle(pt[0], pt[1], 46);
      sg.lineStyle(4, isLocked ? 0x6e6a5e : 0x7a5c2e); sg.strokeCircle(pt[0], pt[1], 46);
      if (!isLocked) { sg.lineStyle(2, 0xffffff, 0.6); sg.strokeCircle(pt[0], pt[1], 38); }
      if (isDone) {
        sg.lineStyle(6, 0x2e6b12);
        sg.lineBetween(pt[0] - 17, pt[1] + 15, pt[0] - 6, pt[1] + 26);
        sg.lineBetween(pt[0] - 6, pt[1] + 26, pt[0] + 18, pt[1] + 1);
      }
      if (isLocked) {
        sg.fillStyle(0x4a463c); sg.fillRoundedRect(pt[0] - 12, pt[1] + 9, 24, 18, 3);
        sg.lineStyle(4, 0x4a463c); sg.beginPath(); sg.arc(pt[0], pt[1] + 9, 10, Math.PI, 0); sg.strokePath();
        sg.fillStyle(0xd8d2c2); sg.fillCircle(pt[0], pt[1] + 17, 3);
      }
      const numTxt = this.add.text(pt[0], pt[1] - 6, isLocked ? '؟' : faNum(lv), { fontFamily: FONT, fontSize: '32px', fontStyle: 'bold', color: isLocked ? '#5a564c' : '#7a3b00' }).setOrigin(0.5).setDepth(5);
      this.add.text(pt[0], pt[1] + 54, 'روز ' + faNum(lv), { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: isLocked ? '#8a8578' : '#4a3420' }).setOrigin(0.5).setDepth(5);
      const zone = this.add.zone(pt[0], pt[1], 100, 100).setInteractive({ useHandCursor: !isLocked }).setDepth(6);
      zone.on('pointerdown', () => {
        if (isLocked) {
          Sfx.play('error'); buzz(35);
          this.tweens.add({ targets: sg, x: 5, duration: 45, yoyo: true, repeat: 3 });
        } else {
          Sfx.play('click'); buzz(12);
          this.scene.start('Chooser', { level: lv });
        }
      });
      if (!isLocked && !isDone) this.tweens.add({ targets: numTxt, scale: { from: 1, to: 1.18 }, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    shadowedText(this, W / 2, 566, 'روزهای قفل را با بردن مرحلهٔ قبل باز کن', 17, '#f3e5b8', 5);
  }
}

/* ================= Game scene ================= */
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }
  create(data) {
    ensureBaked(this);
    this.loadout = (data && data.loadout && data.loadout.length ? data.loadout : L.DEFAULT_LOADOUT).slice();
    this.level = (data && data.level) || 1;
    this.S = L.createState(this.loadout, this.level);
    this.selectedType = null;
    this.dragType = null;
    this.shovelMode = false;
    this.menuOpen = false;
    this.endShown = false;
    this._suppress = false;
    this.acc = 0;
    this.mouse = { x: -100, y: -100 };
    this.particles = [];
    this.floats = [];
    this.explosions = [];
    this.plantSprites = new Map();
    this.zombieSprites = new Map();
    this.polesShown = 0;
    this.lastSun = -1;
    this.lastHint = '';
    this.hintDirty = true;
    this.tutSun = false;
    this.rings = [];
    this.chugT = 0;
    this.clouds = [{ x: 120, y: GY + 16, s: 1, v: 7 }, { x: 430, y: GY + 30, s: 1.35, v: 10 }, { x: 730, y: GY + 10, s: 0.8, v: 5 }];

    this.add.image(W / 2, H / 2, 'lawn_bg').setDisplaySize(W, H).setDepth(-100);
    this.cloudGfx = this.add.graphics().setDepth(-50);
    this.hoverGfx = this.add.graphics().setDepth(40);
    this.poleImgs = [];
    this.plantShadowImgs = new Map();
    this.mowerImgs = [];
    for (let r = 0; r < 5; r++) {
      this.mowerImgs.push(this.add.image(GX - 36 + 40, L.feetYOf(r) + 8, 'mower').setOrigin(0.514, 0.818).setDisplaySize(70, 55).setDepth(r * 10 + 1));
    }
    this.peaImgs = [];
    for (let i = 0; i < 90; i++) this.peaImgs.push(this.add.image(-100, -100, 'pea').setOrigin(0.5).setDisplaySize(20, 20).setVisible(false));
    this.lobImgs = [];
    for (let i = 0; i < 14; i++) this.lobImgs.push(this.add.image(-100, -100, 'cabbage').setOrigin(0.5).setDisplaySize(24, 24).setVisible(false));
    this.sunImgs = [];
    for (let i = 0; i < 26; i++) this.sunImgs.push(this.add.image(-100, -100, 'sun_token').setOrigin(0.5).setDisplaySize(55, 55).setVisible(false));
    this.pfx = this.add.graphics().setDepth(700);
    this.ghost = this.add.image(-100, -100, 'pimg_peashooter').setOrigin(0.5, 0.98).setAlpha(0.55).setVisible(false).setDepth(850);

    /* ---- top bar ---- */
    this.barStatic = this.add.graphics().setDepth(900);
    const bs = this.barStatic;
    bs.fillStyle(0x7a5228);
    bs.fillRect(0, 0, W, 78);
    bs.fillStyle(0x9a6a38, 0.5); bs.fillRect(0, 4, W, 14);
    bs.fillStyle(0x54371a, 0.55); bs.fillRect(0, 54, W, 24);
    bs.fillStyle(0xffe6b4, 0.18); bs.fillRect(0, 0, W, 4);
    bs.lineStyle(1.6, 0x3c2410, 0.45);
    for (let x = 64; x < W; x += 64) bs.lineBetween(x, 4, x, 74);
    bs.lineStyle(1.3, 0x2d1c08, 0.25);
    for (let i = 0; i < 22; i++) {
      const gy = 8 + ((i * 29) % 62), gx = (i * 197) % (W - 180);
      bs.lineBetween(gx, gy, gx + 90 + ((i * 11) % 30), gy + ((i % 3) - 1) * 2);
    }
    bs.fillStyle(0x2a1a08, 0.65); bs.fillRect(0, 74, W, 4);
    // left seed-column backing (wood panel behind the vertical packets)
    bs.fillStyle(0x6e4a26, 0.92); bs.fillRoundedRect(4, 80, 112, H - 88, 10);
    bs.fillStyle(0x8a5f30, 0.85); bs.fillRoundedRect(8, 84, 104, H - 96, 8);
    bs.lineStyle(2.5, 0x3c2410, 0.8); bs.strokeRoundedRect(4, 80, 112, H - 88, 10);
    // sun box
    const sb = L.SUN_BOX;
    bs.fillStyle(0xf3e5b8); bs.fillRoundedRect(sb.x, sb.y, sb.w, sb.h, 8);
    bs.lineStyle(2.5, 0x7a5c2e); bs.strokeRoundedRect(sb.x, sb.y, sb.w, sb.h, 8);
    // menu plate
    const mr = L.MENU_RECT;
    bs.fillStyle(0x8a3520);
    bs.fillRoundedRect(mr.x, mr.y, mr.w, mr.h, 10);
    bs.fillStyle(0xa8442a, 0.8); bs.fillRoundedRect(mr.x + 3, mr.y + 3, mr.w - 6, 12, 6);
    bs.lineStyle(3, 0xffcf2e, 0.9); bs.strokeRoundedRect(mr.x, mr.y, mr.w, mr.h, 10);
    // progress plate
    const pg = L.PROG;
    bs.fillStyle(0x241a0e, 0.92); bs.fillRoundedRect(pg.x - 7, pg.y - 6, pg.w + 14, pg.h + 12, 8);
    bs.lineStyle(2, 0x8a6a3f); bs.strokeRoundedRect(pg.x - 7, pg.y - 6, pg.w + 14, pg.h + 12, 8);
    this.sunIcon = this.add.image(sb.x + 28, sb.y + sb.h / 2, 'sun_token').setDisplaySize(36, 36).setDepth(911);
    this.tweens.add({ targets: this.sunIcon, rotation: '+=6.283', duration: 9000, repeat: -1 });
    this.sunText = this.add.text(sb.x + 66, sb.y + sb.h / 2, '50', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#7a4a00' }).setOrigin(0.5).setDepth(912);
    const menuTxt = this.add.text(mr.x + mr.w / 2, mr.y + mr.h / 2, 'MENU', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#fff6d8' }).setOrigin(0.5).setDepth(912).setStroke('#3a1408', 4);
    menuTxt.setInteractive({ useHandCursor: true });
    menuTxt.on('pointerdown', () => { this._suppress = true; this.toggleMenu(); });

    this.dynGfx = this.add.graphics().setDepth(910);
    this.packetImgs = [];
    this.packetBaseScales = [];
    this.packetCostTexts = [];
    this.loadout.forEach((tp, i) => {
      const r = L.packetRect(i);
      const im = this.add.image(r.x + r.w / 2, r.y + 44, 'pimg_' + tp).setOrigin(0.5, 0.98).setDepth(912);
      fitBox(this, im, 88, 42);
      this.packetImgs.push(im);
      this.packetBaseScales.push(im.scaleX);
      const mini = this.add.image(r.x + 13, r.y + r.h - 10, 'sun_small').setDisplaySize(14, 14).setDepth(913);
      const ct = this.add.text(r.x + 22, r.y + r.h - 5, String(L.DEFS[tp].cost), { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#332211' }).setOrigin(0, 1).setDepth(913);
      this.packetCostTexts.push(ct);
    });
    const shr = L.SHOVEL_RECT;
    this.shovelImg = this.add.image(shr.x + shr.w / 2, shr.y + shr.h / 2, 'shovel').setOrigin(0.5).setDisplaySize(34, 49).setDepth(912);
    this.brainImg = this.add.image(pg.x + pg.w - 16, pg.y + pg.h / 2, 'brain').setDisplaySize(26, 26).setDepth(913);
    this.progHead = this.add.image(pg.x, pg.y + pg.h / 2, 'zimg_basic').setOrigin(0.5).setDepth(913);
    fitBox(this, this.progHead, 20, 26);

    this.hintText = this.add.text(480, H - 8, '', { fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#ffffff', stroke: '#20300e', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(920);
    this.bannerText = this.add.text(W / 2, 250, '', { fontFamily: FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffdf5e', stroke: '#4a1500', strokeThickness: 8 }).setOrigin(0.5).setDepth(950).setVisible(false);
    this.bannerText.setShadow(4, 5, 'rgba(0,0,0,0.5)', 6);

    this.buildMenuOverlay();
    this.buildEndOverlay();

    /* ---- input ---- */
    this.input.on('pointermove', (p) => { this.mouse.x = p.worldX; this.mouse.y = p.worldY; });
    this.input.on('pointerdown', (p) => this.onPointerDown(p));
    this.input.on('pointerup', (p) => this.onPointerUp(p));
    this.input.keyboard.on('keydown', (e) => this.onKey(e));
    this.input.manager.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    window.__pvzGame = this; // handy for debugging / screenshots
  }

  cellAt(x, y) {
    const c = Math.floor((x - GX) / CW), r = Math.floor((y - GY) / CH);
    if (c < 0 || c > 8 || r < 0 || r > 4) return null;
    return { c, r };
  }
  onKey(e) {
    Sfx.init();
    if (this.endShown) return;
    if (e.code === 'Space') { this.toggleMenu(); return; }
    if (this.menuOpen) { if (e.code === 'Escape') this.toggleMenu(); return; }
    if (e.code === 'Escape') { this.selectedType = null; this.shovelMode = false; this.hintDirty = true; return; }
    if (e.code === 'KeyM') { Sfx.muted = !Sfx.muted; return; }
    if (e.code === 'KeyS') { this.shovelMode = !this.shovelMode; if (this.shovelMode) this.selectedType = null; this.hintDirty = true; Sfx.play('click'); return; }
    if (e.code && e.code.indexOf('Digit') === 0) {
      const i = parseInt(e.code.slice(5), 10) - 1;
      if (this.loadout[i]) { this.selectedType = this.selectedType === this.loadout[i] ? null : this.loadout[i]; this.shovelMode = false; this.hintDirty = true; Sfx.play('click'); }
    }
  }
  onPointerDown(p) {
    Sfx.init();
    if (this._suppress) { this._suppress = false; return; }
    if (this.menuOpen || this.endShown) return;
    const x = p.worldX, y = p.worldY;
    if (p.event && p.event.button === 2) { this.selectedType = null; this.dragType = null; this.shovelMode = false; this.hintDirty = true; return; }
    const S = this.S;
    // 1) suns first (generous touch radius for mobile)
    let best = null, bd = 1e9;
    for (const s of S.suns) {
      if (s.state === 'collect') continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < 46 && d < bd) { bd = d; best = s; }
    }
    if (best) { L.collectSun(S, best); return; }
    // 2) left seed column (mobile layout)
    if (x < 118) {
      for (let i = 0; i < this.loadout.length; i++) {
        const r = L.packetRect(i);
        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
          const tp = this.loadout[i];
          this.selectedType = this.selectedType === tp ? null : tp;
          this.dragType = this.selectedType; // supports drag-to-cell planting
          this.shovelMode = false; this.hintDirty = true; Sfx.play('click');
          return;
        }
      }
    }
    // 3) top bar (shovel)
    if (y < 78) {
      const sr = L.SHOVEL_RECT;
      if (x >= sr.x && x < sr.x + sr.w && y >= sr.y && y < sr.y + sr.h) {
        this.shovelMode = !this.shovelMode;
        if (this.shovelMode) { this.selectedType = null; this.dragType = null; }
        this.hintDirty = true; Sfx.play('click'); return;
      }
      return;
    }
    // 3) lawn cells
    const cell = this.cellAt(x, y);
    if (!cell) return;
    if (this.shovelMode) {
      if (L.shovelPlant(S, cell.r, cell.c)) { this.shovelMode = false; this.hintDirty = true; }
      else Sfx.play('error');
      return;
    }
    if (this.selectedType) {
      const tp = this.selectedType;
      const ok = L.tryPlant(S, tp, cell.r, cell.c);
      if (ok) {
        buzz(15);
        if (!(p.event && p.event.shiftKey)) this.selectedType = null;
        this.hintDirty = true;
      } else Sfx.play('error');
    }
  }
  onPointerUp(p) {
    if (!this.dragType || this.menuOpen || this.endShown) { this.dragType = null; return; }
    const tp = this.dragType;
    this.dragType = null;
    const cell = this.cellAt(p.worldX, p.worldY);
    if (!cell) return; // plain tap on packet: keep selection for tap-tap planting
    if (L.tryPlant(this.S, tp, cell.r, cell.c)) {
      buzz(15);
      if (!(p.event && p.event.shiftKey)) this.selectedType = null;
      this.hintDirty = true;
    } else Sfx.play('error');
  }
  toggleMenu() {
    if (this.endShown) return;
    this.menuOpen = !this.menuOpen;
    this.menuBox.setVisible(this.menuOpen);
    if (this.menuOpen) this.acc = 0;
    Sfx.play('click');
  }
  buildMenuOverlay() {
    const box = this.add.container(0, 0).setDepth(3000).setVisible(false);
    const dim = this.add.rectangle(0, 0, W, H, 0x060a04, 0.72).setOrigin(0, 0).setInteractive();
    box.add(dim);
    const g = this.add.graphics();
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(280, 132, 400, 368, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(280, 132, 400, 368, 16);
    box.add(g);
    const title = this.add.text(W / 2, 174, 'منوی بازی', { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5);
    box.add(title);
    const mk = (y, label, cb, w) => {
      const b = makeButton(this, W / 2, y, w || 240, label, () => { this._suppress = true; cb(); }, { fontSize: 21 });
      b.setDepth(3001); box.add(b); return b;
    };
    mk(238, 'ادامه بازی', () => this.toggleMenu());
    mk(294, 'شروع دوباره', () => { this.scene.restart({ loadout: this.loadout, level: this.level }); });
    this.soundBtn = mk(350, '', () => { setSound(!SETTINGS.sound); this.refreshSoundBtn(); });
    this.musicBtn = mk(406, '', () => { setMusic(!SETTINGS.music); this.refreshSoundBtn(); });
    mk(462, 'بازگشت به عنوان', () => { this.scene.start('Title'); });
    const help = this.add.text(W / 2, 532, 'راهنما: کلیک روی خورشید = جمع‌آوری • ۱ تا ۸ بذر • S بیل • Shift نگه‌دار = کاشت پیاپی', { fontFamily: FONT, fontSize: '15px', color: '#e8f2d0' }).setOrigin(0.5);
    box.add(help);
    this.menuBox = box;
    this.refreshSoundBtn();
  }
  refreshSoundBtn() {
    if (this.soundBtn) this.soundBtn.setText(SETTINGS.sound ? 'صدا: روشن (M)' : 'صدا: خاموش (M)');
    if (this.musicBtn) this.musicBtn.setText(SETTINGS.music ? 'موسیقی: روشن' : 'موسیقی: خاموش');
  }
  buildEndOverlay() {
    const box = this.add.container(0, 0).setDepth(3200).setVisible(false);
    const dim = this.add.rectangle(0, 0, W, H, 0x060a04, 0.72).setOrigin(0, 0).setInteractive();
    box.add(dim);
    const g = this.add.graphics();
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(160, 170, 640, 280, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(160, 170, 640, 280, 16);
    box.add(g);
    this.endTitle = this.add.text(W / 2, 228, '', { fontFamily: FONT, fontSize: '36px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5);
    box.add(this.endTitle);
    this.endStats = this.add.text(W / 2, 286, '', { fontFamily: FONT, fontSize: '20px', color: '#4a3420', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    box.add(this.endStats);
    this.nextBtn = makeButton(this, 268, 392, 200, 'مرحله بعد', () => this.scene.start('Chooser', { level: Math.min(5, this.level + 1) }), { fontSize: 21, bg: '#b83a1e' });
    this.nextBtn.setDepth(3201); box.add(this.nextBtn);
    const b1 = makeButton(this, W / 2, 392, 200, 'تلاش دوباره', () => this.scene.restart({ loadout: this.loadout, level: this.level }), { fontSize: 21, bg: '#b83a1e' });
    b1.setDepth(3201); box.add(b1);
    const b2 = makeButton(this, 692, 392, 190, 'عنوان', () => this.scene.start('Title'), { fontSize: 21 });
    b2.setDepth(3201); box.add(b2);
    this.endBox = box;
  }
  showEnd(win) {
    this.endShown = true;
    if (win) { markLevelComplete(this.level); buzz([70, 50, 70, 50, 150]); }
    else buzz([90, 40, 90]);
    this.endTitle.setText(win ? 'مرحله ' + faNum(this.level) + ' کامل شد!' : 'زامبی‌ها مغزت را خوردند!');
    this.endTitle.setColor(win ? '#3f7a12' : '#a02020');
    const mins = Math.floor(this.S.levelTime / 60), secs = Math.floor(this.S.levelTime % 60);
    this.endStats.setText((win ? '★ خانه نجات پیدا کرد! ★' : 'نکته: آفتابگردون بیشتر = اقتصاد قوی‌تر') +
      '\nزامبی‌های کشته‌شده: ' + this.S.kills +
      '\nخورشیدهای جمع‌شده: ' + this.S.sunsCollected +
      '\nزمان: ' + mins + ':' + String(secs).padStart(2, '0') +
      '\nچمن‌زن‌های باقی‌مانده: ' + this.S.mowers.filter(m => m.state === 'idle').length);
    if (this.nextBtn) this.nextBtn.setVisible(win && this.level < 5);
    this.endBox.setVisible(true);
  }

  /* ---------- events from logic ---------- */
  drainEvents() {
    const S = this.S;
    for (const e of S.events) {
      if (e.k === 'sfx') { Sfx.play(e.name); if (e.name === 'sun') this.tutSun = true; }
      else if (e.k === 'burst') this.spawnBurst(e.x, e.y, e.n || 6, e.colors, e.spd || 140);
      else if (e.k === 'float') this.spawnFloat(e.x, e.y, e.text, e.color, e.size);
      else if (e.k === 'explosion') this.spawnExplosion(e.x, e.y, e.type);
      else if (e.k === 'headpop') {
        this.particles.push({ x: e.x, y: e.y, vx: -30 + Math.random() * 40, vy: -170, life: 0, maxLife: 0.85, size: e.garg ? 15 : 10, color: '#a9bd97', grav: 520 });
        const _nz = performance.now();
        if (!this._lastBuzz || _nz - this._lastBuzz > 180) { this._lastBuzz = _nz; buzz(25); }
      }
    }
    S.events.length = 0;
  }
  spawnBurst(x, y, n, colors, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.35,
        life: 0, maxLife: 0.35 + Math.random() * 0.35, size: 2.5 + Math.random() * 3.5,
        color: colors[(Math.random() * colors.length) | 0], grav: 260,
      });
    }
  }
  spawnFloat(x, y, text, color, size) {
    const t = this.add.text(x, y, text, { fontFamily: FONT, fontSize: (size || 22) + 'px', fontStyle: 'bold', color: color || '#fff', stroke: '#20300e', strokeThickness: 5 })
      .setOrigin(0.5).setDepth(750);
    this.floats.push({ t, age: 0, life: 1.5 });
    if (this.floats.length > 14) { const f = this.floats.shift(); f.t.destroy(); }
  }
  spawnExplosion(x, y, type) {
    let spr = this.explosions.find(e => !e.spr.visible);
    if (!spr) {
      spr = { spr: this.add.image(x, y, type === 'cherry' ? 'expl_cherry' : 'expl_potato').setOrigin(0.5).setDepth(800), t: 0, life: 0.65, type };
      this.explosions.push(spr);
    }
    spr.type = type; spr.t = 0; spr.life = type === 'cherry' ? 0.65 : 0.55;
    spr.spr.setTexture(type === 'cherry' ? 'expl_cherry' : 'expl_potato').setPosition(x, y).setVisible(true).setAlpha(1).setRotation(0);
    this.rings.push({ x, y, t: 0, life: 0.45, maxR: type === 'cherry' ? 155 : 100 });
    buzz(60);
  }

  /* ---------- per-frame sync ---------- */
  plantTexKey(p) {
    const base = 'pimg_' + p.type;
    const ex = k => this.textures.exists(k);
    if (p.type === 'wallnut' && p.maxHp > 0) {
      const f = p.hp / p.maxHp;
      if (f < 0.35 && ex('pimg_wallnut_crack2')) return 'pimg_wallnut_crack2';
      if (f < 0.65 && ex('pimg_wallnut_crack1')) return 'pimg_wallnut_crack1';
    }
    if (p.type === 'torchwood') {
      const fk = 'pimg_torchwood_' + (Math.floor(this.S.levelTime * 7 + p.phase) % 2 === 0 ? 'a' : 'b');
      if (ex(fk)) return fk;
    }
    if (p.type === 'chomper' && p.biteT > 0.4 && ex('pimg_chomper_bite')) return 'pimg_chomper_bite';
    return base;
  }
  syncPlants() {
    const S = this.S;
    const seen = new Set();
    for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
      const p = S.grid[r][c];
      if (!p) continue;
      seen.add(p);
      let e = this.plantSprites.get(p);
      if (!e) {
        const pd0 = plantDisp(this, p.type);
        const spr = this.add.image(p.x, p.baseY + 2, 'pimg_' + p.type).setOrigin(0.5, 0.98).setDisplaySize(pd0.w, pd0.h);
        const sh = this.add.image(p.x, p.baseY + 3, 'shadow_blob').setOrigin(0.5, 0.5).setDisplaySize(52, 16).setAlpha(0.8);
        e = { spr, sh, type: p.type };
        this.plantSprites.set(p, e);
      }
      if (e.type !== p.type) {
        e.type = p.type;
        const pd1 = plantDisp(this, p.type);
        e.spr.setTexture('pimg_' + p.type).setDisplaySize(pd1.w, pd1.h);
      }
      const key = this.plantTexKey(p);
      if (e.spr.texture.key !== key) e.spr.setTexture(key);
      const jumping = p.type === 'squash' && p.jumping;
      const gx = jumping ? p.x + p.jumpDX : p.x;
      const gy = jumping ? p.baseY - p.jumpH + 2 : p.baseY + 2;
      const jx = p.hitT > 0 ? Math.sin(S.levelTime * 55 + p.phase) * 1.6 : 0;
      e.spr.setPosition(gx + jx, gy);
      e.spr.setRotation(Math.sin(S.levelTime * 1.7 + p.phase) * 0.04);
      if (p.recoil > 0) e.spr.x -= p.recoil * 4;
      e.spr.setDepth(r * 10 + (jumping ? 6 : 0));
      e.sh.setPosition(gx, p.baseY + 3);
      e.sh.setDepth(r * 10 - 1);
      let k = 1;
      if (p.popT < 0.22) { const t = Math.min(1, p.popT / 0.22); k = 0.55 + 0.45 * (1 - Math.pow(1 - t, 3)); }
      if (p.type === 'cherrybomb' && p.fuse < 1) k *= 1 + 0.10 * Math.sin(S.levelTime * 28);
      if (p.type === 'sunflower' && p.glow > 0.4) k *= 1 + 0.05 * Math.sin(S.levelTime * 10);
      if (p.type === 'chomper' && p.chewT > 0) k *= 1 + 0.07 * Math.sin(S.levelTime * 9);
      if (p.type === 'torchwood') k *= 1 + 0.02 * Math.sin(S.levelTime * 13 + p.phase);
      const pd = plantDispKey(this, key, p.type);
      const ky = (p.type === 'potatomine' && !p.armed) ? 0.78 : 1;
      e.spr.setDisplaySize(pd.w * k, pd.h * k * ky);
      if (p.hitT > 0.06) e.spr.setTint(0xff9a8a); else e.spr.clearTint();
      e.spr.setFlipX(p.type === 'squash' && p.lookDir < 0 && !jumping);
    }
    for (const [p, e] of this.plantSprites) {
      if (!seen.has(p) || p.dead) { e.spr.destroy(); e.sh.destroy(); this.plantSprites.delete(p); }
    }
  }
  zombieTex(z) {
    const base = 'zimg_' + z.type;
    const ex = k => this.textures.exists(k);
    if (z.type === 'newspaper' && z.enraged && ex('zimg_newspaper_rage')) return 'zimg_newspaper_rage';
    if (z.state === 'dying' || z.state === 'thrown') return base;
    if ((z.type === 'cone' || z.type === 'bucket' || z.type === 'football') && z.accMax > 0 && z.hp <= z.maxHp - z.accMax) {
      const nk = base + '_noacc';
      if (ex(nk)) return nk;
    }
    if (z.type === 'pole' && z.state === 'vault' && ex('zimg_pole_vault')) return 'zimg_pole_vault';
    if (z.type === 'gargantuar' && (z.state === 'windup' || z.state === 'smash')) {
      const gk = 'zimg_gargantuar_' + z.state;
      if (ex(gk)) return gk;
    }
    if (z.eating) {
      const ek = base + '_eat';
      if (ex(ek)) return ek;
    } else if (z.state === 'walk') {
      const bk = base + '_b';
      if (ex(bk) && Math.sin(z.animT) < 0) return bk;
    }
    return base;
  }
  syncZombies() {
    const S = this.S;
    const seen = new Set();
    for (const z of S.zombies) {
      seen.add(z.id);
      let e = this.zombieSprites.get(z.id);
      if (!e) {
        const zd0 = zomDisp(this, z.type);
        const spr = this.add.image(z.x, L.feetYOf(z.row) + 3, 'zimg_' + z.type).setOrigin(0.5, 0.98).setDisplaySize(zd0.w, zd0.h);
        const shW = z.type === 'gargantuar' ? 96 : z.type === 'imp' ? 32 : 52;
        const sh = this.add.image(z.x, L.feetYOf(z.row) + 3, 'shadow_blob').setOrigin(0.5, 0.5).setDisplaySize(shW, shW / 3).setAlpha(0.85);
        e = { spr, sh, type: z.type };
        this.zombieSprites.set(z.id, e);
      }
      const key = this.zombieTex(z);
      if (e.spr.texture.key !== key) {
        e.spr.setTexture(key);
        const kd = zomDispKey(this, key, z.type);
        e.spr.setDisplaySize(kd.w, kd.h);
      }
      const feet = L.feetYOf(z.row);
      let x = z.x, y = feet + 3, rot = 0, alpha = 1;
      if (z.state === 'dying') {
        const t = Math.min(1, z.deathT);
        const ez = t * t * (3 - 2 * t);
        rot = ez * Math.PI / 2;
        if (z.corpseTimer < 0.3 && t >= 1) alpha = Math.max(0, z.corpseTimer / 0.3);
      } else if (z.state === 'thrown') {
        x = z.throwX; y = z.throwY;
        rot = (L.clamp(z.throwT, 0, 1) - 0.4) * 3.2;
      } else {
        if (z.state === 'vault') { const vt = L.clamp(z.vaultT, 0, 1); y -= Math.sin(vt * Math.PI) * 56; rot = -0.3 * Math.sin(vt * Math.PI); }
        else if (z.state === 'windup') rot = -0.05;
        else if (z.state === 'smash') rot = 0.13;
        else if (z.eating) rot = Math.sin(z.eatT * 2.2) * 0.07;
        else { rot = Math.sin(z.animT) * 0.035; y -= Math.abs(Math.sin(z.animT)) * 3; }
      }
      e.spr.setPosition(x, y).setRotation(rot).setAlpha(alpha);
      e.spr.setDepth(z.row * 10 + 2);
      e.sh.setPosition(z.state === 'thrown' ? z.throwX : z.x, feet + 3);
      e.sh.setDepth(z.row * 10 + 1);
      e.sh.setAlpha(0.85 * alpha);
      if (z.hitFlash > 0.05) e.spr.setTint(0xff8a7a);
      else if (z.slowed > 0 && z.state !== 'dying') e.spr.setTint(0x86c5ff);
      else e.spr.clearTint();
    }
    for (const [id, e] of this.zombieSprites) {
      if (!seen.has(id)) { e.spr.destroy(); e.sh.destroy(); this.zombieSprites.delete(id); }
    }
  }
  syncSmall(dt) {
    const S = this.S;
    dt = dt || 0.016;
    // ambient drifting pollen over the lawn
    if (this.particles.length < 240 && Math.random() < dt * 1.4) {
      this.particles.push({ x: GX + Math.random() * (L.GRID_R - GX), y: GY + Math.random() * (L.GRID_B - GY), vx: 6 + Math.random() * 14, vy: -4 - Math.random() * 8, life: 0, maxLife: 2.5 + Math.random() * 1.5, size: 1.4 + Math.random() * 1.4, color: '#fff6c9', grav: 0 });
    }
    // lawnmower engine chug while any mower runs
    if (S.mowers.some(m => m.state === 'running')) {
      this.chugT = (this.chugT || 0) + dt;
      if (this.chugT > 0.32) { this.chugT = 0; Sfx.play('mowerChug'); }
    }
    // peas
    this.peaImgs.forEach((im, i) => {
      const pea = S.peas[i];
      if (!pea) { im.setVisible(false); return; }
      const key = pea.fire ? 'pea_fire' : pea.type === 'snow' ? 'pea_snow' : 'pea';
      if (im.texture.key !== key) im.setTexture(key);
      const ds = pea.fire ? 22 : 20;
      im.setDisplaySize(ds, ds);
      im.setPosition(pea.x, pea.baseY + Math.sin(S.levelTime * 10 + pea.x * 0.05) * 1.2);
      im.setDepth(pea.row * 10 + 4).setVisible(true);
    });
    // lobbed
    this.lobImgs.forEach((im, i) => {
      const Lb = S.lobbed[i];
      if (!Lb) { im.setVisible(false); return; }
      im.setPosition(Lb.x, Lb.y).setRotation(Lb.rot).setDepth(Lb.row * 10 + 5).setVisible(true);
    });
    // sun magnet: while the pointer is held down, nearby idle suns drift toward it
    const ap = this.input.activePointer;
    if (ap && ap.isDown && !this.menuOpen && !this.endShown) {
      for (const s of S.suns) {
        if (s.state !== 'idle') continue;
        const dx = this.mouse.x - s.x, dy = this.mouse.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 120) { s.x += dx * 0.16; s.y += dy * 0.16; }
      }
    }
    // suns
    this.sunImgs.forEach((im, i) => {
      const s = S.suns[i];
      if (!s) { im.setVisible(false); return; }
      let alpha = 1, k = 1 + Math.sin(S.levelTime * 3 + s.phase) * 0.06;
      if (s.state === 'idle' && s.ttl < 2.5) alpha = Math.sin(S.levelTime * 18) > 0 ? 0.35 : 0.95;
      if (s.state === 'collect') k *= Math.max(0.3, 1 - L.clamp(s.collectT, 0, 1) * 0.65);
      im.setPosition(s.x, s.y).setDisplaySize(55 * k, 55 * k).setAlpha(alpha).setVisible(true).setDepth(600);
    });
    // mowers
    S.mowers.forEach((m, r) => {
      const im = this.mowerImgs[r];
      if (m.state === 'gone') { im.setVisible(false); return; }
      im.setVisible(true).setPosition(m.x + 40, L.feetYOf(r) + 8); // peek out from behind seed column
      if (m.state === 'running' && Math.random() < 0.4) {
        this.particles.push({ x: m.x - 14, y: L.feetYOf(r) + 4, vx: -50 - Math.random() * 40, vy: -40 - Math.random() * 40, life: 0, maxLife: 0.4, size: 2.5 + Math.random() * 2, color: '#cbb98a', grav: 160 });
      }
    });
    // dropped poles (append-only in logic)
    while (this.polesShown < S.droppedPoles.length) {
      const dp = S.droppedPoles[this.polesShown];
      const im = this.add.image(dp.x, L.feetYOf(dp.row) + 4, 'pole_drop').setOrigin(0.5).setDisplaySize(130, 15);
      im.setDepth(dp.row * 10 + 1);
      this.poleImgs.push(im);
      this.polesShown++;
    }
    // torchwood flames (renderer-side ambience)
    for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
      const p = S.grid[r][c];
      if (p && p.type === 'torchwood' && Math.random() < 0.25) {
        this.particles.push({ x: p.x + (Math.random() * 16 - 8), y: p.baseY - 52, vx: (Math.random() * 24 - 12), vy: -60 - Math.random() * 30, life: 0, maxLife: 0.4, size: 2.5 + Math.random() * 2.5, color: Math.random() < 0.5 ? '#ff9a3d' : '#ffd94d', grav: -60 });
      }
    }
  }
  syncFx(dt) {
    // particles
    const g = this.pfx;
    g.clear();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) { this.particles.splice(i, 1); continue; }
      p.vy += (p.grav || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - p.life / p.maxLife;
      g.fillStyle(hexNum(p.color), a);
      g.fillCircle(p.x, p.y, p.size);
    }
    // floats
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.age += dt;
      if (f.age >= f.life) { f.t.destroy(); this.floats.splice(i, 1); continue; }
      f.t.y -= 24 * dt;
      f.t.setAlpha(f.age > f.life - 0.4 ? (f.life - f.age) / 0.4 : 1);
    }
    // explosions
    for (const e of this.explosions) {
      if (!e.spr.visible) continue;
      e.t += dt;
      const pr = e.t / e.life;
      if (pr >= 1) { e.spr.setVisible(false); continue; }
      const base = e.type === 'cherry' ? 240 : 165;
      const k = 0.55 + pr * 1.0;
      e.spr.setDisplaySize(base * k, base * k).setAlpha(1 - pr * 0.35);
    }
    // shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rr = this.rings[i];
      rr.t += dt;
      if (rr.t >= rr.life) { this.rings.splice(i, 1); continue; }
      const pr = rr.t / rr.life;
      const rad = rr.maxR * (1 - Math.pow(1 - pr, 2));
      g.lineStyle(Math.max(1, 6 * (1 - pr)), 0xffe9a8, (1 - pr) * 0.9);
      g.strokeCircle(rr.x, rr.y, rad);
    }
    // drifting clouds above the lawn (below the top bar)
    if (this.cloudGfx && this.clouds) {
      const cg = this.cloudGfx;
      cg.clear();
      for (const c of this.clouds) {
        c.x += c.v * dt;
        if (c.x > W + 110) c.x = -110;
        cg.fillStyle(0xffffff, 0.5);
        cg.fillEllipse(c.x, c.y, 84 * c.s, 24 * c.s);
        cg.fillEllipse(c.x - 26 * c.s, c.y + 6, 52 * c.s, 17 * c.s);
        cg.fillEllipse(c.x + 30 * c.s, c.y + 6, 58 * c.s, 19 * c.s);
      }
    }
    // camera shake from logic
    const cam = this.cameras.main;
    if (this.S.shakeT > 0) {
      const m = this.S.shakeT * 14;
      cam.setScroll((Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m * 0.7);
    } else cam.setScroll(0, 0);
  }
  syncUI() {
    const S = this.S;
    if (this.lastSun !== S.sunCount) {
      this.lastSun = S.sunCount;
      this.sunText.setText(String(S.sunCount));
    }
    this.sunText.setScale(1 + S.sunPulse * 0.18);
    // packets + cooldowns + progress
    const g = this.dynGfx;
    g.clear();
    const shr = L.SHOVEL_RECT;
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(shr.x, shr.y, shr.w, shr.h, 8);
    g.lineStyle(this.shovelMode ? 3.5 : 2.5, this.shovelMode ? 0xffcf2e : 0x7a5c2e);
    g.strokeRoundedRect(shr.x, shr.y, shr.w, shr.h, 8);
    this.loadout.forEach((tp, i) => {
      const r = L.packetRect(i);
      const def = L.DEFS[tp];
      const cd = S.cooldowns[tp] || 0;
      const afford = S.sunCount >= def.cost;
      const isSel = this.selectedType === tp;
      const hover = this.mouse.x >= r.x && this.mouse.x < r.x + r.w && this.mouse.y >= r.y && this.mouse.y < r.y + r.h;
      g.fillStyle(0x1e1206, 0.5); g.fillRoundedRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 8);
      g.fillStyle(0xf7ecca);
      g.fillRoundedRect(r.x, r.y, r.w, r.h, 7);
      g.fillStyle(0xe9d9ae, 0.55);
      g.fillRect(r.x + 3, r.y + r.h - 12, r.w - 6, 9);
      g.lineStyle(isSel ? 3.5 : 2.2, isSel ? 0xffcf2e : hover && cd <= 0 ? 0xa8843c : 0x7a6248);
      g.strokeRoundedRect(r.x, r.y, r.w, r.h, 7);
      if (!afford) { g.fillStyle(0x2a2018, 0.35); g.fillRoundedRect(r.x, r.y, r.w, r.h, 7); }
      if (cd > 0) {
        const frac = L.clamp(cd / def.cooldown, 0, 1);
        g.fillStyle(0x232328, 0.66);
        g.fillRoundedRect(r.x + 1, r.y + 1, r.w - 2, (r.h - 2) * frac, 6);
      }
      this.packetImgs[i].setAlpha(afford ? 1 : 0.55);
      this.packetImgs[i].setY(r.y + 44 + (isSel ? -4 : 0));
      const bs = this.packetBaseScales[i] || 1;
      this.packetImgs[i].setScale(isSel ? bs * 1.12 : bs);
      this.packetCostTexts[i].setColor(afford ? '#332211' : '#b02020');
    });
    // progress
    const pg = L.PROG;
    const frac = S.totalPlanned ? L.clamp(S.kills / S.totalPlanned, 0, 1) : 0;
    if (frac > 0) {
      g.fillStyle(0x7ec850);
      g.fillRoundedRect(pg.x, pg.y, Math.max(6, pg.w * frac), pg.h, 6);
    }
    for (const f of S.flagFractions) {
      const fx = pg.x + pg.w * f;
      const passed = frac >= f;
      g.fillStyle(passed ? 0x7ec850 : 0xffffff, 0.95);
      g.fillTriangle(fx - 8, pg.y - 6, fx + 8, pg.y - 6, fx, pg.y + pg.h + 7);
      g.lineStyle(1.5, 0x2a1a08, 0.5);
      g.lineBetween(fx, pg.y - 6, fx, pg.y + pg.h + 7);
    }
    if (this.progHead) this.progHead.setPosition(pg.x + pg.w * frac, pg.y + pg.h / 2);
    // hover cell + ghost
    this.hoverGfx.clear();
    const cell = this.cellAt(this.mouse.x, this.mouse.y);
    const playing = S.gameState === 'playing' && !this.menuOpen && !this.endShown;
    if (cell && (this.selectedType || this.shovelMode) && playing) {
      const x = GX + cell.c * CW, y = GY + cell.r * CH;
      const occupied = !!S.grid[cell.r][cell.c];
      this.hoverGfx.fillStyle(this.shovelMode && occupied ? 0xff503c : 0xffffff, this.shovelMode && occupied ? 0.30 : 0.20);
      this.hoverGfx.fillRect(x, y, CW, CH);
      this.hoverGfx.lineStyle(2.5, 0xffffff, 0.65);
      this.hoverGfx.strokeRect(x + 2, y + 2, CW - 4, CH - 4);
      if (this.selectedType && !occupied) {
        const gd = plantDisp(this, this.selectedType);
        this.ghost.setTexture('pimg_' + this.selectedType).setDisplaySize(gd.w, gd.h).setPosition(L.cellCX(cell.c), L.feetYOf(cell.r) + 6).setVisible(true);
      } else this.ghost.setVisible(false);
    } else if (this.dragType && playing) {
      const gd2 = plantDisp(this, this.dragType);
      this.ghost.setTexture('pimg_' + this.dragType).setDisplaySize(gd2.w, gd2.h).setPosition(this.mouse.x, this.mouse.y + 10).setVisible(true);
    } else this.ghost.setVisible(false);
    // banner
    if (S.banner) {
      this.bannerText.setVisible(true).setText(S.banner.text);
      const t = S.banner.t, life = S.banner.life;
      const a = t < 0.3 ? t / 0.3 : t > life - 0.8 ? Math.max(0, (life - t) / 0.8) : 1;
      this.bannerText.setAlpha(a).setScale(0.9 + 0.1 * Math.min(1, t * 3));
    } else this.bannerText.setVisible(false);
    // tutorial arrow pointing at the first sun (level 1, before first pickup)
    if (this.level === 1 && !this.tutSun && S.suns.length) {
      const s0 = S.suns[0];
      const bounce = Math.sin(S.levelTime * 6) * 5;
      const ax = s0.x, ay = s0.y - 56 + bounce;
      g.fillStyle(0xffd94d, 0.95);
      g.fillRect(ax - 4, ay - 26, 8, 18);
      g.fillTriangle(ax - 13, ay - 10, ax + 13, ay - 10, ax, ay + 8);
      g.lineStyle(2, 0x7a4a00, 0.8);
      g.strokeTriangle(ax - 13, ay - 10, ax + 13, ay - 10, ax, ay + 8);
    }
    // hint
    let hint;
    if (this.shovelMode) hint = 'بیل: روی یک گیاه بزن تا برداشته شود (S = لغو)';
    else if (this.selectedType) hint = L.DEFS[this.selectedType].fa + ' انتخاب شده — روی خانهٔ خالی بزن';
    else if (this.level === 1 && !this.tutSun) hint = 'خورشیدها را لمس کن تا جمع شوند!';
    else if (this.level === 1 && !S.grid.some(row => row.some(p => p))) hint = 'حالا یک آفتابگردون از ستون چپ بکار!';
    else if (this.level === 1 && !S.grid.some(row => row.some(p => p && (p.type === 'peashooter' || p.type === 'snowpea' || p.type === 'repeater')))) hint = 'نخودپرتاب‌کن هم بکار تا از خانه دفاع کند';
    else if (S.levelTime < 22) hint = 'خورشیدها را جمع کن و آفتابگردون بکار!';
    else hint = 'بذر چپ = انتخاب • درگ روی چمن = کاشت • MENU بالای صفحه';
    if (hint !== this.lastHint) { this.lastHint = hint; this.hintText.setText(hint); }
  }

  update(time, delta) {
    const dtMs = Math.min(delta, 100);
    const STEP = 1000 / 60;
    if (!this.menuOpen && !this.endShown) {
      this.acc += dtMs;
      let n = 0;
      while (this.acc >= STEP && n < 4) {
        L.update(this.S, STEP / 1000);
        this.acc -= STEP; n++;
      }
      if (n === 4) this.acc = 0;
    }
    this.drainEvents();
    const dt = Math.min(dtMs / 1000, 0.05);
    this.syncPlants();
    this.syncZombies();
    this.syncSmall(dt);
    this.syncFx(dt);
    this.syncUI();
    if (this.S.gameState !== 'playing' && !this.endShown && this.S.stateT > 1.0) {
      this.showEnd(this.S.gameState === 'win');
    }
  }
}

window.__PVZ_Scenes = { BootScene, TitleScene, AlmanacScene, ChooserScene, LevelMapScene, GameScene };

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: W, height: H,
  backgroundColor: '#87b8d9',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, AlmanacScene, ChooserScene, LevelMapScene, GameScene],
  render: { antialias: true },
};
window.__game = new Phaser.Game(config);
})();
