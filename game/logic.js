/* PvZ Remake — pure game logic (no rendering / engine dependencies).
   Loaded in the browser as window.PVZLogic, and in Node for headless tests.
   All simulation state lives in a single state object `S`.
   update(S, dt) mutates S and appends render/sound events to S.events,
   which the Phaser layer drains every frame. */
(function (global) {
'use strict';

/* layout (PvZ mobile — left seed column, top bar) */
const W = 960, H = 600;
const GX = 126, GY = 92, CW = 79, CH = 96, COLS = 9, ROWS = 5;
const GRID_R = GX + CW * COLS, GRID_B = GY + CH * ROWS;
const SUN_BOX = { x: 10, y: 10, w: 104, h: 58 };
const SHOVEL_RECT = { x: 122, y: 12, w: 54, h: 54 };
const MENU_RECT = { x: 782, y: 10, w: 168, h: 52 };
const PROG = { x: 200, y: 26, w: 490, h: 14 };
const packetRect = i => ({ x: 10, y: 84 + i * 63, w: 104, h: 57 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const cellCX = c => GX + c * CW + CW / 2;
const cellCY = r => GY + r * CH + CH / 2;
const feetYOf = r => GY + r * CH + CH - 13;
const colAtX = x => Math.floor((x - GX) / CW);

const DEFS = {
  sunflower:  { label: 'Sunflower',    fa: 'آفتابگردون',    desc: 'خورشید تولید می‌کند',              cost: 50,  cooldown: 7.5, hp: 300 },
  peashooter: { label: 'Peashooter',   fa: 'نخودپرتاب‌کن',  desc: 'نخود شلیک می‌کند',                 cost: 100, cooldown: 7.5, hp: 300 },
  snowpea:    { label: 'Snow Pea',     fa: 'نخود یخی',      desc: 'زامبی را کند می‌کند',              cost: 175, cooldown: 7.5, hp: 300 },
  repeater:   { label: 'Repeater',     fa: 'تکرارکننده',    desc: 'دوبرابر شلیک می‌کند',              cost: 200, cooldown: 7.5, hp: 300 },
  wallnut:    { label: 'Wall-nut',     fa: 'دیوار گردویی',  desc: 'دیوار دفاعی',                      cost: 50,  cooldown: 20,  hp: 4000 },
  potatomine: { label: 'Potato Mine',  fa: 'مین سیب‌زمینی', desc: 'بعد از آماده‌شدن منفجر می‌شود',     cost: 25,  cooldown: 20,  hp: 300, armTime: 14 },
  cherrybomb: { label: 'Cherry Bomb',  fa: 'بمب گیلاسی',    desc: 'انفجار ۳×۳',                       cost: 150, cooldown: 50,  hp: 9999 },
  chomper:    { label: 'Chomper',      fa: 'چامپر',        desc: 'زامبی را کامل می‌بلعد',            cost: 150, cooldown: 7.5, hp: 300 },
  torchwood:  { label: 'Torchwood',    fa: 'چوب مشعل',     desc: 'نخودها را آتشی می‌کند',             cost: 175, cooldown: 7.5, hp: 300 },
  cabbagepult:{ label: 'Cabbage-pult', fa: 'کلم‌پرتاب‌کن', desc: 'کلم به سمت زامبی پرتاب می‌کند',     cost: 100, cooldown: 7.5, hp: 300 },
  squash:     { label: 'Squash',       fa: 'اسکواش',       desc: 'روی زامبی می‌پرد و له می‌کند',      cost: 50,  cooldown: 30,  hp: 300 },
};
const PLANT_ORDER = ['sunflower', 'peashooter', 'snowpea', 'repeater', 'wallnut', 'potatomine', 'cherrybomb', 'chomper', 'torchwood', 'cabbagepult', 'squash'];
const DEFAULT_LOADOUT = ['sunflower', 'peashooter', 'wallnut', 'potatomine', 'snowpea', 'cherrybomb', 'repeater', 'chomper'];
const ZOMBIE_ORDER = ['basic', 'flag', 'cone', 'newspaper', 'pole', 'bucket', 'football', 'gargantuar', 'imp'];
const ZOMBIE_INFO = {
  basic: { fa: 'زامبی معمولی' }, flag: { fa: 'پرچم‌دار' }, cone: { fa: 'مخروطی' }, bucket: { fa: 'سطل‌دار' },
  newspaper: { fa: 'روزنامه‌ای' }, pole: { fa: 'نیزه‌دار' }, football: { fa: 'فوتبال' }, gargantuar: { fa: 'گارگانتور' }, imp: { fa: 'ایمپ' },
};
const ZDEF = {
  basic:       { hp: 200,  speed: 17,   accHp: 0,    reach: 38, hitW: 24 },
  flag:        { hp: 210,  speed: 22,   accHp: 0,    reach: 38, hitW: 24 },
  cone:        { hp: 530,  speed: 17,   accHp: 330,  reach: 38, hitW: 24 },
  newspaper:   { hp: 200,  speed: 17,   accHp: 0,    reach: 38, hitW: 24 },
  pole:        { hp: 360,  speed: 36,   accHp: 0,    reach: 38, hitW: 24 },
  bucket:      { hp: 1150, speed: 16.5, accHp: 940,  reach: 38, hitW: 24 },
  football:    { hp: 1500, speed: 24,   accHp: 1290, reach: 40, hitW: 26 },
  gargantuar:  { hp: 3000, speed: 13,   accHp: 0,    reach: 62, hitW: 40 },
  imp:         { hp: 180,  speed: 28,   accHp: 0,    reach: 22, hitW: 15 },
};

const PLANT_UNLOCK_LEVEL = { torchwood: 2, cabbagepult: 3, squash: 4 };
function levelPlantUnlocks(level) {
  const order = DEFAULT_LOADOUT.concat(['torchwood', 'cabbagepult', 'squash']);
  return order.filter(t => level >= (PLANT_UNLOCK_LEVEL[t] || 1));
}
function levelZombiePool(level) {
  return ZOMBIE_ORDER.filter(t => t !== 'imp' &&
    (level >= 5 || t === 'basic' || t === 'flag' || t === 'cone' || t === 'newspaper' ||
     (level >= 2 && (t === 'pole' || t === 'bucket')) ||
     (level >= 3 && t === 'football') ||
     (level >= 4 && t === 'gargantuar')));
}
function makePlant(S, type, row, col, opts) {
  opts = opts || {}; const def = DEFS[type];
  return { type, row, col, x: cellCX(col), baseY: feetYOf(row) + 4,
    hp: def.hp, maxHp: def.hp, phase: Math.random() * Math.PI * 2,
    shootTimer: opts.shootTimer !== undefined ? opts.shootTimer : rand(0.2, 0.9),
    sunTimer: opts.sunTimer !== undefined ? opts.sunTimer : rand(4, 8),
    armTimer: def.armTime || 0, armed: type !== 'potatomine',
    fuse: type === 'cherrybomb' ? 1.0 : 0,
    burstLeft: 0, burstTimer: 0, lobTimer: rand(1, 2), chewT: 0, biteT: 0,
    recoil: 0, glow: 0, hitT: 0, popT: 9, lookDir: 1, lookT: rand(1, 3),
    jumping: false, jumpT: 0, jumpDX: 0, jumpH: 0, jumpToX: 0, dead: false };
}
function makeZombie(S, type, row, x, opts) {
  opts = opts || {}; const d = ZDEF[type];
  return { id: ++S.zombieIdSeq, type, row, x,
    hp: d.hp, maxHp: d.hp, accHp: d.accHp, accMax: d.accHp,
    speed: d.speed * (S.speedMul || 1), reach: d.reach, hitW: d.hitW,
    slowed: opts.slowed || 0, animT: Math.random() * 10, eatT: Math.random() * 10,
    eating: false, target: null, state: opts.state || 'walk', stateT: 0,
    vaultT: 0, vaulted: type !== 'pole',
    paper: type === 'newspaper' ? 165 : 0, enraged: false,
    impThrown: false, throwT: 0, fromX: 0, toX: 0, throwX: 0, throwY: 0,
    hitFlash: 0, deathT: opts.deathT || 0, corpseTimer: opts.corpseTimer !== undefined ? opts.corpseTimer : 0.3,
    phase: Math.random() * 10 };
}
function spawnZombie(S, type, row, x, opts) {
  const z = makeZombie(S, type, row, x !== undefined ? x : W + rand(35, 95), opts);
  S.zombies.push(z); S.spawnedCount++; return z;
}
function pickType(weights) {
  let r = Math.random(), acc = 0;
  for (const [t, w] of weights) { acc += w; if (r < acc) return t; }
  return weights[weights.length - 1][0];
}
function buildSchedule(S, level) {
  const LV = level || 1;
  const density = [0.55, 0.72, 0.86, 0.90, 0.90][LV - 1] || 1;
  const poolOk = t => t !== 'imp' && levelZombiePool(LV).indexOf(t) >= 0;
  const wpick = pairs => {
    const w = pairs.filter(p => poolOk(p[0]));
    let tot = 0; for (const p of w) tot += p[1];
    let r = Math.random() * tot;
    for (const p of w) { r -= p[1]; if (r <= 0) return p[0]; }
    return w[w.length - 1][0];
  };
  S.schedule = []; S.flagFractions = [];
  const add = (t, type, row, x, opts) => S.schedule.push({ t, type, row, x, opts: opts || {} });
  add(20, 'basic', 2, undefined, { warn: true });
  let t = 30;
  while (t < 92) {
    const w = t < 70 ? [['basic', 0.8], ['cone', 0.2]] : [['basic', 0.55], ['cone', 0.25], ['newspaper', 0.20]];
    add(t, wpick(w), irand(0, 4)); t += rand(8, 13) / density;
  }
  S.flagFractions.push(S.schedule.length);
  add(115, 'flag', irand(0, 4), undefined, { banner: true });
  let ht = 115;
  const wave1 = Math.max(5, Math.round(8 * density));
  for (let i = 1; i <= wave1; i++) { ht += rand(0.9, 1.7); add(ht, wpick([['basic', 0.5], ['cone', 0.25], ['newspaper', 0.25]]), irand(0, 4)); }
  t = 132;
  while (t < 188) {
    add(t, wpick([['basic', 0.38], ['cone', 0.25], ['newspaper', 0.15], ['bucket', 0.10], ['pole', 0.12]]), irand(0, 4)); t += rand(5, 9) / density;
  }
  S.flagFractions.push(S.schedule.length);
  add(192, 'flag', irand(0, 4), undefined, { banner: true });
  ht = 192;
  const wave2 = Math.max(7, Math.round(13 * density));
  for (let i = 1; i <= wave2; i++) { ht += rand(0.8, 1.5); add(ht, wpick([['basic', 0.3], ['cone', 0.24], ['newspaper', 0.15], ['bucket', 0.14], ['pole', 0.1], ['football', 0.07]]), irand(0, 4)); }
  t = 214;
  while (t < 270) { add(t, wpick([['basic', 0.3], ['cone', 0.22], ['newspaper', 0.13], ['bucket', 0.15], ['pole', 0.1], ['football', 0.1]]), irand(0, 4)); t += rand(4.5, 8) / density; }
  S.flagFractions.push(S.schedule.length);
  add(282, 'flag', irand(0, 4), undefined, { banner: true });
  ht = 282;
  const wave3 = Math.max(9, Math.round(16 * density));
  for (let i = 1; i <= wave3; i++) {
    ht += rand(0.7, 1.4);
    if (LV >= 5 && (i === 8 || i === 14) || LV === 4 && i === 8) add(ht, 'gargantuar', irand(0, 4));
    add(ht, wpick([['basic', 0.26], ['cone', 0.2], ['newspaper', 0.12], ['bucket', 0.16], ['pole', 0.12], ['football', 0.14]]), irand(0, 4));
  }
  S.totalPlanned = S.schedule.length;
  S.flagFractions = S.flagFractions.map(i => i / S.totalPlanned);
  S.scheduleIdx = 0;
}
function createState(types, level) {
  const S = {
    level: level || 1, speedMul: (level || 1) >= 5 ? 1.02 : 1, sunsCollected: 0,
    loadout: (types || DEFAULT_LOADOUT).slice(),
    grid: Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
    zombies: [], peas: [], lobbed: [], suns: [], droppedPoles: [],
    mowers: Array.from({ length: ROWS }, (_, r) => ({ row: r, x: GX - 36, state: 'idle' })),
    cooldowns: {}, schedule: [], scheduleIdx: 0, flagFractions: [], totalPlanned: 0,
    sunCount: 50, sunPulse: 0, levelTime: 0, kills: 0, spawnedCount: 0,
    gameState: 'playing', stateT: 0, banner: null, shakeT: 0,
    skySunTimer: 4, groanTimer: 9, zombieIdSeq: 0, sunIdSeq: 0, events: [],
  };
  PLANT_ORDER.forEach(tp => { S.cooldowns[tp] = 0; });
  buildSchedule(S, S.level);
  return S;
}
function ev(S, k, extra) { S.events.push(Object.assign({ k }, extra || {})); }
function createSun(S, x, y, targetY, value, state, opts) {
  opts = opts || {};
  S.suns.push({ id: ++S.sunIdSeq, x, y, sx: x, sy: y, targetY,
    restX: opts.restX !== undefined ? opts.restX : x, restY: opts.restY !== undefined ? opts.restY : targetY,
    value: value || 25, state: state || 'falling', ttl: opts.ttl || 12, t: 0, collectT: 0,
    fromX: x, fromY: y, phase: Math.random() * 10, vy: 58 });
}
function collectSun(S, s) {
  if (!s || s.state === 'collect') return;
  s.state = 'collect'; s.collectT = 0; s.fromX = s.x; s.fromY = s.y;
  ev(S, 'sfx', { name: 'pop' });
}
function tryPlant(S, type, r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  if (S.grid[r][c]) return false;
  if (S.loadout.indexOf(type) < 0) return false;
  const def = DEFS[type];
  if (S.sunCount < def.cost || (S.cooldowns[type] || 0) > 0) return false;
  S.sunCount -= def.cost;
  S.cooldowns[type] = def.cooldown;
  const p = makePlant(S, type, r, c);
  S.grid[r][c] = p;
  ev(S, 'burst', { x: p.x, y: p.baseY - 4, colors: ['#8a5a33', '#a06a3b', '#5d3d20'], n: 8 });
  ev(S, 'sfx', { name: 'plant' });
  return true;
}
function shovelPlant(S, r, c) {
  const p = S.grid[r] && S.grid[r][c];
  if (!p) return false;
  killPlant(S, p, false);
  ev(S, 'sfx', { name: 'shovel' });
  return true;
}
function burst(S, x, y, n, colors, spd) {
  ev(S, 'burst', { x, y, n, colors, spd: spd || 140 });
}
function addFloat(S, x, y, text, color, size) {
  ev(S, 'float', { x, y, text, color: color || '#ffffff', size: size || 22 });
}
function damageZombie(S, z, dmg) {
  if (z.state === 'dying' || z.state === 'thrown') return;
  if (z.type === 'newspaper' && z.paper > 0) {
    z.paper -= dmg; z.hitFlash = 0.09;
    burst(S, z.x - 16, feetYOf(z.row) - 58, 2, ['#f2eee2', '#cfc9b8', '#ffffff'], 90);
    if (z.paper <= 0) {
      z.paper = 0; z.enraged = true;
      ev(S, 'sfx', { name: 'rip' });
      addFloat(S, z.x, feetYOf(z.row) - 110, 'RAAAH!', '#ffd94d', 24);
      burst(S, z.x - 10, feetYOf(z.row) - 64, 8, ['#f2eee2', '#e8e2d2'], 140);
    }
    return;
  }
  z.hp -= dmg; z.hitFlash = 0.09;
  if (z.hp <= 0) {
    z.hp = 0; z.state = 'dying'; z.deathT = 0; z.corpseTimer = 0.35; z.eating = false; S.kills++;
    ev(S, 'sfx', { name: 'groan' });
    ev(S, 'headpop', { x: z.x - 6, y: feetYOf(z.row) - 84, garg: z.type === 'gargantuar' });
    burst(S, z.x, feetYOf(z.row) - 70, 5, ['#a9bd97', '#8ba179', '#74513a'], 120);
    if (z.type === 'gargantuar') {
      S.shakeT = Math.max(S.shakeT, 0.3);
      burst(S, z.x, feetYOf(z.row) - 20, 14, ['#9a9585', '#8a5a33', '#6e4a26'], 200);
    }
  }
}
function killPlant(S, p, silent) {
  if (S.grid[p.row][p.col] === p) S.grid[p.row][p.col] = null;
  p.dead = true;
  if (!silent) {
    burst(S, p.x, p.baseY - 26, 10, ['#57a639', '#7cc24f', '#4c8f2e', '#8a5a33'], 150);
    ev(S, 'sfx', { name: 'chomp' });
  }
}
function explodeCherry(S, p) {
  killPlant(S, p, true);
  ev(S, 'explosion', { x: p.x, y: p.baseY - 34, type: 'cherry', text: 'POW!!' });
  S.shakeT = 0.4;
  ev(S, 'sfx', { name: 'boomBig' });
  for (const z of S.zombies) {
    if (z.state === 'dying' || z.state === 'thrown') continue;
    const zc = colAtX(z.x);
    if (Math.abs(z.row - p.row) <= 1 && Math.abs(zc - p.col) <= 1) damageZombie(S, z, 1800);
  }
}
function explodePotato(S, p) {
  killPlant(S, p, true);
  ev(S, 'explosion', { x: p.x, y: p.baseY - 20, type: 'potato', text: 'SPUDOW!!' });
  S.shakeT = 0.18;
  ev(S, 'sfx', { name: 'boom' });
  for (const z of S.zombies) {
    if (z.state === 'dying' || z.state === 'thrown') continue;
    if (z.row === p.row && Math.abs(z.x - p.x) < 88) damageZombie(S, z, 1800);
  }
}
function headPos(S, p) {
  const sway = Math.sin(S.levelTime * 2 + p.phase) * 3;
  return { x: p.x + sway * 0.5, y: p.baseY - 60 };
}
function gameOver(S) { S.gameState = 'lose'; S.stateT = 0; ev(S, 'sfx', { name: 'lose' }); }

function update(S, dt) {
  if (S.gameState !== 'playing') { S.stateT += dt; return; }
  S.levelTime += dt; S.stateT += dt;

  while (S.scheduleIdx < S.schedule.length && S.schedule[S.scheduleIdx].t <= S.levelTime) {
    const e = S.schedule[S.scheduleIdx++];
    spawnZombie(S, e.type, e.row, e.x, e.opts);
    if (e.opts && e.opts.warn) { addFloat(S, W / 2, 176, 'The zombies are coming…', '#ffffff', 30); ev(S, 'sfx', { name: 'groan' }); }
    if (e.opts && e.opts.banner) { S.banner = { text: 'A HUGE WAVE OF ZOMBIES IS APPROACHING!', t: 0, life: 3.4 }; ev(S, 'sfx', { name: 'horn' }); }
  }
  if (S.banner) { S.banner.t += dt; if (S.banner.t > S.banner.life) S.banner = null; }
  if (S.shakeT > 0) S.shakeT = Math.max(0, S.shakeT - dt);
  S.sunPulse = Math.max(0, S.sunPulse - dt * 2);
  PLANT_ORDER.forEach(tp => { if (S.cooldowns[tp] > 0) S.cooldowns[tp] = Math.max(0, S.cooldowns[tp] - dt); });

  S.skySunTimer -= dt;
  if (S.skySunTimer <= 0) {
    S.skySunTimer = rand(7, 10);
    createSun(S, rand(GX + 50, GRID_R - 50), -24, rand(GY + 60, GRID_B - 46), 25, 'falling');
  }
  S.groanTimer -= dt;
  if (S.groanTimer <= 0) { S.groanTimer = rand(8, 16); if (S.zombies.some(z => z.state !== 'dying')) ev(S, 'sfx', { name: 'groan' }); }

  /* ---- plants ---- */
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = S.grid[r][c]; if (!p || p.dead) continue;
    p.recoil = Math.max(0, p.recoil - dt * 8); p.hitT = Math.max(0, p.hitT - dt); p.popT += dt;
    p.biteT = Math.max(0, p.biteT - dt * 3);

    if (p.type === 'sunflower') {
      p.sunTimer -= dt;
      p.glow = p.sunTimer < 1.3 ? 0.7 + 0.3 * Math.sin(S.levelTime * 10) : Math.max(0, p.glow - dt * 2);
      if (p.sunTimer <= 0) {
        p.sunTimer = 12; p.glow = 1;
        const rx = p.x + rand(-24, 42), ry = p.baseY - rand(8, 20);
        createSun(S, p.x, p.baseY - 64, ry, 25, 'pop', { restX: rx, restY: ry, ttl: 13 });
        ev(S, 'sfx', { name: 'pop' });
      }
    }
    if (p.type === 'peashooter' || p.type === 'snowpea' || p.type === 'repeater') {
      const hasTarget = S.zombies.some(z => z.row === r && z.state !== 'dying' && z.state !== 'thrown' && z.x > p.x && z.x < W + 40);
      const firePea = () => {
        const hp = headPos(S, p);
        S.peas.push({ x: hp.x + 34, y: hp.y - 2, row: r, type: p.type === 'snowpea' ? 'snow' : 'pea', fire: false, prevX: hp.x + 34, baseY: hp.y - 2 });
        p.recoil = 1; ev(S, 'sfx', { name: 'shoot' });
      };
      if (hasTarget) {
        p.shootTimer -= dt;
        if (p.shootTimer <= 0) {
          firePea(); p.shootTimer = 1.425;
          if (p.type === 'repeater') { p.burstLeft = 1; p.burstTimer = 0.18; }
        }
      }
      if (p.burstLeft > 0) {
        p.burstTimer -= dt;
        if (p.burstTimer <= 0) { firePea(); p.burstLeft--; p.burstTimer = 0.18; }
      }
    }
    if (p.type === 'cabbagepult') {
      p.lobTimer -= dt;
      if (p.lobTimer <= 0) {
        const targets = S.zombies.filter(z => z.row === r && z.state !== 'dying' && z.state !== 'thrown' && z.x > p.x + 20).sort((a, b) => a.x - b.x);
        if (targets.length) {
          const tz = targets[0];
          const sx = p.x + 24, sy = p.baseY - 52;
          const dist = Math.max(60, tz.x - sx);
          const dur = clamp(dist / 230, 0.5, 1.7);
          const tx = clamp(tz.x - tz.speed * (tz.slowed > 0 ? 0.5 : 1) * dur * 0.6, p.x + 40, W + 10);
          S.lobbed.push({ sx, sy, tx, ty: feetYOf(r) - 52, t: 0, dur, row: r, x: sx, y: sy, rot: 0 });
          p.lobTimer = 3.0; p.recoil = 1; ev(S, 'sfx', { name: 'whoosh' });
        } else p.lobTimer = 0.25;
      }
    }
    if (p.type === 'chomper') {
      if (p.chewT > 0) { p.chewT -= dt; }
      else {
        const targets = S.zombies.filter(z => z.row === r && z.state === 'walk' && z.x > p.x + 16 && z.x - (p.x + 30) < 82).sort((a, b) => a.x - b.x);
        if (targets.length) {
          const tz = targets[0]; p.biteT = 1;
          if (tz.type === 'gargantuar') { damageZombie(S, tz, 400); p.chewT = 24; addFloat(S, tz.x - 10, feetYOf(r) - 120, 'CHOMP!', '#c9a0ff', 22); }
          else { damageZombie(S, tz, 99999); p.chewT = 15; addFloat(S, tz.x - 8, feetYOf(r) - 104, 'CHOMP!', '#c9a0ff', 22); }
          ev(S, 'sfx', { name: 'gulp' });
        }
      }
    }
    if (p.type === 'squash') {
      if (p.jumping) {
        p.jumpT += dt / 0.45;
        const tt = clamp(p.jumpT, 0, 1);
        p.jumpDX = lerp(0, p.jumpToX - p.x, tt);
        p.jumpH = Math.sin(tt * Math.PI) * 66;
        if (p.jumpT >= 1) {
          p.dead = true;
          burst(S, p.jumpToX, p.baseY - 8, 12, ['#8a5a33', '#a06a3b', '#c9a869'], 200);
          addFloat(S, p.jumpToX, p.baseY - 52, 'SPLAT!', '#ffb52e', 28);
          ev(S, 'sfx', { name: 'splatS' }); S.shakeT = Math.max(S.shakeT, 0.14);
          for (const z of S.zombies) {
            if (z.row === r && z.state !== 'dying' && z.state !== 'thrown' && Math.abs(z.x - p.jumpToX) < 50) damageZombie(S, z, 1800);
          }
          killPlant(S, p, true);
        }
      } else {
        p.lookT -= dt;
        if (p.lookT <= 0) { p.lookT = rand(1.2, 2.6); p.lookDir *= -1; }
        let best = null, bd = 1e9;
        for (const z of S.zombies) {
          if (z.row !== r || z.state !== 'walk') continue;
          const dx = z.x - p.x;
          if (Math.abs(dx) < 94 && Math.abs(dx) > 4 && Math.abs(dx) < bd) { bd = Math.abs(dx); best = z; }
        }
        if (best) { p.jumping = true; p.jumpT = 0; p.jumpToX = best.x; p.lookDir = best.x < p.x ? -1 : 1; ev(S, 'sfx', { name: 'squashJump' }); }
      }
    }
    if (p.type === 'potatomine' && !p.armed) {
      p.armTimer -= dt;
      if (p.armTimer <= 0) {
        p.armed = true; p.popT = 0;
        burst(S, p.x, p.baseY - 14, 6, ['#8a5a33', '#a06a3b', '#5d3d20'], 90);
        ev(S, 'sfx', { name: 'arm' });
      }
    }
    if (p.type === 'cherrybomb') { p.fuse -= dt; if (p.fuse <= 0) explodeCherry(S, p); }
  }

  /* ---- peas ---- */
  for (let i = S.peas.length - 1; i >= 0; i--) {
    const pea = S.peas[i];
    pea.prevX = pea.x; pea.x += 285 * dt;
    if (pea.x > W + 24) { S.peas.splice(i, 1); continue; }
    if (!pea.fire) {
      for (let c = 0; c < COLS; c++) {
        const tp = S.grid[pea.row][c];
        if (tp && tp.type === 'torchwood' && pea.prevX < tp.x && pea.x >= tp.x) { pea.fire = true; ev(S, 'sfx', { name: 'ignite' }); break; }
      }
    }
    const rowZ = S.zombies.filter(z => z.row === pea.row && z.state !== 'dying' && z.state !== 'thrown').sort((a, b) => a.x - b.x);
    let hit = null;
    for (const z of rowZ) { if (pea.x >= z.x - z.hitW && pea.x <= z.x + z.hitW + 4) { hit = z; break; } }
    if (hit) {
      if (pea.type === 'snow' && !pea.fire) hit.slowed = 4;
      damageZombie(S, hit, pea.fire ? 40 : 20);
      burst(S, pea.x, feetYOf(pea.row) - 72, 4, pea.fire ? ['#ffb52e', '#ff7a2e', '#ffe14d'] : (pea.type === 'snow' ? ['#bfeaff', '#7fd4ff', '#ffffff'] : ['#8fd44f', '#5da332', '#c2ec9a']), 110);
      ev(S, 'sfx', { name: 'splat' });
      S.peas.splice(i, 1);
    }
  }
  /* ---- lobbed cabbages ---- */
  for (let i = S.lobbed.length - 1; i >= 0; i--) {
    const L = S.lobbed[i]; L.t += dt / L.dur; L.rot += dt * 9;
    const tt = clamp(L.t, 0, 1);
    L.x = lerp(L.sx, L.tx, tt); L.y = lerp(L.sy, L.ty, tt) - Math.sin(tt * Math.PI) * 105;
    if (L.t >= 1) {
      for (const z of S.zombies) {
        if (z.row === L.row && z.state !== 'dying' && z.state !== 'thrown' && Math.abs(z.x - L.tx) < 30) damageZombie(S, z, 80);
      }
      burst(S, L.tx, L.ty, 5, ['#9ccc4f', '#6faf2e', '#c2ec9a'], 120);
      ev(S, 'sfx', { name: 'splat' });
      S.lobbed.splice(i, 1);
    }
  }

  /* ---- zombies ---- */
  for (let i = S.zombies.length - 1; i >= 0; i--) {
    const z = S.zombies[i];
    z.hitFlash = Math.max(0, z.hitFlash - dt);
    if (z.state === 'dying') {
      z.deathT = Math.min(1, z.deathT + dt * 1.5);
      if (z.deathT >= 1) { z.corpseTimer -= dt; if (z.corpseTimer <= 0) S.zombies.splice(i, 1); }
      continue;
    }
    if (z.state === 'thrown') {
      z.throwT += dt / 0.85;
      const tt = clamp(z.throwT, 0, 1);
      z.throwX = lerp(z.fromX, z.toX, tt);
      z.throwY = lerp(feetYOf(z.row) - 130, feetYOf(z.row), tt) - Math.sin(tt * Math.PI) * 70;
      z.animT += dt * 14;
      if (z.throwT >= 1) {
        z.state = 'walk'; z.x = z.toX;
        burst(S, z.x, feetYOf(z.row) - 4, 6, ['#9a9585', '#8a5a33'], 120);
        ev(S, 'sfx', { name: 'smash' });
      }
      continue;
    }
    if (z.slowed > 0) z.slowed = Math.max(0, z.slowed - dt);
    const sf = z.slowed > 0 ? 0.5 : 1;
    const spdMul = (z.type === 'newspaper' && z.enraged) ? 2.9 : 1;

    let target = null;
    const reachX = z.x - z.reach;
    const tc = clamp(colAtX(reachX), 0, COLS - 1);
    if (reachX >= GX - 8 && reachX < GRID_R) {
      const cand = S.grid[z.row][tc];
      if (cand && !cand.jumping && reachX < cand.x + 32 && z.x > cand.x - z.reach + 6) target = cand;
    }
    z.target = target;

    if (z.type === 'gargantuar') {
      if (!z.impThrown && z.hp <= z.maxHp / 2 && z.hp > 0) {
        z.impThrown = true;
        const imp = makeZombie(S, 'imp', z.row, z.x - 50);
        imp.state = 'thrown'; imp.throwT = 0; imp.fromX = z.x - 46;
        imp.toX = clamp(z.x - rand(150, 240), GX + 220, GRID_R - 16);
        S.zombies.push(imp); S.spawnedCount++;
        ev(S, 'sfx', { name: 'impThrow' });
      }
      if (z.state === 'walk') {
        if (target) { z.state = 'windup'; z.stateT = 0; ev(S, 'sfx', { name: 'windup' }); }
        else { z.x -= z.speed * sf * dt; z.animT += dt * 3.4 * sf; }
      } else if (z.state === 'windup') {
        z.stateT += dt * sf;
        if (z.stateT >= 0.6) {
          z.state = 'smash'; z.stateT = 0;
          const smashX = z.x - 72;
          burst(S, smashX, feetYOf(z.row) - 4, 12, ['#9a9585', '#8a5a33', '#6e4a26'], 190);
          S.shakeT = Math.max(S.shakeT, 0.22);
          ev(S, 'sfx', { name: 'smash' });
          const tc2 = clamp(colAtX(z.x - 58), 0, COLS - 1);
          const cand = S.grid[z.row][tc2];
          if (cand && Math.abs(cand.x - smashX) < 70) killPlant(S, cand);
        }
      } else if (z.state === 'smash') {
        z.stateT += dt * sf;
        if (z.stateT >= 0.55) z.state = 'walk';
      }
    } else if (z.state === 'vault') {
      z.vaultT += dt / 0.65;
      z.x -= 135 * dt * sf; z.animT += dt * 16 * sf;
      if (z.vaultT >= 1) {
        z.state = 'walk'; z.vaulted = true;
        S.droppedPoles.push({ x: z.x + 26, row: z.row });
        burst(S, z.x, feetYOf(z.row) - 6, 5, ['#9a6a3f', '#6e4a26'], 80);
        ev(S, 'sfx', { name: 'vault' });
      }
    } else if (target) {
      if (z.type === 'pole' && !z.vaulted) { z.state = 'vault'; z.vaultT = 0; ev(S, 'sfx', { name: 'vaultStart' }); }
      else if (target.type === 'potatomine' && target.armed) { explodePotato(S, target); }
      else {
        z.eating = true; z.eatT += dt * sf * (z.enraged ? 4.4 : 3);
        const dps = (z.type === 'pole' ? 70 : 100) * (z.enraged ? 1.7 : 1);
        target.hp -= dps * dt; target.hitT = 0.12;
        if (Math.random() < dt * 3) {
          burst(S, target.x + rand(-14, 14), target.baseY - rand(16, 42), 2, ['#57a639', '#7cc24f'], 70);
          ev(S, 'sfx', { name: 'chomp' });
        }
        if (target.hp <= 0) killPlant(S, target);
      }
    } else {
      z.eating = false;
      const sp = (z.type === 'pole' && !z.vaulted) ? z.speed : (z.type === 'pole' ? 20 : z.speed * spdMul);
      z.x -= sp * sf * dt;
      z.animT += dt * (3.2 + sp * 0.1) * sf;
    }

    const mower = S.mowers[z.row];
    if (z.state !== 'thrown' && z.x < GX - 6 && mower.state === 'idle') { mower.state = 'running'; ev(S, 'sfx', { name: 'mower' }); }
    if (z.state !== 'thrown' && z.x < GX - 42 && mower.state !== 'running') { gameOver(S); return; }
  }

  /* ---- lawnmowers ---- */
  for (const m of S.mowers) {
    if (m.state !== 'running') continue;
    m.x += 335 * dt;
    for (const z of S.zombies) {
      if (z.row === m.row && z.state !== 'dying' && z.state !== 'thrown' && m.x + 28 >= z.x - 16) {
        damageZombie(S, z, 99999);
        burst(S, z.x, feetYOf(z.row) - 40, 8, ['#a9bd97', '#8ba179', '#74513a', '#c0392b'], 180);
      }
    }
    if (m.x > W + 70) m.state = 'gone';
  }

  /* ---- suns ---- */
  for (let i = S.suns.length - 1; i >= 0; i--) {
    const s = S.suns[i];
    if (s.state === 'falling') { s.y += s.vy * dt; if (s.y >= s.targetY) { s.y = s.targetY; s.state = 'idle'; } }
    else if (s.state === 'pop') {
      s.t += dt / 0.7; const tt = clamp(s.t, 0, 1);
      s.x = lerp(s.sx, s.restX, tt); s.y = lerp(s.sy, s.restY, tt) - Math.sin(tt * Math.PI) * 36;
      if (s.t >= 1) { s.state = 'idle'; s.x = s.restX; s.y = s.restY; }
    }
    else if (s.state === 'idle') { s.ttl -= dt; if (s.ttl <= 0) { S.suns.splice(i, 1); continue; } }
    else if (s.state === 'collect') {
      s.collectT += dt / 0.75; const tt = clamp(s.collectT, 0, 1); const e = tt * tt * (3 - 2 * tt);
      const tx = SUN_BOX.x + SUN_BOX.w / 2, ty = SUN_BOX.y + SUN_BOX.h / 2;
      const mx = (s.fromX + tx) / 2, my = Math.min(s.fromY, ty) - 90;
      s.x = lerp(lerp(s.fromX, mx, e), lerp(tx, mx, e), e);
      s.y = lerp(lerp(s.fromY, my, e), lerp(ty, my, e), e);
      if (s.collectT >= 1) { S.sunCount += s.value; S.sunPulse = 1; S.sunsCollected++; ev(S, 'sfx', { name: 'sun' }); S.suns.splice(i, 1); continue; }
    }
  }

  if (S.scheduleIdx >= S.schedule.length && S.levelTime > 20 && !S.zombies.some(z => z.state !== 'dying')) {
    S.gameState = 'win'; S.stateT = 0; ev(S, 'sfx', { name: 'win' });
  }
}

const api = {
  W, H, GX, GY, CW, CH, COLS, ROWS, GRID_R, GRID_B, SUN_BOX, SHOVEL_RECT, MENU_RECT, PROG,
  packetRect, clamp, lerp, rand, irand, cellCX, cellCY, feetYOf, colAtX,
  DEFS, PLANT_ORDER, DEFAULT_LOADOUT, ZOMBIE_ORDER, ZOMBIE_INFO, ZDEF,
  createState, makePlant, makeZombie, spawnZombie, tryPlant, shovelPlant,
  levelPlantUnlocks, levelZombiePool, PLANT_UNLOCK_LEVEL,
  collectSun, createSun, damageZombie, update,
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
global.PVZLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
