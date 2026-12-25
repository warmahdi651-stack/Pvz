/* Balance bot: smart positional player used to verify levels are winnable.
   Run: node tests/balance_bot.js  (10 seeded trials, exits non-zero on any loss) */
const L = require('../game/logic.js');
function alive(S,r){ return S.zombies.filter(z=>z.row===r && z.state!=='dying' && z.state!=='thrown'); }
function frontX(S,r){ const zs=alive(S,r); return zs.length?Math.min(...zs.map(z=>z.x)):1e9; }
function botTick(S){
  for(const s of [...S.suns]) if(s.state!=='collect') L.collectSun(S,s);
  const G=S.grid;
  const plant=(t,r,c)=>{ if(c<0||c>8||G[r][c]) return false; return L.tryPlant(S,t,r,c); };
  const tryAt=(t,r,c)=>plant(t,r,c);
  // 0) pole-vault bait: potato mine at far right so the pole vaults over it, not the wallnut
  for(let r=0;r<5;r++){
    const pole=alive(S,r).find(z=>z.type==='pole' && !z.vaulted && z.state==='walk');
    if(pole && !G[r][8] && pole.x < L.GRID_R + 120){ if(tryAt('potatomine',r,8)) return true; }
  }
  // 1) leaked zombie behind shooter line -> squash, else cherry
  for(let r=0;r<5;r++){
    const leaked=alive(S,r).filter(z=>z.x < L.cellCX(2)+10);
    if(leaked.length && S.sunCount>=50 && (S.cooldowns.squash||0)<=0){
      const zc=L.clamp(L.colAtX(leaked[0].x),0,8);
      for(const cc of [zc,1,0,2]){ if(tryAt('squash',r,cc)) return true; }
    }
    if(leaked.length && S.sunCount>=150 && (S.cooldowns.cherrybomb||0)<=0){
      const zc=L.clamp(L.colAtX(leaked[0].x),0,8);
      for(const cc of [zc,1,0,2,3]){ if(tryAt('cherrybomb',r,cc)) return true; }
    }
  }
  // 2a) squash vs heavy zombies first (shorter cooldown than cherrybomb — save cherry for later threats)
  for(let r=0;r<5;r++){
    const heavy=alive(S,r).filter(z=>['gargantuar','bucket','football'].includes(z.type));
    if(heavy.length && S.sunCount>=50 && (S.cooldowns.squash||0)<=0){
      const hx=Math.min(...heavy.map(z=>z.x));
      const c=L.clamp(L.colAtX(hx)+1,0,8);
      for(const cc of [c,6,7]){ if(tryAt('squash',r,cc)) return true; }
    }
  }
  // 2) cherry vs garg / tight cluster (only once inside the lawn)
  for(let r=0;r<5;r++){
    const zs=alive(S,r).sort((a,b)=>a.x-b.x);
    if(!zs.length) continue;
    const gargs = zs.filter(z=>z.type==='gargantuar' && z.x < L.GRID_R + 30);
    const garg = gargs.length?gargs.reduce((a,b)=>a.x<b.x?a:b):null;
    const near = zs.filter(z=>z.x < L.cellCX(7));
    const cluster = near.length>=3 && near[0].x < L.cellCX(6) && (near[near.length-1].x-near[0].x<260);
    const squashReady=(S.cooldowns.squash||0)<=0 && S.loadout.indexOf('squash')>=0;
    const anyGarg=S.zombies.some(z=>z.type==='gargantuar' && z.state!=='dying');
    const useCherry = garg ? (!squashReady || garg.x < L.cellCX(6)) : (cluster && (!anyGarg || near[0].x < L.cellCX(4)));
    if(useCherry && S.sunCount>=150 && (S.cooldowns.cherrybomb||0)<=0){
      const tz = garg||near[0];
      let c = L.clamp(L.colAtX(tz.x),0,8);
      for(const cc of [c,Math.max(0,c-1),Math.min(8,c+1),7,6,5]){
        if(tryAt('cherrybomb',r,cc)) return true;
      }
    }
  }
  // 4) potato mine ahead (right) of the front zombie so it arms in time
  for(let r=0;r<5;r++){
    const fx=frontX(S,r);
    if(fx < L.GRID_R && fx > L.cellCX(2) && !S.grid[r].some(p=>p&&p.type==='potatomine')){
      const c=L.clamp(L.colAtX(fx)+2,0,8);
      if(!G[r][c] && !(G[r][c]&&G[r][c].type==='potatomine')){ if(tryAt('potatomine',r,c)) return true; }
    }
  }
  // 5) emergency wallnut just ahead (left) of the front zombie
  for(let r=0;r<5;r++){
    const fx=frontX(S,r);
    if(fx < L.cellCX(5)){
      const c=L.clamp(L.colAtX(fx)-1,0,8);
      if(fx > L.cellCX(c)+25 && tryAt('wallnut',r,c)) return true;
    }
  }
  // 6) positional build: never plant at/behind the front zombie
  const tryPos=(t,c,anyRight)=>{
    const rows=[0,1,2,3,4].sort((a,b)=>frontX(S,a)-frontX(S,b));
    for(const r of rows){
      if(G[r][c]) continue;
      const ok = anyRight ? (alive(S,r).length===0 || alive(S,r).some(z=>z.x > L.cellCX(c)+30))
                          : (frontX(S,r) > L.cellCX(c)+30);
      if(ok && tryAt(t,r,c)) return true;
    }
    return false;
  };
  if(tryPos('sunflower',0)) return true;
  if(tryPos('peashooter',2,true)) return true;
  if(tryPos('sunflower',1)) return true;
  // wallnut in threatened rows before expensive upgrades
  for(let r=0;r<5;r++){
    if(alive(S,r).length && frontX(S,r) < L.cellCX(7) && !G[r][5] && tryAt('wallnut',r,5)) return true;
  }
  if(tryPos('repeater',3,true)) return true;
  if(tryPos('torchwood',4,true)) return true;
  if(tryPos('snowpea',4,true)) return true;
  if(tryPos('wallnut',5)) return true;
  if(tryPos('chomper',6,true)) return true;
  return false;
}

function makeRng(seed){ let _s=seed; return function(){ _s|=0; _s=_s+0x6D2B79F5|0; let t=Math.imul(_s^_s>>>15,1|_s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const PREF=['sunflower','peashooter','repeater','wallnut','potatomine','cherrybomb','torchwood','squash','cabbagepult','snowpea','chomper'];
function botLoadout(level){ return PREF.filter(t=>L.levelPlantUnlocks(level).indexOf(t)>=0).slice(0,8); }
let allOk=true;
for(let level=1; level<=5; level++){
  const loadout=botLoadout(level);
  let wins=0; const N=10;
  for(let seed=1; seed<=N; seed++){
    Math.random = makeRng(seed*7919+13+level*104729);
    const S=L.createState(loadout, level);
    const dt=1/30; let lastBot=-9;
    while(S.levelTime<700 && S.gameState==='playing'){
      if(S.levelTime-lastBot>0.3){ botTick(S); lastBot=S.levelTime; }
      L.update(S,dt);
    }
    console.log(`L${level} seed ${seed}: ${S.gameState.toUpperCase()} t=${S.levelTime.toFixed(0)} kills=${S.kills}/${S.totalPlanned} sun=${S.sunCount}`);
    if(S.gameState==='win') wins++; else allOk=false;
  }
  console.log(`LEVEL ${level} (${loadout.join(',')}): WINS ${wins}/${N}`);
}
console.log(allOk?'ALL_LEVELS_OK':'SOME_LEVEL_FAILED');
process.exit(allOk?0:1);
