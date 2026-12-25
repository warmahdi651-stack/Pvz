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
      case 'sun': this.tone(880, 1320, 0.14, 'sine', 0.12); this.tone(1320, 1760, 0.18, 'sine', 0.08, 0.05); break;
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
      case 'arm': this.tone(420, 840, 0.10, 'sine', 0.12); break;
      case 'squashJump': this.tone(300, 720, 0.15, 'sine', 0.12); break;
      case 'impThrow': this.noise(0.25, 0.14, 700, 'bandpass', 0, 200); this.tone(700, 200, 0.3, 'sine', 0.08); break;
      case 'ignite': this.noise(0.15, 0.12, 3000, 'highpass'); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.16, i * 0.12)); break;
      case 'lose': [392, 330, 262, 165].forEach((f, i) => this.tone(f, f * 0.94, 0.3, 'sawtooth', 0.10, i * 0.18)); break;
    }
  }
};
window.addEventListener('pointerdown', () => Sfx.init(), { passive: true });

/* ================= Boot scene: load real sprite images ================= */
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    for (const tp of L.PLANT_ORDER) this.load.image('pimg_' + tp, 'img_keyed/' + tp + '.png');
    for (const tp of ZOMBIE_TYPES) this.load.image('zimg_' + tp, 'img_keyed/z_' + tp + '.png');
    this.load.image('lawn_photo', 'img_keyed/lawn_bg.jpg');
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

    const t1 = shadowedText(this, W / 2, 92, 'PLANTS', 72, '#8fe35a', 10);
    const t2 = shadowedText(this, W / 2, 148, '- vs -', 34, '#ffd94d', 10);
    const t3 = shadowedText(this, W / 2, 212, 'ZOMBIES', 72, '#c9a0ff', 10);
    [t1, t3].forEach((t, i) => this.tweens.add({ targets: t, scale: { from: 1, to: 1.03 }, duration: 1400 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    shadowedText(this, W / 2, 268, 'بازسازی کامل با موتور Phaser ۳ — گرافیک نقاشی‌شده', 20, '#f3e5b8', 10);

    const pea = this.add.image(228, 472, 'pimg_peashooter').setOrigin(0.5, 0.98).setDepth(5);
    fitH(this, pea, 168);
    this.tweens.add({ targets: pea, y: 462, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const zom = this.add.image(742, 488, 'zimg_basic').setOrigin(0.5, 0.98).setDepth(5);
    fitH(this, zom, 208);
    this.tweens.add({ targets: zom, x: 722, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const garg = this.add.image(842, 494, 'zimg_gargantuar').setOrigin(0.5, 0.98).setDepth(4);
    fitH(this, garg, 218);
    this.tweens.add({ targets: garg, y: 488, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    makeButton(this, W / 2, 338, 330, '▶  ماجراجویی', () => this.scene.start('Chooser'), { fontSize: 26, bg: '#b83a1e' });
    makeButton(this, W / 2, 408, 330, 'آلبوم گیاهان و زامبی‌ها', () => this.scene.start('Almanac'), { fontSize: 22 });
    makeButton(this, W / 2, 472, 330, 'راهنما', () => { this.helpBox.setVisible(!this.helpBox.visible); }, { fontSize: 22 });
    shadowedText(this, W / 2, 578, 'کلیک = کاشت و جمع‌کردن خورشید  •  کلیدهای ۱ تا ۸ = انتخاب بذر  •  S = بیل  •  Space = منو', 16, '#e8f2d0', 10);

    // help panel
    const box = this.add.container(0, 0).setDepth(100).setVisible(false);
    const g = this.add.graphics();
    g.fillStyle(0x1c1408, 0.88); g.fillRect(0, 0, W, H);
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(180, 120, 600, 350, 18);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(180, 120, 600, 350, 18);
    box.add(g);
    const lines = [
      ['راهنمای بازی', 26, '#7a3b00'],
      ['روی خورشیدهای افتاده کلیک کن تا جمع شوند؛ آفتابگردون هم خورشید تولید می‌کند.', 18, '#332211'],
      ['یک بذر را از نوار بالا انتخاب کن، بعد روی خانهٔ چمن کلیک کن تا کاشته شود.', 18, '#332211'],
      ['کلیدهای ۱ تا ۸ انتخاب بذر • S بیل • راست‌کلیک یا Esc لغو • Space منو', 18, '#332211'],
      ['موج‌های بزرگ زامبی را در نوار پیشرفت پایین صفحه ببین.', 18, '#332211'],
      ['اگر زامبی از سمت چپ چمن رد شود، چمن‌زن به کار می‌افتد؛', 18, '#332211'],
      ['اگر زامبی دیگری رد شود، بازی تمام است. از خانه‌ات محافظت کن!', 18, '#332211'],
    ];
    lines.forEach((ln, i) => {
      const t = this.add.text(W / 2, 158 + i * 44, ln[0], { fontFamily: FONT, fontSize: ln[1] + 'px', fontStyle: 'bold', color: ln[2] }).setOrigin(0.5);
      box.add(t);
    });
    const back = makeButton(this, W / 2, 436, 200, 'بستن', () => box.setVisible(false), { fontSize: 20 });
    back.setDepth(101); box.add(back);
    this.helpBox = box;
  }
}

/* ================= Almanac scene ================= */
class AlmanacScene extends Phaser.Scene {
  constructor() { super('Almanac'); }
  create() {
    ensureBaked(this);
    this.add.image(W / 2, H / 2, 'lawn_photo').setDisplaySize(W, H).setAlpha(0.5).setDepth(0);
    this.add.rectangle(0, 0, W, H, 0x0a1406, 0.35).setOrigin(0, 0).setDepth(1);
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0xf3e5b8, 0.97); g.fillRoundedRect(24, 18, W - 48, H - 36, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(24, 18, W - 48, H - 36, 16);
    shadowedText(this, W / 2, 52, 'آلبوم گیاهان', 30, '#7a3b00', 3);
    makeButton(this, 84, 52, 110, 'بازگشت', () => this.scene.start('Title'), { fontSize: 18 });

    L.PLANT_ORDER.forEach((tp, i) => {
      const def = L.DEFS[tp];
      const col = i % 4, row = (i / 4) | 0;
      const x = 44 + col * 228, y = 78 + row * 122;
      const card = this.add.graphics().setDepth(3);
      card.fillStyle(0xfff6d8); card.fillRoundedRect(x, y, 214, 112, 10);
      card.lineStyle(2.5, 0xa8843c); card.strokeRoundedRect(x, y, 214, 112, 10);
      const icon = this.add.image(x + 52, y + 98, 'pimg_' + tp).setOrigin(0.5, 0.98).setDepth(4);
      fitBox(this, icon, 86, 88);
      const name = this.add.text(x + 96, y + 14, def.fa, { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#4a2c08' }).setDepth(4);
      const en = this.add.text(x + 96, y + 38, def.label, { fontFamily: FONT, fontSize: '12px', color: '#8a7a5a' }).setDepth(4);
      const desc = this.add.text(x + 96, y + 56, def.desc, { fontFamily: FONT, fontSize: '14px', color: '#5a4632', wordWrap: { width: 112 } }).setDepth(4);
      const sun = this.add.image(x + 104, y + 100, 'sun_small').setDisplaySize(15, 15).setDepth(4);
      this.add.text(x + 116, y + 100, String(def.cost), { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#b06a00' }).setOrigin(0, 0.5).setDepth(4);
    });

    shadowedText(this, W / 2, 462, 'زامبی‌ها', 26, '#7a3b00', 3);
    ZOMBIE_TYPES.forEach((tp, i) => {
      const x = 34 + i * 100, y = 482;
      const card = this.add.graphics().setDepth(3);
      card.fillStyle(0xe8e2d0); card.fillRoundedRect(x, y, 94, 92, 8);
      card.lineStyle(2, 0x8a8474); card.strokeRoundedRect(x, y, 94, 92, 8);
      const tex = this.textures.get('zimg_' + tp);
      const fr = tex.getSourceImage();
      const hh = 64, ww = fr.width * (hh / fr.height);
      this.add.image(x + 47, y + 58, 'zimg_' + tp).setOrigin(0.5, 1).setDisplaySize(Math.min(ww, 96), hh).setDepth(4);
      this.add.text(x + 47, y + 80, L.ZOMBIE_INFO[tp].fa, { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#3a3428' }).setOrigin(0.5).setDepth(4);
    });
  }
}

/* ================= Seed chooser scene ================= */
class ChooserScene extends Phaser.Scene {
  constructor() { super('Chooser'); }
  create() {
    ensureBaked(this);
    this.selected = L.DEFAULT_LOADOUT.slice();
    this.add.image(W / 2, H / 2, 'lawn_photo').setDisplaySize(W, H).setAlpha(0.55).setDepth(0);
    this.add.rectangle(0, 0, W, H, 0x0a1406, 0.35).setOrigin(0, 0).setDepth(1);
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0xf3e5b8, 0.97); g.fillRoundedRect(24, 18, W - 48, H - 36, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(24, 18, W - 48, H - 36, 16);
    shadowedText(this, W / 2, 56, 'بذرهایت را انتخاب کن (حداکثر ۸)', 28, '#7a3b00', 3);
    this.slotImgs = []; this.cardGs = []; this.cardImgs = [];
    for (let i = 0; i < 8; i++) {
      const x = 180 + i * 74, y = 82;
      const sg = this.add.graphics().setDepth(3);
      sg.fillStyle(0xfff6d8); sg.fillRoundedRect(x, y, 66, 76, 8);
      sg.lineStyle(2.5, 0xa8843c); sg.strokeRoundedRect(x, y, 66, 76, 8);
      const im = this.add.image(x + 33, y + 66, 'pimg_sunflower').setOrigin(0.5, 0.98).setDepth(4).setVisible(false);
      this.slotImgs.push(im);
    }
    L.PLANT_ORDER.forEach((tp, i) => {
      const col = i % 4, row = (i / 4) | 0;
      const x = 52 + col * 222, y = 182 + row * 118;
      const cg = this.add.graphics().setDepth(3);
      cg.fillStyle(0xfff6d8); cg.fillRoundedRect(x, y, 206, 106, 10);
      cg.lineStyle(3, 0xa8843c); cg.strokeRoundedRect(x, y, 206, 106, 10);
      const im = this.add.image(x + 48, y + 92, 'pimg_' + tp).setOrigin(0.5, 0.98).setDepth(4);
      fitBox(this, im, 82, 80);
      this.add.text(x + 88, y + 18, L.DEFS[tp].fa, { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#4a2c08' }).setDepth(4);
      this.add.text(x + 88, y + 44, 'هزینه: ' + L.DEFS[tp].cost, { fontFamily: FONT, fontSize: '15px', color: '#7a5c2e' }).setDepth(4);
      this.add.text(x + 88, y + 66, L.DEFS[tp].desc, { fontFamily: FONT, fontSize: '13px', color: '#80705a', wordWrap: { width: 112 } }).setDepth(4);
      const zone = this.add.zone(x + 103, y + 53, 206, 106).setInteractive({ useHandCursor: true }).setDepth(5);
      zone.on('pointerdown', () => {
        const ix = this.selected.indexOf(tp);
        if (ix >= 0) this.selected.splice(ix, 1);
        else if (this.selected.length < 8) this.selected.push(tp);
        else { Sfx.play('error'); return; }
        Sfx.play('click');
        this.refreshChooser();
      });
      this.cardGs.push({ g: cg, x, y, tp });
    });
    this.startBtn = makeButton(this, W / 2 + 130, 552, 240, 'شروع بازی ▶', () => {
      if (this.selected.length) this.scene.start('Game', { loadout: this.selected.slice() });
    }, { fontSize: 24, bg: '#b83a1e' });
    makeButton(this, W / 2 - 170, 552, 160, 'بازگشت', () => this.scene.start('Title'), { fontSize: 20 });
    this.refreshChooser();
  }
  refreshChooser() {
    this.slotImgs.forEach((im, i) => {
      const tp = this.selected[i];
      if (tp) { im.setTexture('pimg_' + tp); fitBox(this, im, 56, 54); im.setVisible(true); }
      else im.setVisible(false);
    });
    for (const c of this.cardGs) {
      const sel = this.selected.indexOf(c.tp) >= 0;
      c.g.clear();
      c.g.fillStyle(sel ? 0xd8f2b0 : 0xfff6d8); c.g.fillRoundedRect(c.x, c.y, 206, 106, 10);
      c.g.lineStyle(3.5, sel ? 0x4c9427 : 0xa8843c); c.g.strokeRoundedRect(c.x, c.y, 206, 106, 10);
      if (sel) {
        const ix = this.selected.indexOf(c.tp);
        c.g.fillStyle(0x4c9427); c.g.fillCircle(c.x + 190, c.y + 16, 11);
        c.g.lineStyle(2.5, 0xffffff); c.g.lineBetween(c.x + 185, c.y + 16, c.x + 189, c.y + 21);
        c.g.lineBetween(c.x + 189, c.y + 21, c.x + 196, c.y + 10);
      }
    }
    this.startBtn.setText(this.selected.length ? 'شروع بازی ▶' : 'حداقل یک بذر انتخاب کن');
    this.startBtn.setAlpha(this.selected.length ? 1 : 0.55);
  }
}

/* ================= Game scene ================= */
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }
  create(data) {
    ensureBaked(this);
    this.loadout = (data && data.loadout && data.loadout.length ? data.loadout : L.DEFAULT_LOADOUT).slice();
    this.S = L.createState(this.loadout);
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

    this.add.image(W / 2, H / 2, 'lawn_bg').setDisplaySize(W, H).setDepth(-100);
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
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(280, 150, 400, 320, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(280, 150, 400, 320, 16);
    box.add(g);
    const title = this.add.text(W / 2, 192, 'منوی بازی', { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5);
    box.add(title);
    const mk = (y, label, cb, w) => {
      const b = makeButton(this, W / 2, y, w || 240, label, () => { this._suppress = true; cb(); }, { fontSize: 21 });
      b.setDepth(3001); box.add(b); return b;
    };
    mk(252, 'ادامه بازی', () => this.toggleMenu());
    mk(316, 'شروع دوباره', () => { this.scene.restart({ loadout: this.loadout }); });
    this.soundBtn = mk(380, '', () => { Sfx.muted = !Sfx.muted; this.refreshSoundBtn(); });
    mk(444, 'بازگشت به عنوان', () => { this.scene.start('Title'); });
    const help = this.add.text(W / 2, 500, 'راهنما: کلیک روی خورشید = جمع‌آوری • ۱ تا ۸ بذر • S بیل • Shift نگه‌دار = کاشت پیاپی', { fontFamily: FONT, fontSize: '15px', color: '#e8f2d0' }).setOrigin(0.5);
    box.add(help);
    this.menuBox = box;
    this.refreshSoundBtn();
  }
  refreshSoundBtn() { if (this.soundBtn) this.soundBtn.setText(Sfx.muted ? 'صدا: خاموش (M)' : 'صدا: روشن (M)'); }
  buildEndOverlay() {
    const box = this.add.container(0, 0).setDepth(3200).setVisible(false);
    const dim = this.add.rectangle(0, 0, W, H, 0x060a04, 0.72).setOrigin(0, 0).setInteractive();
    box.add(dim);
    const g = this.add.graphics();
    g.fillStyle(0xf3e5b8); g.fillRoundedRect(230, 170, 500, 280, 16);
    g.lineStyle(4, 0x7a5c2e); g.strokeRoundedRect(230, 170, 500, 280, 16);
    box.add(g);
    this.endTitle = this.add.text(W / 2, 228, '', { fontFamily: FONT, fontSize: '36px', fontStyle: 'bold', color: '#7a3b00' }).setOrigin(0.5);
    box.add(this.endTitle);
    this.endStats = this.add.text(W / 2, 286, '', { fontFamily: FONT, fontSize: '20px', color: '#4a3420', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    box.add(this.endStats);
    const b1 = makeButton(this, W / 2 - 130, 392, 230, 'بازی دوباره', () => this.scene.restart({ loadout: this.loadout }), { fontSize: 21, bg: '#b83a1e' });
    b1.setDepth(3201); box.add(b1);
    const b2 = makeButton(this, W / 2 + 130, 392, 230, 'صفحه عنوان', () => this.scene.start('Title'), { fontSize: 21 });
    b2.setDepth(3201); box.add(b2);
    this.endBox = box;
  }
  showEnd(win) {
    this.endShown = true;
    this.endTitle.setText(win ? 'پیروزی!' : 'زامبی‌ها مغزت را خوردند!');
    this.endTitle.setColor(win ? '#3f7a12' : '#a02020');
    const mins = Math.floor(this.S.levelTime / 60), secs = Math.floor(this.S.levelTime % 60);
    this.endStats.setText((win ? 'چمن نجات پیدا کرد!' : 'نکته: آفتابگردون بیشتر = اقتصاد قوی‌تر') +
      '\nزامبی‌های کشته‌شده: ' + this.S.kills + ' از ' + this.S.totalPlanned +
      '\nزمان: ' + mins + ':' + String(secs).padStart(2, '0') +
      '\nچمن‌زن‌های باقی‌مانده: ' + this.S.mowers.filter(m => m.state === 'idle').length);
    this.endBox.setVisible(true);
  }

  /* ---------- events from logic ---------- */
  drainEvents() {
    const S = this.S;
    for (const e of S.events) {
      if (e.k === 'sfx') Sfx.play(e.name);
      else if (e.k === 'burst') this.spawnBurst(e.x, e.y, e.n || 6, e.colors, e.spd || 140);
      else if (e.k === 'float') this.spawnFloat(e.x, e.y, e.text, e.color, e.size);
      else if (e.k === 'explosion') this.spawnExplosion(e.x, e.y, e.type);
      else if (e.k === 'headpop') {
        this.particles.push({ x: e.x, y: e.y, vx: -30 + Math.random() * 40, vy: -170, life: 0, maxLife: 0.85, size: e.garg ? 15 : 10, color: '#a9bd97', grav: 520 });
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
  }

  /* ---------- per-frame sync ---------- */
  plantTexKey(p) {
    return 'pimg_' + p.type;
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
      const pd = plantDisp(this, p.type);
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
    return 'zimg_' + z.type;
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
      if (e.spr.texture.key !== key) e.spr.setTexture(key);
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
  syncSmall() {
    const S = this.S;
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
    g.lineStyle(2, 0xd8c898);
    for (const f of S.flagFractions) {
      const fx = pg.x + pg.w * f;
      g.lineBetween(fx, pg.y - 3, fx, pg.y + pg.h + 3);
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
    // hint
    let hint;
    if (this.shovelMode) hint = 'بیل: روی یک گیاه کلیک کن تا برداشته شود (S = لغو)';
    else if (this.selectedType) hint = L.DEFS[this.selectedType].fa + ' انتخاب شده — روی خانهٔ خالی کلیک کن';
    else if (S.levelTime < 22) hint = 'خورشیدها را جمع کن و آفتابگردون بکار! (کلید ۱)';
    else hint = 'بذر را با ۱ تا ۸ انتخاب کن • S بیل • Space منو • M بی‌صدا';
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
    this.syncSmall();
    this.syncFx(dt);
    this.syncUI();
    if (this.S.gameState !== 'playing' && !this.endShown && this.S.stateT > 1.0) {
      this.showEnd(this.S.gameState === 'win');
    }
  }
}

window.__PVZ_Scenes = { BootScene, TitleScene, AlmanacScene, ChooserScene, GameScene };

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: W, height: H,
  backgroundColor: '#87b8d9',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, AlmanacScene, ChooserScene, GameScene],
  render: { antialias: true },
};
window.__game = new Phaser.Game(config);
})();
