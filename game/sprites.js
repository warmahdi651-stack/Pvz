/* PvZ Remake — procedural sprite painters (Canvas2D).
   Every character/background is painted once into a Phaser canvas texture
   (usually at 2x) and then blitted by the engine. All painters draw in
   logical units; the caller scales the context as needed. */
(function (global) {
'use strict';
let ctx = null;
let tGlobal = 1.2;
const TAU = Math.PI * 2;
const W = 960, H = 600;
const GX = 118, GY = 104, CW = 79, CH = 90, COLS = 9, ROWS = 5;
const GRID_R = GX + CW * COLS, GRID_B = GY + CH * ROWS;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const cellCX = c => GX + c * CW + CW / 2;
const feetYOf = r => GY + r * CH + CH - 13;
function ellipse(x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function lg(x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function rg(x, y, r0, r, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
/* deterministic lawn decoration (speckles, clover, street cracks) */
function seededRand(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const srnd = seededRand(20240);
const cellSpeck = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const a = [];
  for (let i = 0; i < 15; i++) a.push({ dx: srnd() * CW, dy: srnd() * CH, k: srnd(), len: 3 + srnd() * 5 });
  cellSpeck.push(a);
}
const clover = [];
for (let i = 0; i < 22; i++) clover.push({ x: GX + srnd() * (CW * COLS), y: GY + srnd() * (CH * ROWS), c: srnd() < 0.35 ? '#fff3a0' : '#ffffff' });
const cracks = [];
for (let i = 0; i < 10; i++) {
  const pts = []; let x = GRID_R + srnd() * 120, y = GY + srnd() * (CH * ROWS);
  for (let j = 0; j < 5; j++) { pts.push([x, y]); x += (srnd() - 0.4) * 34; y += (srnd() - 0.5) * 22; }
  cracks.push(pts);
}


function plantShadow(x,y,w){ ctx.fillStyle='rgba(30,60,10,0.28)'; ellipse(x,y,w,7); ctx.fill();
  ctx.fillStyle='rgba(30,60,10,0.18)'; ellipse(x,y+3,w*1.18,5); ctx.fill(); }
function leafAt(x,y,ang,s){
  const L=19*s, Wd=8.5*s;
  ctx.save(); ctx.translate(x,y); ctx.rotate(ang); ctx.lineJoin='round';
  const g=ctx.createLinearGradient(-L,0,L,0);
  g.addColorStop(0,'#2c6118'); g.addColorStop(0.35,'#498c2a'); g.addColorStop(0.8,'#639c36'); g.addColorStop(1,'#74b347');
  ctx.fillStyle=g;
  ctx.beginPath();
  ctx.moveTo(-L,0);
  ctx.quadraticCurveTo(-L*0.15,-Wd,L,0);
  ctx.quadraticCurveTo(-L*0.15,Wd,-L,0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#1e4d10'; ctx.lineWidth=Math.max(1.4,2.5*s); ctx.stroke();
  ctx.strokeStyle='rgba(32,84,16,0.6)'; ctx.lineWidth=Math.max(0.8,1.2*s);
  ctx.beginPath(); ctx.moveTo(-L*0.82,0); ctx.quadraticCurveTo(0,-Wd*0.14,L*0.86,0); ctx.stroke();
  ctx.strokeStyle='rgba(225,255,185,0.45)'; ctx.lineWidth=Math.max(0.7,1*s);
  ctx.beginPath(); ctx.moveTo(-L*0.62,-Wd*0.34); ctx.quadraticCurveTo(-L*0.05,-Wd*0.62,L*0.5,-Wd*0.28); ctx.stroke();
  ctx.strokeStyle='rgba(32,84,16,0.35)';
  ctx.beginPath();
  ctx.moveTo(-L*0.4,0); ctx.lineTo(-L*0.18,-Wd*0.62);
  ctx.moveTo(-L*0.05,0); ctx.lineTo(L*0.2,-Wd*0.7);
  ctx.moveTo(-L*0.4,0); ctx.lineTo(-L*0.18,Wd*0.62);
  ctx.moveTo(-L*0.05,0); ctx.lineTo(L*0.2,Wd*0.7);
  ctx.stroke();
  ctx.strokeStyle='rgba(24,64,12,0.35)'; ctx.lineWidth=Math.max(0.7,1*s);
  ctx.beginPath();
  ctx.moveTo(-L*0.55,-Wd*0.3); ctx.lineTo(-L*0.2,-Wd*0.52);
  ctx.moveTo(-L*0.1,Wd*0.35); ctx.lineTo(L*0.25,Wd*0.55);
  ctx.moveTo(L*0.3,-Wd*0.35); ctx.lineTo(L*0.55,-Wd*0.2);
  ctx.stroke();
  ctx.restore();
}
function stemAndLeaves(x,baseY,topY,sway){
  const trace=()=>{ ctx.beginPath(); ctx.moveTo(x,baseY-2);
    ctx.quadraticCurveTo(x+sway*0.35,(baseY+topY)/2,x+sway,topY); };
  ctx.lineCap='round';
  ctx.strokeStyle='#1e4d10'; ctx.lineWidth=9.5; trace(); ctx.stroke();
  const g=ctx.createLinearGradient(x,baseY,x+sway,topY);
  g.addColorStop(0,'#3f8226'); g.addColorStop(1,'#5da332');
  ctx.strokeStyle=g; ctx.lineWidth=6; trace(); ctx.stroke();
  ctx.strokeStyle='rgba(210,255,170,0.55)'; ctx.lineWidth=1.6; trace(); ctx.stroke();
  leafAt(x-13,baseY-3,-0.45,1.05); leafAt(x+13,baseY-3,Math.PI+0.45,0.95);
}
function drawSunflower(p,t){
  const sway=Math.sin(t*2+p.phase)*3, hx=p.x+sway, hy=p.baseY-64;
  stemAndLeaves(p.x,p.baseY,hy+16,sway);
  ctx.save(); ctx.translate(hx,hy); ctx.rotate(Math.sin(t*1.6+p.phase)*0.07); ctx.lineJoin='round';
  const petal=(len,wid,c1,c2,out)=>{
    const g=ctx.createLinearGradient(12,0,len,0);
    g.addColorStop(0,c1); g.addColorStop(1,c2);
    ctx.fillStyle=g; ctx.strokeStyle=out; ctx.lineWidth=1.9;
    ctx.beginPath();
    ctx.moveTo(13,-wid*0.5);
    ctx.quadraticCurveTo(len*0.72,-wid,len,0);
    ctx.quadraticCurveTo(len*0.72,wid,13,wid*0.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle='rgba(160,90,0,0.35)'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(16,0); ctx.lineTo(len-3,0); ctx.stroke();
  };
  for(let i=0;i<16;i++){ ctx.save(); ctx.rotate((i/16)*Math.PI*2);
    petal(i%2?36:33,5.2,'#e07f0c','#f5a623','#7a4a00'); ctx.restore(); }
  for(let i=0;i<12;i++){ ctx.save(); ctx.rotate((i/12)*Math.PI*2+0.13);
    petal(29,4.6,'#f5a623','#ffc93d','#8a5800'); ctx.restore(); }
  if(p.glow>0){ const gl=ctx.createRadialGradient(0,0,10,0,0,42);
    gl.addColorStop(0,`rgba(255,240,150,${0.5*p.glow})`); gl.addColorStop(1,'rgba(255,240,150,0)');
    ctx.fillStyle=gl; circle(0,0,42); ctx.fill(); }
  const g=ctx.createRadialGradient(-7,-9,4,0,0,24);
  g.addColorStop(0,'#c98d45'); g.addColorStop(0.55,'#9a6428'); g.addColorStop(1,'#6b4214');
  ctx.fillStyle=g; circle(0,0,21); ctx.fill();
  ctx.strokeStyle='#4a2c0a'; ctx.lineWidth=3.2; circle(0,0,21); ctx.stroke();
  ctx.strokeStyle='rgba(110,66,18,0.55)'; ctx.lineWidth=1.4; circle(0,0,16.5); ctx.stroke();
  ctx.fillStyle='rgba(60,36,8,0.75)';
  for(let ring=0;ring<3;ring++){
    const rr2=6+ring*5.2, n=6+ring*4;
    for(let i=0;i<n;i++){ const a=(i/n)*Math.PI*2+ring*0.4;
      circle(Math.cos(a)*rr2,Math.sin(a)*rr2+2,1.5); ctx.fill(); }
  }
  ctx.fillStyle='rgba(255,230,170,0.22)'; ellipse(-9,-11,5,2.6,-0.6); ctx.fill();
  ctx.fillStyle='#2b1a08';
  ellipse(-7,-3,2.7,3.8); ctx.fill(); ellipse(7,-3,2.7,3.8); ctx.fill();
  ctx.fillStyle='#fff'; circle(-7.9,-4.6,1); ctx.fill(); circle(6.1,-4.6,1); ctx.fill();
  ctx.strokeStyle='#2b1a08'; ctx.lineWidth=2.1; ctx.lineCap='round';
  ctx.beginPath(); ctx.arc(0,1,8.5,0.12*Math.PI,0.88*Math.PI); ctx.stroke();
  ctx.fillStyle='rgba(255,120,95,0.55)'; ellipse(-13,5,4.2,2.7); ctx.fill(); ellipse(13,5,4.2,2.7); ctx.fill();
  ctx.restore();
}
function drawPeaPlant(p,t,variant){
  const snow=variant==='snow', rep=variant==='repeater';
  const sway=Math.sin(t*2+p.phase)*3, rec=p.recoil*5;
  const hx=p.x+sway*0.5-rec, hy=p.baseY-58+Math.sin(t*3+p.phase)*1.2;
  stemAndLeaves(p.x,p.baseY,hy+15,sway*0.5);
  const body=snow?'#4aa8dc':rep?'#5da332':'#57a639';
  const dark=snow?'#1f6fa8':'#265c12';
  const lite=snow?'#8fd3f5':'#84cc58';
  // back-of-head sprout leaves
  leafAt(hx-15,hy-11,-2.5,0.95); leafAt(hx-10,hy-17,-1.5,0.7);
  const snout=(sy,len)=>{
    const tipX=hx+6+len;
    const ng=ctx.createLinearGradient(hx,hy+sy-11,hx,hy+sy+11);
    ng.addColorStop(0,lite); ng.addColorStop(0.45,body); ng.addColorStop(1,dark);
    ctx.fillStyle=ng; rr(hx+6,hy+sy-9.5,len,19,9); ctx.fill();
    ctx.strokeStyle=dark; ctx.lineWidth=2.4; rr(hx+6,hy+sy-9.5,len,19,9); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.16)'; rr(hx+9,hy+sy-8,len-8,4.5,2); ctx.fill();
    ctx.fillStyle=dark; ellipse(tipX,hy+sy,6,9.5); ctx.fill();
    const hg2=ctx.createRadialGradient(tipX-1,hy+sy-2,1,tipX,hy+sy,6);
    hg2.addColorStop(0,'#0c2006'); hg2.addColorStop(1,'#274d12');
    ctx.fillStyle=hg2; ellipse(tipX,hy+sy,3.4,6); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.55)'; ctx.lineWidth=1.3;
    ctx.beginPath(); ctx.arc(tipX,hy+sy,7.6,-2.2,-0.7); ctx.stroke();
    return tipX;
  };
  if(rep){ snout(-8.5,29); snout(8.5,29); } else snout(0,33);
  // jaw bump under snout
  ctx.fillStyle=body; ellipse(hx+8,hy+12,15,11); ctx.fill();
  const hg=ctx.createRadialGradient(hx-8,hy-10,4,hx,hy,25);
  hg.addColorStop(0,lite); hg.addColorStop(0.5,body); hg.addColorStop(1,dark);
  ctx.fillStyle=hg; circle(hx,hy,21); ctx.fill();
  ctx.strokeStyle=dark; ctx.lineWidth=2.9; circle(hx,hy,21); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,0.22)'; ctx.lineWidth=2; ctx.lineCap='round';
  ctx.beginPath(); ctx.arc(hx,hy,17.5,-2.5,-1.5); ctx.stroke();
  ctx.strokeStyle='rgba(10,40,4,0.42)'; ctx.lineWidth=2.4;
  ctx.beginPath(); ctx.arc(hx,hy,18,0.5,1.5); ctx.stroke();
  if(snow){
    const shard=(x,y,s,rot)=>{
      ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
      const g=ctx.createLinearGradient(0,-7*s,0,5*s);
      g.addColorStop(0,'#ffffff'); g.addColorStop(1,'#8fd3f5');
      ctx.fillStyle=g; ctx.strokeStyle='#5aa8d8'; ctx.lineWidth=1.2;
      ctx.beginPath(); ctx.moveTo(-4*s,4*s); ctx.lineTo(0,-7*s); ctx.lineTo(4*s,4*s);
      ctx.lineTo(0,1.5*s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    };
    shard(hx-12,hy-18,1,-0.25); shard(hx-3,hy-21,1.25,0.05); shard(hx+7,hy-19,0.9,0.3);
    ctx.fillStyle='rgba(255,255,255,0.75)';
    [[-15,-6],[13,-13],[-6,15],[15,6]].forEach(pt=>{ circle(hx+pt[0],hy+pt[1],1.6); ctx.fill(); });
    ctx.fillStyle='rgba(255,255,255,0.32)'; ellipse(hx+2,hy+14,12,6); ctx.fill();
  }
  // eye + brow
  ctx.fillStyle='#16280c'; ellipse(hx+5,hy-6,3.3,4.4); ctx.fill();
  ctx.fillStyle='#fff'; circle(hx+6.2,hy-7.8,1.15); ctx.fill();
  ctx.strokeStyle='#16280c'; ctx.lineCap='round';
  if(rep){ ctx.lineWidth=3.6;
    ctx.beginPath(); ctx.moveTo(hx-3,hy-16); ctx.lineTo(hx+12,hy-10.5); ctx.stroke();
  } else { ctx.lineWidth=2.7;
    ctx.beginPath(); ctx.moveTo(hx-1,hy-13.5); ctx.quadraticCurveTo(hx+5,hy-15.5,hx+11,hy-12.5); ctx.stroke(); }
}
function drawWallnut(p,t){
  const ratio=clamp(p.hp/p.maxHp,0,1), bx=p.x, by=p.baseY-33;
  ctx.lineJoin='round';
  const bodyPath=()=>{ ctx.beginPath();
    ctx.moveTo(bx,by-38); ctx.bezierCurveTo(bx+30,by-36,bx+32,by+10,bx+24,by+32);
    ctx.bezierCurveTo(bx+16,by+42,bx-16,by+42,bx-24,by+32);
    ctx.bezierCurveTo(bx-32,by+10,bx-30,by-36,bx,by-38); ctx.closePath(); };
  const g=ctx.createLinearGradient(bx-24,by-40,bx+26,by+44);
  g.addColorStop(0,'#e3bb84'); g.addColorStop(0.45,'#c69a5c'); g.addColorStop(0.8,'#9c743d'); g.addColorStop(1,'#7d5525');
  ctx.fillStyle=g; bodyPath(); ctx.fill();
  ctx.strokeStyle='#5d3f16'; ctx.lineWidth=3.2; bodyPath(); ctx.stroke();
  ctx.save(); bodyPath(); ctx.clip();
  ctx.fillStyle='rgba(255,244,205,0.5)'; ellipse(bx-14,by-24,10,6,-0.5); ctx.fill();
  ctx.fillStyle='rgba(120,82,38,0.3)';
  ctx.beginPath(); ctx.ellipse(bx+24,by+34,18,14,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='rgba(120,82,38,0.35)';
  [[-16,-12],[15,8],[-8,21],[18,-19],[-20,14],[6,-28]].forEach(pt=>{ ellipse(bx+pt[0],by+pt[1],4.2,2.7,0.4); ctx.fill(); });
  ctx.fillStyle='rgba(255,240,200,0.35)';
  [[-4,-30],[20,-4],[-14,26]].forEach(pt=>{ ellipse(bx+pt[0],by+pt[1],3,1.8,-0.4); ctx.fill(); });
  ctx.restore();
  // eyes look right; worried when hurt
  const lookX=2.4, lookY=ratio<0.66?1.4:-0.6;
  ctx.fillStyle='#fff'; ellipse(bx-8,by-16,7.2,8); ctx.fill(); ellipse(bx+10,by-17,8.2,8.8); ctx.fill();
  ctx.strokeStyle='rgba(90,60,25,0.65)'; ctx.lineWidth=1.5;
  ellipse(bx-8,by-16,7.2,8); ctx.stroke(); ellipse(bx+10,by-17,8.2,8.8); ctx.stroke();
  ctx.fillStyle='#241605'; circle(bx-8+lookX,by-16+lookY,3.1); ctx.fill(); circle(bx+10+lookX,by-17+lookY,3.5); ctx.fill();
  ctx.fillStyle='#fff'; circle(bx-9+lookX,by-17.5+lookY,1.1); ctx.fill(); circle(bx+9+lookX,by-18.5+lookY,1.2); ctx.fill();
  ctx.strokeStyle='#5e3f16'; ctx.lineWidth=2.1; ctx.lineCap='round';
  ctx.beginPath();
  if(ratio>0.66){ ctx.moveTo(bx-3,by+4); ctx.quadraticCurveTo(bx+1,by+10,bx+7,by+5); }
  else if(ratio>0.33){ ctx.moveTo(bx-5,by+9); ctx.lineTo(bx+7,by+9); }
  else { ctx.moveTo(bx-6,by+10); ctx.quadraticCurveTo(bx-2,by+5,bx+1,by+10);
    ctx.quadraticCurveTo(bx+4,by+14,bx+8,by+8); }
  ctx.stroke();
  if(ratio<0.85){ ctx.beginPath(); ctx.moveTo(bx-14,by-26); ctx.lineTo(bx-4,by-29);
    ctx.moveTo(bx+4,by-30); ctx.lineTo(bx+14,by-27); ctx.stroke(); }
  // cracks: dark core + light offset edge
  const crack=(pts)=>{
    for(const [col,w,dx,dy] of [['rgba(70,42,12,0.9)',2.3,0,0],['rgba(255,240,200,0.55)',1.1,1.2,-1.2]]){
      ctx.strokeStyle=col; ctx.lineWidth=w; ctx.lineJoin='round'; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(bx+pts[0][0]+dx,by+pts[0][1]+dy);
      for(let i=1;i<pts.length;i++) ctx.lineTo(bx+pts[i][0]+dx,by+pts[i][1]+dy);
      ctx.stroke();
    }
  };
  if(ratio<0.66) crack([[16,-26],[21,-14],[15,-3],[21,8],[17,17]]);
  if(ratio<0.33){ crack([[-15,-28],[-20,-15],[-13,-4],[-18,6]]);
    crack([[3,22],[9,30],[4,38]]);
    // X scar
    ctx.strokeStyle='rgba(255,255,240,0.85)'; ctx.lineWidth=4.5;
    ctx.beginPath(); ctx.moveTo(bx-14,by-31); ctx.lineTo(bx-2,by-19);
    ctx.moveTo(bx-2,by-31); ctx.lineTo(bx-14,by-19); ctx.stroke();
    ctx.fillStyle='rgba(110,70,30,0.5)'; ellipse(bx+18,by+26,7,4,0.4); ctx.fill();
  }
}
function drawPotatoMine(p,t){
  const bx=p.x, base=p.baseY;
  ctx.lineJoin='round';
  // dirt mound
  const mg=ctx.createRadialGradient(bx-8,base-16,4,bx,base-4,36);
  mg.addColorStop(0,'#75502a'); mg.addColorStop(0.6,'#5d3d20'); mg.addColorStop(1,'#40280e');
  ctx.fillStyle=mg;
  ctx.beginPath(); ctx.ellipse(bx,base-3,32,15.5,0,Math.PI,0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#40280e'; ctx.lineWidth=1.9; ctx.stroke();
  ctx.fillStyle='rgba(255,220,170,0.25)'; ellipse(bx-12,base-11,12,4,-0.2); ctx.fill();
  const pebble=(x,y,r,c1,c2)=>{ const g=ctx.createRadialGradient(x-r*0.3,y-r*0.4,1,x,y,r);
    g.addColorStop(0,c1); g.addColorStop(1,c2); ctx.fillStyle=g; circle(x,y,r); ctx.fill(); };
  pebble(bx-20,base-7,3.4,'#a8845c','#6e4a26'); pebble(bx+14,base-12,2.8,'#bd9a68','#7c5228');
  pebble(bx+22,base-5,2.2,'#9a7a4e','#5d3d20'); pebble(bx-4,base-15,2,'#c29a64','#7c5228');
  ctx.fillStyle='rgba(40,24,8,0.65)';
  [[-14,-5],[6,-8],[18,-9]].forEach(pt=>{ circle(bx+pt[0],base+pt[1],1.7); ctx.fill(); });
  ctx.strokeStyle='#54371a'; ctx.lineWidth=1.6; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(bx-24,base-6); ctx.quadraticCurveTo(bx-18,base-13,bx-12,base-14); ctx.stroke();
  if(!p.armed){
    const g=ctx.createRadialGradient(bx-5,base-20,3,bx,base-10,20);
    g.addColorStop(0,'#dcb27c'); g.addColorStop(1,'#a67c44');
    ctx.fillStyle=g;
    ctx.beginPath(); ctx.ellipse(bx,base-9,17.5,11.5,0,Math.PI,0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#7c5228'; ctx.lineWidth=1.7; ctx.stroke();
    ctx.fillStyle='rgba(110,70,30,0.5)'; ellipse(bx-8,base-13,4,2.2,-0.4); ctx.fill(); ellipse(bx+9,base-15,3,1.8,0.3); ctx.fill();
    ctx.strokeStyle='#3d2708'; ctx.lineWidth=2; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(bx-6,base-11,3.4,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx+7,base-11,3.4,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
    ctx.strokeStyle='rgba(61,39,8,0.7)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.arc(bx+1,base-6,3.6,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
  } else {
    const pop=clamp(p.popT/0.28,0,1), bounce=1+Math.sin(pop*Math.PI)*0.18;
    ctx.save(); ctx.translate(bx,base-8); ctx.scale(bounce,bounce);
    const hg=ctx.createRadialGradient(-7,-29,4,0,-22,27);
    hg.addColorStop(0,'#e8c68e'); hg.addColorStop(0.55,'#c99e62'); hg.addColorStop(1,'#9e743c');
    ctx.fillStyle=hg; ellipse(0,-24,19.5,17.5); ctx.fill();
    ctx.strokeStyle='#7c5228'; ctx.lineWidth=2.2; ellipse(0,-24,19.5,17.5); ctx.stroke();
    ctx.strokeStyle='rgba(255,244,205,0.6)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,-24,15.5,-2.4,-1.4); ctx.stroke();
    ctx.fillStyle='rgba(138,97,52,0.45)';
    ellipse(-11,-15,3.2,2,0.4); ctx.fill(); ellipse(12,-31,2.6,1.6,-0.3); ctx.fill(); ellipse(9,-18,2.2,1.4,0.2); ctx.fill();
    ctx.fillStyle='rgba(255,240,200,0.4)'; ellipse(-9,-33,3.4,1.8,-0.5); ctx.fill();
    ctx.fillStyle='#fff'; circle(-6,-26,4.7); ctx.fill(); circle(7,-26,4.7); ctx.fill();
    ctx.strokeStyle='rgba(90,60,25,0.5)'; ctx.lineWidth=1.1;
    circle(-6,-26,4.7); ctx.stroke(); circle(7,-26,4.7); ctx.stroke();
    ctx.fillStyle='#241605'; circle(-4.2,-26.5,2.3); ctx.fill(); circle(8.8,-26.5,2.3); ctx.fill();
    ctx.fillStyle='#fff'; circle(-5,-27.6,0.8); ctx.fill(); circle(8,-27.6,0.8); ctx.fill();
    ctx.strokeStyle='#5e3f16'; ctx.lineWidth=1.9; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(1,-19,4.2,0.12*Math.PI,0.88*Math.PI); ctx.stroke();
    ctx.restore();
  }
  // antenna + blinking light
  const blink=Math.sin(t*(p.armed?11:3.5)+p.phase)>0;
  const topY=p.armed?base-56:base-27;
  const bulbX=bx+5, bulbY=topY-2;
  ctx.strokeStyle='#3c3c3c'; ctx.lineWidth=3; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(bx+3,p.armed?base-36:base-14);
  ctx.quadraticCurveTo(bx+10,(topY+base)/2,bulbX,bulbY+4); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=1.2;
  ctx.beginPath(); ctx.moveTo(bx+2,p.armed?base-34:base-13);
  ctx.quadraticCurveTo(bx+8,(topY+base)/2,bulbX-1,bulbY+5); ctx.stroke();
  ctx.fillStyle='#555b62'; rr(bulbX-3.5,bulbY+3,7,5,2); ctx.fill();
  if(p.armed&&blink){ const gl=ctx.createRadialGradient(bulbX,bulbY,2,bulbX,bulbY,17);
    gl.addColorStop(0,'rgba(255,80,60,0.55)'); gl.addColorStop(1,'rgba(255,80,60,0)');
    ctx.fillStyle=gl; circle(bulbX,bulbY,17); ctx.fill(); }
  const bg2=ctx.createRadialGradient(bulbX-2,bulbY-2,1,bulbX,bulbY,6);
  bg2.addColorStop(0,blink?'#ffb0a0':'#c06a5e'); bg2.addColorStop(0.5,blink?'#ff4a3d':'#a03a30'); bg2.addColorStop(1,blink?'#b02018':'#6e2018');
  ctx.fillStyle=bg2; circle(bulbX,bulbY,5.2); ctx.fill();
  ctx.strokeStyle='#5d1610'; ctx.lineWidth=1.3; circle(bulbX,bulbY,5.2); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.85)'; circle(bulbX-1.8,bulbY-2,1.5); ctx.fill();
}
function drawCherryBomb(p,t){
  const grow=0.65+clamp(1-p.fuse/1.0,0,1)*0.55;
  const shx=Math.sin(t*47)*1.6, shy=Math.cos(t*39)*1.4;
  leafAt(p.x-18,p.baseY-2,-0.35,0.85); leafAt(p.x+18,p.baseY-2,Math.PI+0.35,0.8);
  ctx.save(); ctx.translate(p.x+shx,p.baseY-26+shy); ctx.scale(grow,grow); ctx.lineJoin='round';
  const cherry=(cx,cy,r)=>{
    const g=ctx.createRadialGradient(cx-r*0.38,cy-r*0.42,r*0.15,cx,cy,r*1.05);
    g.addColorStop(0,'#ff9a7a'); g.addColorStop(0.35,'#f0321c'); g.addColorStop(0.75,'#c41408'); g.addColorStop(1,'#8f0d04');
    ctx.fillStyle=g; circle(cx,cy,r); ctx.fill();
    ctx.strokeStyle='#6e0802'; ctx.lineWidth=1.9; circle(cx,cy,r); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.85)'; ellipse(cx-r*0.36,cy-r*0.42,r*0.3,r*0.17,-0.55); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.95)'; circle(cx-r*0.42,cy-r*0.5,r*0.09); ctx.fill();
    ctx.strokeStyle='rgba(110,8,2,0.5)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.arc(cx,cy,r*0.82,0.35*Math.PI,0.85*Math.PI); ctx.stroke();
    // furious face
    ctx.strokeStyle='#2b0300'; ctx.lineWidth=2.6; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(cx-r*0.52,cy-r*0.4); ctx.lineTo(cx-r*0.06,cy-r*0.16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx+r*0.52,cy-r*0.4); ctx.lineTo(cx+r*0.06,cy-r*0.16); ctx.stroke();
    ctx.fillStyle='#1c0200';
    circle(cx-r*0.27,cy-r*0.01,r*0.12); ctx.fill(); circle(cx+r*0.27,cy-r*0.01,r*0.12); ctx.fill();
    ctx.fillStyle='#fff';
    circle(cx-r*0.3,cy-r*0.05,r*0.045); ctx.fill(); circle(cx+r*0.24,cy-r*0.05,r*0.045); ctx.fill();
    // gritted teeth
    ctx.fillStyle='#f7ead2'; ctx.strokeStyle='#2b0300'; ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(cx-r*0.34,cy+r*0.36);
    for(let i=0;i<4;i++){ const tx=cx-r*0.34+i*(r*0.17); ctx.lineTo(tx+r*0.085,cy+r*0.55); ctx.lineTo(tx+r*0.17,cy+r*0.36); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx-r*0.34,cy+r*0.46); ctx.lineTo(cx+r*0.34,cy+r*0.46); ctx.stroke();
  };
  cherry(-15,4,19); cherry(16,8,22);
  ctx.strokeStyle='#5d3d16'; ctx.lineWidth=3.8; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(-11,-11); ctx.quadraticCurveTo(-3,-24,4,-30); ctx.stroke();
  ctx.strokeStyle='#7a5220'; ctx.lineWidth=2.2;
  ctx.beginPath(); ctx.moveTo(12,-9); ctx.quadraticCurveTo(8,-21,4,-30); ctx.stroke();
  leafAt(9,-32,-0.5,0.72);
  ctx.restore();
}
function drawChomper(p,t){
  const chewing=p.chewT>0, bite=p.biteT;
  const lunge=bite*16;
  const hx=p.x+8+lunge, hy=p.baseY-52;
  stemAndLeaves(p.x,p.baseY,hy+22,Math.sin(t*2+p.phase)*2);
  ctx.save(); ctx.translate(hx,hy); ctx.lineJoin='round';
  const pulse=chewing?1+Math.sin(t*9)*0.045:1;
  ctx.scale(pulse,pulse);
  ctx.rotate(chewing?Math.sin(t*9)*0.04:-0.06+bite*0.1);
  // head body
  const g=ctx.createRadialGradient(-12,-16,6,0,0,42);
  g.addColorStop(0,'#a96bc0'); g.addColorStop(0.5,'#843f96'); g.addColorStop(0.85,'#5d2a6b'); g.addColorStop(1,'#482254');
  ctx.fillStyle=g; ellipse(0,0,35,29,0.15); ctx.fill();
  ctx.strokeStyle='#33184a'; ctx.lineWidth=3.2; ellipse(0,0,35,29,0.15); ctx.stroke();
  ctx.strokeStyle='rgba(255,220,255,0.5)'; ctx.lineWidth=2.2;
  ctx.beginPath(); ctx.arc(0,0,30,-2.5,-1.6); ctx.stroke();
  // purple spots
  ctx.fillStyle='rgba(255,210,255,0.4)';
  [[-22,-6,3.4],[-13,13,2.6],[4,-24,2.2],[-27,6,2]].forEach(pt=>{ circle(pt[0],pt[1],pt[2]); ctx.fill(); });
  ctx.fillStyle='rgba(70,25,90,0.35)';
  [[-6,20,3],[16,22,2.4],[-20,16,2]].forEach(pt=>{ circle(pt[0],pt[1],pt[2]); ctx.fill(); });
  // back spikes
  const spike=(x,y,s,rot)=>{
    ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
    const sg=ctx.createLinearGradient(-4*s,0,4*s,0);
    sg.addColorStop(0,'#ffffff'); sg.addColorStop(0.6,'#f2e8ff'); sg.addColorStop(1,'#c9b8e8');
    ctx.fillStyle=sg; ctx.strokeStyle='#8a7aa8'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(-5*s,4*s); ctx.lineTo(0,-8*s); ctx.lineTo(5*s,4*s);
    ctx.quadraticCurveTo(0,1*s,-5*s,4*s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  };
  spike(-26,-15,1,0.5); spike(-17,-24,1.25,0.18); spike(-5,-28,1.35,-0.05); spike(7,-27,1.2,-0.3); spike(18,-23,0.95,-0.55);
  // mouth interior + tongue
  if(chewing){
    ctx.fillStyle='#8a3d99'; ellipse(15,9,21,13.5,0.2); ctx.fill();
    ctx.strokeStyle='#452056'; ctx.lineWidth=2.2; ellipse(15,9,21,13.5,0.2); ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.75)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(4,4); ctx.lineTo(10,8); ctx.lineTo(16,4); ctx.lineTo(22,9); ctx.lineTo(28,5); ctx.stroke();
    ctx.strokeStyle='#4e2560'; ctx.lineWidth=2.6; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(14,5,12,0.12*Math.PI,0.78*Math.PI); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.9)'; circle(10,-17,5.2); ctx.fill(); circle(23,-14,4.4); ctx.fill();
    ctx.strokeStyle='#241033'; ctx.lineWidth=2.4;
    ctx.beginPath(); ctx.arc(10,-16,2.6,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(23,-13,2.2,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
  } else {
    const open=0.75+bite*0.45;
    const mg2=ctx.createLinearGradient(0,-8,0,16);
    mg2.addColorStop(0,'#4a0a18'); mg2.addColorStop(1,'#7a1830');
    ctx.fillStyle=mg2;
    ctx.beginPath();
    ctx.moveTo(1,-5);
    ctx.quadraticCurveTo(38,-7*open-2,41,4);
    ctx.quadraticCurveTo(31,15*open,5,13);
    ctx.closePath(); ctx.fill();
    // tongue
    ctx.fillStyle='#e0688a';
    ctx.beginPath(); ctx.ellipse(20,10*open-1,13.5,4.6*open,0.12,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='rgba(255,200,215,0.7)'; ellipse(17,9*open-2.4,7,2,0.1); ctx.fill();
    // teeth: upper fangs down, lower up
    const tooth=(x,y,h,down,big)=>{
      const tg=ctx.createLinearGradient(x,down?y:y-h,x,down?y+h:y);
      tg.addColorStop(0,'#ffffff'); tg.addColorStop(1,'#d9d2c2');
      ctx.fillStyle=tg; ctx.strokeStyle='#a89a80'; ctx.lineWidth=0.9;
      ctx.beginPath();
      if(down){ ctx.moveTo(x-3.6,y); ctx.lineTo(x+0.6,y+h); ctx.lineTo(x+3.6,y); }
      else { ctx.moveTo(x-3.4,y); ctx.lineTo(x-0.4,y-h); ctx.lineTo(x+3.4,y); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if(big){ ctx.fillStyle='rgba(255,255,255,0.8)'; circle(x-0.8,y+(down?h*0.35:-h*0.4),1); ctx.fill(); }
    };
    tooth(13,-3.5,7.5,true); tooth(24,-2.5,9,true,true); tooth(34,0.5,7,true);
    tooth(15,11.5*open,6.5,false); tooth(26,10.5*open,7.5,false,true);
    // lips outline
    ctx.strokeStyle='#452056'; ctx.lineWidth=2.4; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(1,-5); ctx.quadraticCurveTo(38,-7*open-2,41,4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5,13); ctx.quadraticCurveTo(31,15*open,41,4); ctx.stroke();
    // eyes
    ctx.fillStyle='#fff'; circle(8,-17,5.4); ctx.fill(); circle(21,-14,4.6); ctx.fill();
    ctx.strokeStyle='rgba(60,30,80,0.75)'; ctx.lineWidth=1.3;
    circle(8,-17,5.4); ctx.stroke(); circle(21,-14,4.6); ctx.stroke();
    ctx.fillStyle='#241033'; circle(10.6,-17,2.5); ctx.fill(); circle(23.2,-14,2.1); ctx.fill();
    ctx.fillStyle='#fff'; circle(9.7,-18,0.9); ctx.fill(); circle(22.4,-15,0.8); ctx.fill();
    // nostrils on snout top
    ctx.fillStyle='rgba(50,15,70,0.7)';
    circle(31,-9,1.3); ctx.fill(); circle(36,-5,1.1); ctx.fill();
  }
  ctx.restore();
}
function drawTorchwood(p,t){
  const x=p.x, base=p.baseY;
  leafAt(x-15,base-2,-0.42,0.95); leafAt(x+15,base-2,Math.PI+0.42,0.9);
  ctx.lineJoin='round';
  const g=ctx.createLinearGradient(x-17,0,x+17,0);
  g.addColorStop(0,'#6e4a26'); g.addColorStop(0.3,'#a8743f'); g.addColorStop(0.55,'#bd8d55'); g.addColorStop(1,'#5d3d20');
  ctx.fillStyle=g;
  ctx.beginPath();
  ctx.moveTo(x-16,base); ctx.lineTo(x-12.5,base-40);
  ctx.quadraticCurveTo(x,base-49,x+12.5,base-40); ctx.lineTo(x+16,base);
  ctx.quadraticCurveTo(x,base+4,x-16,base);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#3f2a0e'; ctx.lineWidth=2.2; ctx.stroke();
  // bark furrows + light streaks
  ctx.lineCap='round';
  [-10,-4,3,9].forEach((off,i)=>{
    ctx.strokeStyle='rgba(58,38,14,0.6)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(x+off,base-5);
    ctx.quadraticCurveTo(x+off*0.8+((i%2)?1.5:-1.5),(base-22),x+off*0.85,base-37); ctx.stroke();
    ctx.strokeStyle='rgba(230,195,140,0.5)'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(x+off+2,base-6); ctx.lineTo(x+off*0.85+2,base-35); ctx.stroke();
  });
  // knot
  ctx.strokeStyle='rgba(58,38,14,0.75)'; ctx.lineWidth=1.6;
  ellipse(x+7,base-19,3.4,4.4); ctx.stroke();
  ellipse(x+7,base-19,1.7,2.2); ctx.stroke();
  // charred top
  ctx.fillStyle='#2e2013';
  ellipse(x,base-42,12.5,5.2); ctx.fill();
  ctx.strokeStyle='#17100a'; ctx.lineWidth=1.4; ellipse(x,base-42,12.5,5.2); ctx.stroke();
  ctx.strokeStyle='rgba(255,130,40,0.85)'; ctx.lineWidth=1.3;
  ctx.beginPath(); ctx.moveTo(x-8,base-42); ctx.lineTo(x-3,base-44); ctx.lineTo(x+2,base-41);
  ctx.moveTo(x+4,base-43); ctx.lineTo(x+9,base-42); ctx.stroke();
  ctx.fillStyle='rgba(255,210,150,0.8)'; ellipse(x-3,base-44,5,1.8); ctx.fill();
  // stern carved face
  ctx.fillStyle='#241605';
  ellipse(x-6,base-27,2.9,4.2); ctx.fill(); ellipse(x+6,base-27,2.9,4.2); ctx.fill();
  ctx.fillStyle='rgba(255,170,80,0.85)'; circle(x-6,base-28,1); ctx.fill(); circle(x+6,base-28,1); ctx.fill();
  ctx.strokeStyle='#241605'; ctx.lineWidth=2.4; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x-10,base-34); ctx.lineTo(x-3,base-32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x+10,base-34); ctx.lineTo(x+3,base-32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x-6,base-14);
  ctx.quadraticCurveTo(x-2,base-10.5,x+2,base-14); ctx.quadraticCurveTo(x+5,base-17,x+8,base-13); ctx.stroke();
  // flames (layered teardrops, flickering)
  const fl=Math.sin(t*13+p.phase)*0.1+Math.sin(t*23+p.phase)*0.05;
  ctx.save(); ctx.translate(x,base-45); ctx.rotate(fl);
  const glow=ctx.createRadialGradient(0,-10,2,0,-10,34);
  glow.addColorStop(0,'rgba(255,190,90,0.45)'); glow.addColorStop(1,'rgba(255,150,50,0)');
  ctx.fillStyle=glow; circle(0,-10,34); ctx.fill();
  const flame=(w,h,c1,c2,ox,ph)=>{
    const fh=h*(1+Math.sin(t*11+ph)*0.14);
    const fg=ctx.createLinearGradient(0,0,0,-fh);
    fg.addColorStop(0,c1); fg.addColorStop(1,c2);
    ctx.fillStyle=fg;
    ctx.beginPath();
    ctx.moveTo(ox-w,1);
    ctx.bezierCurveTo(ox-w*0.9,-fh*0.4,ox-w*0.25,-fh*0.72,ox+Math.sin(t*9+ph)*2.5,-fh);
    ctx.bezierCurveTo(ox+w*0.55,-fh*0.62,ox+w*0.9,-fh*0.3,ox+w,1);
    ctx.quadraticCurveTo(ox,-2.5,ox-w,1);
    ctx.fill();
  };
  flame(11,27,'#e85d10','#ff8a2e',0,0);
  flame(7.5,20,'#ffa02e','#ffd94d',-1,2);
  flame(4,13,'#ffd94d','#fff3b0',0,4);
  flame(5.5,14,'#ff7a2e','#ffb52e',-10,1.2);
  flame(5.5,13,'#ff7a2e','#ffb52e',10,3.1);
  ctx.restore();
  // rising embers (deterministic)
  ctx.fillStyle='rgba(255,170,70,0.9)';
  for(let i=0;i<3;i++){
    const cyc=((t*0.55+p.phase+i*0.37)%1);
    circle(x-8+i*8+Math.sin(t*3+i)*2, base-52-cyc*26, 1.8-cyc*0.9); ctx.fill();
  }
}
function drawCabbagePult(p,t){
  const x=p.x, base=p.baseY;
  const rec=p.recoil*4;
  ctx.lineJoin='round';
  // saucer + pot
  ctx.fillStyle='#8a4a2e'; ellipse(x,base+1,21,5); ctx.fill();
  ctx.strokeStyle='#5d2f1a'; ctx.lineWidth=1.4; ellipse(x,base+1,21,5); ctx.stroke();
  const g=ctx.createLinearGradient(x-19,0,x+19,0);
  g.addColorStop(0,'#a04d2f'); g.addColorStop(0.35,'#d17f57'); g.addColorStop(0.65,'#c9714a'); g.addColorStop(1,'#8f4526');
  ctx.fillStyle=g;
  ctx.beginPath(); ctx.moveTo(x-15,base-25); ctx.lineTo(x+15,base-25); ctx.lineTo(x+11.5,base-1); ctx.lineTo(x-11.5,base-1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#5d2f1a'; ctx.lineWidth=2; ctx.stroke();
  ctx.strokeStyle='rgba(255,220,190,0.5)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(x-10,base-22); ctx.lineTo(x-8,base-4); ctx.stroke();
  ctx.strokeStyle='rgba(90,40,20,0.5)'; ctx.lineWidth=1.4;
  ctx.beginPath(); ctx.moveTo(x+6,base-20); ctx.lineTo(x+4,base-8); ctx.lineTo(x+7,base-3); ctx.stroke();
  // rim + soil
  ctx.fillStyle='#e09a6d'; rr(x-19,base-32,38,9.5,4.5); ctx.fill();
  ctx.strokeStyle='#6e3520'; ctx.lineWidth=1.9; rr(x-19,base-32,38,9.5,4.5); ctx.stroke();
  ctx.fillStyle='rgba(255,235,205,0.6)'; rr(x-16,base-31,32,3.4,2); ctx.fill();
  ctx.fillStyle='#4a3220'; ellipse(x,base-27,15,4.5); ctx.fill();
  ctx.fillStyle='rgba(140,100,60,0.8)';
  circle(x-8,base-28,1.7); ctx.fill(); circle(x+7,base-27,1.5); ctx.fill(); circle(x+1,base-29,1.3); ctx.fill();
  leafAt(x-14,base-33,-0.95,0.8); leafAt(x+14,base-33,Math.PI+0.95,0.8);
  // cabbage head with layered leaves
  const hx=x-rec, hy=base-45+Math.sin(t*2.4+p.phase)*1.4;
  const cg=ctx.createRadialGradient(hx-7,hy-9,3,hx,hy,21);
  cg.addColorStop(0,'#cdf3a4'); cg.addColorStop(0.55,'#92d855'); cg.addColorStop(1,'#579c2f');
  ctx.fillStyle=cg; circle(hx,hy,18.5); ctx.fill();
  ctx.strokeStyle='#356d16'; ctx.lineWidth=2; circle(hx,hy,18.5); ctx.stroke();
  ctx.strokeStyle='rgba(53,109,22,0.65)'; ctx.lineWidth=1.7; ctx.lineCap='round';
  ctx.beginPath(); ctx.arc(hx,hy,12.5,0.25*Math.PI,1.15*Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx,hy,12.5,1.3*Math.PI,2.15*Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx,hy,7.5,0.9*Math.PI,1.9*Math.PI); ctx.stroke();
  ctx.strokeStyle='rgba(220,255,180,0.55)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.arc(hx,hy,15,-2.4,-1.7); ctx.stroke();
  ctx.strokeStyle='rgba(53,109,22,0.5)';
  ctx.beginPath(); ctx.moveTo(hx-12,hy+5); ctx.quadraticCurveTo(hx,hy+11,hx+12,hy+5); ctx.stroke();
  ctx.fillStyle='#1e3d10'; ellipse(hx+4,hy-3,2.7,3.6); ctx.fill();
  ctx.fillStyle='#fff'; circle(hx+5,hy-4.5,1); ctx.fill();
  ctx.strokeStyle='#1e3d10'; ctx.lineWidth=1.7;
  ctx.beginPath(); ctx.arc(hx+3,hy+1,4,0.15*Math.PI,0.8*Math.PI); ctx.stroke();
  ctx.fillStyle='rgba(255,140,110,0.5)'; ellipse(hx+10,hy+4,3,2); ctx.fill();
}
function drawSquashPlant(p,t){
  const x=p.x+(p.jumpDX||0), base=p.baseY-(p.jumpH||0);
  const rock=p.jumping?0:Math.sin(t*2.2+p.phase)*0.05;
  ctx.save(); ctx.translate(x,base); ctx.rotate(rock); ctx.lineJoin='round';
  leafAt(-15,-2,-0.42,0.88); leafAt(15,-2,Math.PI+0.42,0.82);
  // lobed body: side lobes darker, centre lobe light
  const lobe=(cx,rx,c1,c2)=>{
    const g=ctx.createLinearGradient(cx-rx,0,cx+rx,0);
    g.addColorStop(0,c1); g.addColorStop(0.5,c2); g.addColorStop(1,c1);
    ctx.fillStyle=g;
    ctx.beginPath(); ctx.ellipse(cx,-19,rx,20,0,0,Math.PI*2); ctx.fill();
  };
  lobe(-11,11,'#d97c14','#f08c1e'); lobe(11,11,'#d97c14','#f08c1e');
  const cg=ctx.createRadialGradient(-7,-30,5,0,-18,32);
  cg.addColorStop(0,'#ffc04d'); cg.addColorStop(0.55,'#f79c22'); cg.addColorStop(1,'#d97c14');
  ctx.fillStyle=cg; ellipse(0,-19,14.5,20.5); ctx.fill();
  // outer outline follows lobes
  ctx.strokeStyle='#5d3404'; ctx.lineWidth=2.8;
  ctx.beginPath();
  ctx.moveTo(0,-39);
  ctx.bezierCurveTo(13,-38,23,-29,22,-16);
  ctx.bezierCurveTo(21,-5,13,3,0,3);
  ctx.bezierCurveTo(-13,3,-21,-5,-22,-16);
  ctx.bezierCurveTo(-23,-29,-13,-38,0,-39);
  ctx.closePath(); ctx.stroke();
  // grooves + highlights
  ctx.strokeStyle='rgba(150,80,8,0.55)'; ctx.lineWidth=1.7;
  [-10.5,-4.5,4.5,10.5].forEach(off=>{
    ctx.beginPath(); ctx.moveTo(off*0.45,-36);
    ctx.quadraticCurveTo(off,-19,off*0.75,-4); ctx.stroke(); });
  ctx.strokeStyle='rgba(255,225,150,0.65)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(-7,-33); ctx.quadraticCurveTo(-11,-19,-7,-7); ctx.stroke();
  // curled stem with ridges
  ctx.strokeStyle='#55681e'; ctx.lineCap='round'; ctx.lineWidth=5.4;
  ctx.beginPath(); ctx.moveTo(0,-37); ctx.quadraticCurveTo(5,-47,13,-43); ctx.stroke();
  ctx.strokeStyle='#7d9a35'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(0,-37); ctx.quadraticCurveTo(5,-46,12,-42.5); ctx.stroke();
  ctx.strokeStyle='rgba(50,70,15,0.6)'; ctx.lineWidth=1.2;
  ctx.beginPath(); ctx.moveTo(3,-41); ctx.lineTo(5,-44); ctx.moveTo(7,-43.5); ctx.lineTo(9,-45.5); ctx.stroke();
  // face tracks threat
  const lx=p.lookDir*2.4;
  ctx.fillStyle='#fff'; circle(-8,-24,5.6); ctx.fill(); circle(8,-24,5.6); ctx.fill();
  ctx.strokeStyle='rgba(120,60,10,0.65)'; ctx.lineWidth=1.3;
  circle(-8,-24,5.6); ctx.stroke(); circle(8,-24,5.6); ctx.stroke();
  ctx.fillStyle='#2b1503'; circle(-8+lx,-24,2.6); ctx.fill(); circle(8+lx,-24,2.6); ctx.fill();
  ctx.fillStyle='#fff'; circle(-9+lx,-25.2,0.9); ctx.fill(); circle(7+lx,-25.2,0.9); ctx.fill();
  ctx.strokeStyle='#7a4206'; ctx.lineWidth=2.2; ctx.lineCap='round';
  ctx.beginPath();
  if(p.jumping){ ctx.moveTo(-13,-31); ctx.lineTo(-4,-29); ctx.moveTo(13,-31); ctx.lineTo(4,-29);
    ctx.stroke();
    ctx.fillStyle='#7a2c08'; ellipse(0,-10,4.6,5.4); ctx.fill();
    ctx.fillStyle='#e88a5a'; ellipse(0,-8.4,2.8,3); ctx.fill();
  } else {
    ctx.moveTo(-4,-12.5); ctx.quadraticCurveTo(0,-9.5,4,-12.5); ctx.stroke();
  }
  ctx.restore();
}
function drawPlantFigure(p,t){
  const jx=p.hitT>0?Math.sin(t*55+p.phase)*1.6:0;
  ctx.save(); ctx.translate(jx,0);
  switch(p.type){
    case 'sunflower': drawSunflower(p,t); break;
    case 'peashooter': drawPeaPlant(p,t,'pea'); break;
    case 'snowpea': drawPeaPlant(p,t,'snow'); break;
    case 'repeater': drawPeaPlant(p,t,'repeater'); break;
    case 'wallnut': drawWallnut(p,t); break;
    case 'potatomine': drawPotatoMine(p,t); break;
    case 'cherrybomb': drawCherryBomb(p,t); break;
    case 'chomper': drawChomper(p,t); break;
    case 'torchwood': drawTorchwood(p,t); break;
    case 'cabbagepult': drawCabbagePult(p,t); break;
    case 'squash': drawSquashPlant(p,t); break;
  }
  ctx.restore();
}


function drawBrainIcon(x,y,s){
  ctx.save(); ctx.translate(x,y); ctx.scale(s,s); ctx.lineJoin='round';
  const g=ctx.createLinearGradient(-9,-9,9,9);
  g.addColorStop(0,'#f9b3c4'); g.addColorStop(0.45,'#f0839f'); g.addColorStop(0.8,'#dd547c'); g.addColorStop(1,'#bd3f63');
  ctx.fillStyle=g;
  ctx.beginPath();
  ctx.moveTo(0,-9);
  ctx.bezierCurveTo(4,-11,8,-8,8,-4);
  ctx.bezierCurveTo(11,-2,10,3,7,5);
  ctx.bezierCurveTo(8,9,3,11,-1,10);
  ctx.bezierCurveTo(-5,12,-9,9,-8,5);
  ctx.bezierCurveTo(-11,2,-10,-3,-7,-5);
  ctx.bezierCurveTo(-7,-9,-3,-10,0,-9);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#9c2f52'; ctx.lineWidth=1.5; ctx.stroke();
  ctx.strokeStyle='rgba(160,45,80,0.75)'; ctx.lineWidth=1.3; ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(0,-8); ctx.quadraticCurveTo(1,-2,0,4); ctx.quadraticCurveTo(-1,7,0,9); ctx.stroke();
  ctx.beginPath(); ctx.arc(-4,-4,2.6,0.2*Math.PI,1.5*Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(4.5,-3,2.2,Math.PI*0.9,Math.PI*2.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(-3.5,4.5,2.4,Math.PI*1.1,Math.PI*2.3); ctx.stroke();
  ctx.beginPath(); ctx.arc(4,4,2,Math.PI*0.2,Math.PI*1.5); ctx.stroke();
  ctx.strokeStyle='rgba(255,230,240,0.75)'; ctx.lineWidth=1.4;
  ctx.beginPath(); ctx.arc(-4,-4,2.6,Math.PI*1.15,Math.PI*1.7); ctx.stroke();
  ctx.beginPath(); ctx.arc(4.5,-3,2.2,Math.PI*1.6,Math.PI*2.05); ctx.stroke();
  ctx.restore();
}
function zombiePalette(z,slowed){
  const skin=slowed?'#9db9d4':'#9db38b';
  const skinL=slowed?'#c2ddef':'#b3c49e', skinD=slowed?'#7ba7c4':'#6f8560';
  switch(z.type){
    case 'pole': return {skin,skinL,skinD,coat:slowed?'#5d74d8':'#3b4cc0',coatL:slowed?'#7d92e8':'#5a6cd4',coatD:'#2b388f',pants:'#26307a',shirt:'#dfe6ff',tie:'#c1272d'};
    case 'football': return {skin,skinL,skinD,coat:slowed?'#cf8574':'#c23b22',coatL:slowed?'#dd9a89':'#d8502f',coatD:'#8f2a16',pants:'#e6dfcd',shirt:'#f2eee2',tie:'#7a1f10'};
    case 'newspaper': return {skin,skinL,skinD,coat:slowed?'#8a93a5':'#6b5a49',coatL:slowed?'#a5adbc':'#83725c',coatD:'#4d4030',pants:'#5b4a3a',shirt:'#ddd6c4',tie:'#222222'};
    case 'imp': return {skin,skinL,skinD,coat:slowed?'#7d8aa0':'#5f4a33',coatL:slowed?'#95a5b8':'#75604a',coatD:'#46351f',pants:'#4a3a28',shirt:'#cbc2ae',tie:'#8f2a22'};
    default: return {skin,skinL,skinD,coat:slowed?'#6d7a90':'#5f4230',coatL:slowed?'#8494ab':'#75543c',coatD:slowed?'#54627a':'#47301f',pants:slowed?'#5d646f':'#4a3a2e',shirt:'#ddd6c4',tie:'#b02a30'};
  }
}
function taperedLimb(x1,y1,w1,x2,y2,w2,col,out){
  const dx=x2-x1, dy=y2-y1, L=Math.hypot(dx,dy)||1;
  const px=-dy/L*w1/2, py=dx/L*w1/2, qx=-dy/L*w2/2, qy=dx/L*w2/2;
  ctx.beginPath();
  ctx.moveTo(x1+px,y1+py); ctx.lineTo(x2+qx,y2+qy); ctx.lineTo(x2-qx,y2-qy); ctx.lineTo(x1-px,y1-py);
  ctx.closePath();
  ctx.fillStyle=col; ctx.fill();
  if(out){ ctx.strokeStyle=out; ctx.lineWidth=2.3; ctx.lineJoin='round'; ctx.stroke(); }
}
function zombieHandAt(x,y,s,skin,skinD,grab){
  ctx.lineCap='round';
  // fingers (dark outline pass, then skin pass)
  const fingers=[[-9,2,-1.5],[-9,7,0],[-7,11.5,1],[-3.5,14,2]];
  for(const pass of [0,1]){
    ctx.strokeStyle=pass?skin:skinD; ctx.lineWidth=(pass?3.4:5.4)*s;
    ctx.beginPath();
    for(const f of fingers){
      const curl=grab?Math.sin(grab+f[2])*1.6:0;
      ctx.moveTo(x+f[0]*s*0.5,y+f[1]*s*0.4);
      ctx.quadraticCurveTo(x+f[0]*s*0.85,y+f[1]*s*0.8+curl,x+f[0]*s,y+f[1]*s+curl*1.6);
    }
    ctx.moveTo(x+2*s,y+4*s); ctx.quadraticCurveTo(x-2*s,y+9*s,x-4*s,y+12*s);
    ctx.stroke();
  }
  ctx.fillStyle=skin; ellipse(x,y,6.2*s,5.4*s); ctx.fill();
  ctx.strokeStyle=skinD; ctx.lineWidth=1.4*s; ellipse(x,y,6.2*s,5.4*s); ctx.stroke();
  ctx.fillStyle='rgba(255,255,240,0.14)'; ellipse(x-2*s,y-2.4*s,3*s,1.7*s,-0.5); ctx.fill();
}
function drawZombieFigure(z,fx,fy,jumpY){
  fy+=jumpY||0;
  const scF=z.scaleF||1;
  ctx.save();
  if(scF!==1){ ctx.translate(fx,fy); ctx.scale(scF,scF); ctx.translate(-fx,-fy); }
  if(z.type==='gargantuar'){ drawGargantuarFigure(z,fx,fy); ctx.restore(); return; }
  const slowed=z.slowed>0&&z.state!=='dying';
  const pal=zombiePalette(z,slowed);
  const eating=z.eating&&z.state==='walk';
  const enraged=!!z.enraged;
  const ph=z.animT;
  const legSwing=eating?0:Math.sin(ph)*(z.type==='pole'&&!z.vaulted?13:10);
  const hipY=fy-38, bobY=eating?0:Math.abs(Math.sin(ph))*2;
  const shY=fy-68+bobY;
  ctx.lineCap='round'; ctx.lineJoin='round';
  const shoe=(x,y)=>{
    ctx.fillStyle='#33241a';
    ctx.beginPath();
    ctx.moveTo(x+6,y-6); ctx.lineTo(x-11,y-2.5);
    ctx.quadraticCurveTo(x-13,y+0.5,x-9,y+1.2);
    ctx.lineTo(x+6,y+1); ctx.quadraticCurveTo(x+8,y-2,x+6,y-6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#17100a'; ctx.lineWidth=1.2; ctx.stroke();
    ctx.fillStyle='#6e5138'; ctx.fillRect(x-11,y-0.5,17,2);
  };
  const leg=(hipX,footX,footY,colThigh,colShin,w)=>{
    const kneeX=(hipX+footX)/2-5, kneeY=hipY+19;
    taperedLimb(hipX,hipY,w,hipX+ (footX-hipX)*0.15,hipY+3,w,colThigh,pal.coatD);
    taperedLimb(hipX,hipY+2,w-1,kneeX,kneeY,w-3,colThigh,'rgba(40,30,20,0.55)');
    taperedLimb(kneeX,kneeY,w-3,footX,footY-5,w-5,colShin,'rgba(40,30,20,0.55)');
    // knee shade
    ctx.fillStyle='rgba(0,0,0,0.16)'; circle(kneeX-2,kneeY,2.6); ctx.fill();
    shoe(footX,footY);
  };
  const shorts=z.type==='pole';
  const pantsC=pal.pants;
  // far leg (darker)
  if(z.type==='pole'&&z.state==='vault'){
    leg(fx-6,fx-16,fy-14,pal.coat,pal.skin,11); leg(fx+6,fx+14,fy-6,pal.coat,pal.skin,11);
  } else {
    leg(fx-6,fx-9+legSwing,fy-1,pantsC,pantsC,11.5);
    leg(fx+7,fx+8-legSwing,fy-1,shorts?pal.coat:pantsC,shorts?pal.skin:pantsC,12);
    if(z.type==='football'){
      ctx.strokeStyle='#c23b22'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(fx+8-legSwing+3,fy-30); ctx.lineTo(fx+4-legSwing,fy-8); ctx.stroke();
    }
  }
  // pole-vault pole (behind hands later; drawn now behind torso)
  let poleAng=0.04, poleCX=fx-8, poleCY=fy-56+bobY;
  if(z.type==='pole'&&!z.vaulted){
    if(z.state==='vault') poleAng=lerp(-0.05,-0.85,clamp(z.vaultT,0,1));
    const L=scF<1?66:98, dx=Math.cos(poleAng), dy=Math.sin(poleAng);
    ctx.strokeStyle='#5d3f1e'; ctx.lineWidth=7.5; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(poleCX-dx*L,poleCY-dy*L); ctx.lineTo(poleCX+dx*L,poleCY+dy*L); ctx.stroke();
    ctx.strokeStyle='#a8743f'; ctx.lineWidth=4.6;
    ctx.beginPath(); ctx.moveTo(poleCX-dx*L,poleCY-dy*L); ctx.lineTo(poleCX+dx*L,poleCY+dy*L); ctx.stroke();
    ctx.strokeStyle='rgba(255,220,170,0.5)'; ctx.lineWidth=1.3;
    ctx.beginPath(); ctx.moveTo(poleCX-dx*L,poleCY-dy*L-1.5); ctx.lineTo(poleCX+dx*(L-14),poleCY+dy*(L-14)-1.5); ctx.stroke();
    // grip wraps
    ctx.strokeStyle='#7a3b2e'; ctx.lineWidth=5;
    ctx.beginPath(); ctx.moveTo(poleCX+dx*26,poleCY+dy*26); ctx.lineTo(poleCX+dx*36,poleCY+dy*36); ctx.stroke();
    // metal tip at front (left/down) end
    ctx.fillStyle='#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(poleCX-dx*L,poleCY-dy*L);
    ctx.lineTo(poleCX-dx*(L-9)-dy*3,poleCY-dy*(L-9)+dx*3);
    ctx.lineTo(poleCX-dx*(L-9)+dy*3,poleCY-dy*(L-9)-dx*3);
    ctx.closePath(); ctx.fill();
  }
  // arm helper (two segments + cuff + hand); returns hand pos for newspaper use
  const arm=(sx,sy,hx2,hy2,col,w,grab)=>{
    const ex=(sx+hx2)/2-1, ey=(sy+hy2)/2+7;
    const wx=hx2+8, wy=hy2-1;
    taperedLimb(sx,sy,w,ex,ey,w-2.5,col,pal.coatD);
    taperedLimb(ex,ey,w-2.5,wx,wy,w-4.5,col,pal.coatD);
    circle(ex,ey,(w-2.5)/2); ctx.fillStyle=col; ctx.fill();
    // shirt cuff
    ctx.strokeStyle=pal.shirt; ctx.lineWidth=w-4; ctx.lineCap='butt';
    ctx.beginPath(); ctx.moveTo(wx-4,wy+1); ctx.lineTo(wx+1,wy-0.5); ctx.stroke(); ctx.lineCap='round';
    zombieHandAt(hx2,hy2,z.type==='imp'?0.85:1,pal.skin,pal.skinD,grab||0);
  };
  // ---- torso ----
  const wide=z.type==='football'?4:0;
  const hg2=ctx.createLinearGradient(fx-20,shY,fx+20,fy-28);
  hg2.addColorStop(0,pal.coatL); hg2.addColorStop(0.5,pal.coat); hg2.addColorStop(1,pal.coatD);
  const torsoPath=()=>{ ctx.beginPath();
    ctx.moveTo(fx-16-wide,shY+2); ctx.lineTo(fx+16+wide,shY+2);
    ctx.lineTo(fx+14+wide,fy-34); ctx.lineTo(fx+9,fy-29); ctx.lineTo(fx+4,fy-35);
    ctx.lineTo(fx-1,fy-29); ctx.lineTo(fx-6,fy-35); ctx.lineTo(fx-11,fy-30);
    ctx.lineTo(fx-14-wide,fy-37); ctx.closePath(); };
  // far arm first (behind torso), except flag-grip handled later
  const armBob=eating?Math.sin(z.eatT*6)*3:Math.sin(ph*1.4)*2.5;
  if(z.type==='flag'){
    arm(fx+9,shY+6,fx-36,fy-52+bobY+armBob,pal.coatD,9.5,0);
  } else if(z.type==='newspaper'&&z.paper>0){
    arm(fx+10,shY+6,fx+11,fy-52+bobY,pal.coatD,9.5,0);
  } else if(z.type==='pole'&&!z.vaulted){
    arm(fx+9,shY+6,poleCX+16,poleCY+4,pal.coatD,9.5,0);
  } else if(eating){
    arm(fx+9,shY+6,fx-34,fy-44+Math.abs(Math.sin(z.eatT*6))*3,pal.coatD,9.5,z.eatT*6);
  } else if(enraged){
    arm(fx+9,shY+6,fx-38,fy-50+bobY-Math.sin(ph*3)*3,pal.coatD,9.5,ph*3);
  } else {
    arm(fx+9,shY+6,fx-34,fy-56+bobY-armBob,pal.coatD,9.5,0);
  }
  ctx.fillStyle=hg2; torsoPath(); ctx.fill();
  ctx.strokeStyle=pal.coatD; ctx.lineWidth=2.9; torsoPath(); ctx.stroke();
  if(z.type==='football'){
    // shoulder pads + jersey details
    ctx.fillStyle=pal.coatD;
    ellipse(fx-19,shY+3,10,7.5,-0.3); ctx.fill(); ellipse(fx+19,shY+3,10,7.5,0.3); ctx.fill();
    ctx.strokeStyle='#5f1a0c'; ctx.lineWidth=1.5;
    ellipse(fx-19,shY+3,10,7.5,-0.3); ctx.stroke(); ellipse(fx+19,shY+3,10,7.5,0.3); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.92)';
    ctx.font='900 14px Nunito,sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('Z',fx,fy-50+bobY);
    ctx.fillStyle='#f2eee2'; ctx.fillRect(fx-17,fy-36,34,4.5);
    ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(fx-14,shY+6); ctx.lineTo(fx-11,fy-38); ctx.stroke();
  } else if(z.type==='pole'){
    // athletic jersey: white trim, side stripe, Z
    ctx.fillStyle='#fff';
    ctx.beginPath(); ctx.moveTo(fx-8,shY+1); ctx.lineTo(fx+6,shY+1); ctx.lineTo(fx-1,fy-47); ctx.closePath(); ctx.fill();
    ctx.fillStyle=pal.coatD; ctx.fillRect(fx-15,fy-38,5,9); ctx.fillRect(fx+12,fy-38,5,9);
    ctx.fillStyle='#fff'; ctx.font='900 11px Nunito,sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('Z',fx,fy-52+bobY);
  } else {
    // shirt V + tie + lapels
    ctx.fillStyle=pal.shirt;
    ctx.beginPath(); ctx.moveTo(fx-8,shY+2); ctx.lineTo(fx+6,shY+2); ctx.lineTo(fx-1,fy-45); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(110,95,70,0.6)'; ctx.lineWidth=1.2; ctx.stroke();
    ctx.fillStyle=pal.coatD;
    ctx.beginPath(); ctx.moveTo(fx-8,shY+2); ctx.lineTo(fx-1,fy-45); ctx.lineTo(fx-13,shY+12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(fx+6,shY+2); ctx.lineTo(fx-1,fy-45); ctx.lineTo(fx+10,shY+14); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.moveTo(fx-8,shY+2); ctx.lineTo(fx-1,fy-45); ctx.lineTo(fx-6,shY+8); ctx.closePath(); ctx.fill();
    // tie with knot + swinging blade
    const swing=Math.sin(ph*2)*1.6;
    ctx.fillStyle=pal.tie;
    ctx.beginPath(); ctx.moveTo(fx-4.5,shY+2); ctx.lineTo(fx+2.5,shY+2); ctx.lineTo(fx+1,fy-50+swing); ctx.lineTo(fx-3,fy-51+swing); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.3)'; ctx.fillRect(fx-3.4,shY+4,1.6,fy-50+swing-(shY+4));
    // jacket buttons + centre crease
    ctx.fillStyle='#33241a';
    circle(fx+5,fy-44,1.8); ctx.fill(); circle(fx+4.4,fy-37,1.8); ctx.fill();
    ctx.strokeStyle='rgba(40,26,14,0.55)'; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.moveTo(fx-1,fy-45); ctx.lineTo(fx-1,fy-33); ctx.stroke();
    // stitched patch
    ctx.save(); ctx.translate(fx+9,fy-40); ctx.rotate(0.18);
    ctx.fillStyle='rgba(0,0,0,0.18)'; rr(-5,-4,10,8,1.5); ctx.fill();
    ctx.strokeStyle='rgba(240,220,180,0.7)'; ctx.lineWidth=1;
    ctx.setLineDash([2.2,1.8]); rr(-5,-4,10,8,1.5); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  // coat folds
  ctx.strokeStyle='rgba(0,0,0,0.2)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(fx-12,shY+14); ctx.quadraticCurveTo(fx-14,fy-48,fx-10,fy-36); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx+13,shY+13); ctx.quadraticCurveTo(fx+15,fy-47,fx+11,fy-36); ctx.stroke();
  ctx.strokeStyle='rgba(25,18,10,0.30)'; ctx.lineWidth=2.2;
  ctx.beginPath();
  ctx.moveTo(fx-6,shY+16); ctx.lineTo(fx-7,fy-38);
  ctx.moveTo(fx+8,shY+20); ctx.lineTo(fx+10,fy-36);
  ctx.moveTo(fx-13,shY+24); ctx.lineTo(fx-12,fy-42);
  ctx.stroke();
  // ---- near arm ----
  if(z.type==='flag'){
    // raised gripping arm to the pole (pole x = fx+21)
    ctx.strokeStyle='#6e4a26'; ctx.lineWidth=6;
    taperedLimb(fx+20,fy+2,7,fx+23,fy-124+bobY,5,'#8a6134','#54371a');
    ctx.fillStyle='#d9a441'; circle(fx+23,fy-126+bobY,4.5); ctx.fill();
    ctx.fillStyle='rgba(255,240,180,0.8)'; circle(fx+21.8,fy-127.8+bobY,1.5); ctx.fill();
    const wave=Math.sin(tGlobal*7+z.phase)*4;
    ctx.fillStyle='#cf3527';
    ctx.beginPath();
    ctx.moveTo(fx+23,fy-124+bobY);
    ctx.quadraticCurveTo(fx+47,fy-121+bobY+wave,fx+59,fy-110+bobY+wave);
    ctx.quadraticCurveTo(fx+45,fy-102+bobY,fx+23,fy-99+bobY);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#8f1f14'; ctx.lineWidth=1.7; ctx.stroke();
    ctx.strokeStyle='rgba(120,20,10,0.45)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(fx+30,fy-118+bobY+wave*0.5); ctx.quadraticCurveTo(fx+42,fy-112+bobY+wave,fx+52,fy-108+bobY+wave); ctx.stroke();
    drawBrainIcon(fx+41,fy-111+bobY+wave*0.5,1);
    // arm up the pole
    taperedLimb(fx+10,shY+7,10,fx+17,fy-84+bobY,8.5,pal.coat,pal.coatD);
    ctx.fillStyle=pal.skin; circle(fx+21,fy-92+bobY,6.4); ctx.fill();
    ctx.strokeStyle=pal.skinD; ctx.lineWidth=3; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(fx+18,fy-90+bobY); ctx.lineTo(fx+26,fy-94+bobY);
    ctx.moveTo(fx+18,fy-86+bobY); ctx.lineTo(fx+25,fy-88+bobY); ctx.stroke();
    // free arm reaches forward
    zombieHandAt(fx-36,fy-52+bobY+armBob,1,pal.skin,pal.skinD,0);
    ctx.strokeStyle=pal.coat; ctx.lineWidth=9;
    ctx.beginPath(); ctx.moveTo(fx-8,shY+7); ctx.lineTo(fx-24,fy-50+bobY+armBob); ctx.stroke();
  } else if(z.type==='newspaper'&&z.paper>0){
    arm(fx-9,shY+7,fx-40,fy-58+bobY+armBob*0.5,pal.coat,10,z.eatT||0);
  } else if(z.type==='pole'&&!z.vaulted){
    arm(fx-9,shY+7,poleCX-18,poleCY+5,pal.coat,10,0);
  } else if(eating){
    arm(fx-9,shY+7,fx-39,fy-47-Math.abs(Math.sin(z.eatT*6))*3,pal.coat,10.5,z.eatT*6+2);
  } else if(enraged){
    arm(fx-9,shY+7,fx-45,fy-49+bobY+Math.sin(ph*3)*3,pal.coat,10.5,ph*3+1);
  } else {
    arm(fx-9,shY+7,fx-41,fy-51+bobY-armBob,pal.coat,10.5,0);
  }
  // ---- newspaper shield ----
  if(z.type==='newspaper'&&z.paper>0){
    ctx.save(); ctx.translate(fx-17,fy-59+bobY); ctx.rotate(-0.05+Math.sin(ph*1.4)*0.02);
    const pg=ctx.createLinearGradient(-26,-16,20,44);
    pg.addColorStop(0,'#fbf7ea'); pg.addColorStop(0.6,'#efe8d3'); pg.addColorStop(1,'#ddd2b8');
    ctx.fillStyle=pg;
    ctx.beginPath();
    ctx.moveTo(-27,-15); ctx.lineTo(26,-17); ctx.lineTo(24,43); ctx.lineTo(-25,45); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#8f8875'; ctx.lineWidth=1.7; ctx.stroke();
    ctx.fillStyle='rgba(120,110,85,0.35)'; ctx.fillRect(14,-16,11,60);
    ctx.fillStyle='#26221c'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font='900 11px Impact,sans-serif'; ctx.fillText('BRAINS!',-1,-8);
    ctx.fillRect(-22,-1,44,1.8);
    // photo box with zombie portrait
    ctx.fillStyle='#9aa0a0'; ctx.fillRect(-20,3,17,15);
    ctx.strokeStyle='#5d5d58'; ctx.lineWidth=1.2; ctx.strokeRect(-20,3,17,15);
    ctx.fillStyle='#a9bd97'; circle(-11.5,9,3.6); ctx.fill();
    ctx.fillStyle='#191919'; circle(-12.6,9,0.9); ctx.fill(); circle(-10.2,9,0.8); ctx.fill();
    ctx.fillStyle='#74513a'; ctx.fillRect(-15.5,12.5,8,5.5);
    ctx.fillStyle='#7d7663';
    for(let i=0;i<5;i++) ctx.fillRect(-1,4+i*3.4,20-(i%2)*5,1.5);
    for(let i=0;i<4;i++) ctx.fillRect(-20,22+i*5.4,41-(i%3)*7,1.6);
    ctx.fillStyle='#8f8875'; ctx.fillRect(-6,-16,1.6,60);
    if(z.paper<85){ ctx.strokeStyle='rgba(120,95,60,0.9)'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(6,-15); ctx.lineTo(1,2); ctx.lineTo(8,16); ctx.lineTo(3,30); ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,0.6)'; ctx.lineWidth=0.9;
      ctx.beginPath(); ctx.moveTo(7.4,-14); ctx.lineTo(2.4,2); ctx.lineTo(9.4,16); ctx.stroke(); }
    if(z.paper<42){ ctx.strokeStyle='rgba(120,95,60,0.8)';
      ctx.beginPath(); ctx.moveTo(-18,44); ctx.lineTo(-10,30); ctx.lineTo(-15,18); ctx.stroke(); }
    ctx.restore();
  }
  // ---- neck + head ----
  const nod=eating?Math.sin(z.eatT*6)*3:Math.sin(ph*2)*1.2;
  const hx=fx-7+(eating?-3:0), hy=fy-86+bobY+nod;
  ctx.fillStyle=pal.skinD;
  ctx.beginPath(); ctx.moveTo(hx+2,hy+15); ctx.lineTo(hx+14,hy+14); ctx.lineTo(hx+10,shY+4); ctx.lineTo(hx+1,shY+5); ctx.closePath(); ctx.fill();
  ctx.fillStyle='rgba(0,0,0,0.18)'; ctx.fillRect(hx+3,hy+15,11,5);
  // jaw then cranium
  const skinG=ctx.createRadialGradient(hx-8,hy-11,4,hx,hy,29);
  skinG.addColorStop(0,pal.skinL); skinG.addColorStop(0.6,pal.skin); skinG.addColorStop(1,pal.skinD);
  ctx.fillStyle=skinG; ellipse(hx-3,hy+10,16,12.5); ctx.fill();
  ctx.fillStyle=skinG; ellipse(hx,hy,20,22); ctx.fill();
  ctx.strokeStyle=slowed?'#4a6d8c':'#39412c'; ctx.lineWidth=2.8;
  ctx.beginPath(); ctx.ellipse(hx,hy,20,22,0,Math.PI*0.85,Math.PI*1.95); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(hx-3,hy+10,16,12.5,0,Math.PI*0.15,Math.PI*0.85); ctx.stroke();
  // ear
  ctx.fillStyle=pal.skin; circle(hx+17,hy+3,5.6); ctx.fill();
  ctx.strokeStyle=pal.skinD; ctx.lineWidth=1.4; circle(hx+17,hy+3,5.6); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx+17,hy+3,2.6,0.3*Math.PI,1.4*Math.PI); ctx.stroke();
  // nose bump (faces left)
  ctx.fillStyle=pal.skin;
  ctx.beginPath();
  ctx.moveTo(hx-17,hy-3); ctx.quadraticCurveTo(hx-24,hy+2,hx-22,hy+6);
  ctx.quadraticCurveTo(hx-20,hy+9,hx-16,hy+8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle=pal.skinD; ctx.lineWidth=1.3;
  ctx.beginPath(); ctx.moveTo(hx-17,hy-3); ctx.quadraticCurveTo(hx-24,hy+2,hx-22,hy+6); ctx.stroke();
  ctx.fillStyle='rgba(60,70,45,0.8)'; circle(hx-20,hy+6,1.3); ctx.fill();
  // sparse hair strands
  ctx.strokeStyle=slowed?'#6f96b4':'#4a4438'; ctx.lineWidth=1.8; ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(hx-8,hy-20); ctx.quadraticCurveTo(hx-12,hy-28,hx-18,hy-27);
  ctx.moveTo(hx-1,hy-22); ctx.quadraticCurveTo(hx-2,hy-30,hx-8,hy-30);
  ctx.moveTo(hx+7,hy-20); ctx.quadraticCurveTo(hx+11,hy-27,hx+15,hy-25);
  ctx.moveTo(hx+3,hy-22); ctx.quadraticCurveTo(hx+6,hy-28,hx+10,hy-29);
  ctx.stroke();
  // skin texture: foul blotches, moles + cheek shade
  ctx.fillStyle=slowed?'rgba(105,145,175,0.20)':'rgba(96,112,66,0.24)';
  ellipse(hx+6,hy-2,9,12,0.3); ctx.fill(); ellipse(hx-12,hy+8,7,6,-0.4); ctx.fill();
  ctx.fillStyle='rgba(90,90,55,0.55)';
  circle(hx+9,hy+9,1.6); ctx.fill(); circle(hx-13,hy+16,1.3); ctx.fill(); circle(hx+13,hy-8,1.2); ctx.fill();
  ctx.fillStyle=slowed?'rgba(120,160,190,0.25)':'rgba(110,130,85,0.28)';
  ellipse(hx+8,hy+14,9,7); ctx.fill();
  ctx.fillStyle='rgba(255,255,240,0.3)'; ellipse(hx-9,hy-14,7,4,-0.5); ctx.fill();
  // eyes (bulging, asymmetric, looking left at plants)
  ctx.fillStyle='#fdfdf6';
  circle(hx-10,hy-5,6.6); ctx.fill(); circle(hx+4,hy-6,5.6); ctx.fill();
  ctx.strokeStyle='rgba(60,70,50,0.65)'; ctx.lineWidth=1.2;
  circle(hx-10,hy-5,6.6); ctx.stroke(); circle(hx+4,hy-6,5.6); ctx.stroke();
  ctx.strokeStyle=enraged?'rgba(210,50,40,0.85)':'rgba(200,90,80,0.5)'; ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(hx-14,hy-8); ctx.quadraticCurveTo(hx-11,hy-9,hx-9,hy-7);
  ctx.moveTo(hx+1,hy-9); ctx.quadraticCurveTo(hx+4,hy-10,hx+6,hy-8);
  if(enraged){ ctx.moveTo(hx-13,hy-3); ctx.quadraticCurveTo(hx-10,hy-2,hx-8,hy-4); }
  ctx.stroke();
  ctx.fillStyle=enraged?'#c01a12':'#191919';
  const lookY=eating?1.8:0.6;
  circle(hx-12.2,hy-5+lookY,2.7); ctx.fill(); circle(hx+1.8,hy-6+lookY,2.4); ctx.fill();
  ctx.fillStyle='#fff'; circle(hx-13.2,hy-6+lookY,0.9); ctx.fill(); circle(hx+0.9,hy-7+lookY,0.8); ctx.fill();
  // brows
  ctx.strokeStyle=slowed?'#47657f':'#3d3a2c'; ctx.lineWidth=enraged?3.2:2.2; ctx.lineCap='round';
  ctx.beginPath();
  if(enraged){ ctx.moveTo(hx-17,hy-15); ctx.lineTo(hx-5,hy-11); ctx.moveTo(hx+10,hy-15); ctx.lineTo(hx+1,hy-11.5); }
  else { ctx.moveTo(hx-17,hy-12.5); ctx.lineTo(hx-5,hy-14.5); ctx.moveTo(hx+9,hy-13.5); ctx.lineTo(hx-1,hy-15); }
  ctx.stroke();
  // mouth: open, teeth, tongue, drool when eating
  const mo=eating?4.5+Math.abs(Math.sin(z.eatT*6))*3:5;
  ctx.save(); ctx.translate(hx-9,hy+12); ctx.rotate(-0.28);
  ctx.fillStyle='#3d1712'; ellipse(0,0,7.6,mo*0.78); ctx.fill();
  ctx.clip();
  ctx.fillStyle='#d96a7d'; ellipse(0,mo*0.62,4.6,2.6); ctx.fill();
  ctx.fillStyle='#e8e0c8';
  ctx.beginPath();
  ctx.moveTo(-6,-mo*0.7); ctx.lineTo(-3.4,-mo*0.7+3.4); ctx.lineTo(-1.2,-mo*0.7);
  ctx.lineTo(1.4,-mo*0.7+2.6); ctx.lineTo(4,-mo*0.7); ctx.lineTo(6,-mo*0.7+1.6); ctx.lineTo(6.6,-mo*0.7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle='#e8e0c8';
  ctx.beginPath(); ctx.moveTo(2,mo*0.72); ctx.lineTo(3.4,mo*0.72-2.4); ctx.lineTo(4.8,mo*0.72); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle='rgba(40,25,15,0.7)'; ctx.lineWidth=1.3;
  ctx.beginPath(); ctx.ellipse(hx-9,hy+12,7.6,mo*0.78,-0.28,0,Math.PI*2); ctx.stroke();
  if(eating){
    ctx.strokeStyle='rgba(220,240,230,0.85)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(hx-14,hy+15); ctx.quadraticCurveTo(hx-15,hy+19,hx-13.5,hy+21); ctx.stroke();
  }
  // stubble on jaw
  ctx.fillStyle='rgba(70,70,60,0.5)';
  [[-14,20],[-9,22],[-4,21],[1,19]].forEach(pt=>{ circle(hx+pt[0],hy+pt[1],0.9); ctx.fill(); });
  // ---- accessories ----
  if(z.type==='cone'&&z.hp>z.maxHp-z.accMax){
    const dmg=z.hp<z.maxHp-z.accMax*0.5;
    const cg3=ctx.createLinearGradient(hx-16,0,hx+16,0);
    cg3.addColorStop(0,'#f58a2a'); cg3.addColorStop(0.45,'#e8710a'); cg3.addColorStop(1,'#b85406');
    ctx.fillStyle=cg3;
    ctx.beginPath(); ctx.moveTo(hx-16,hy-13); ctx.lineTo(hx-2,hy-53); ctx.lineTo(hx+13,hy-13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#8a3f04'; ctx.lineWidth=1.7; ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(hx-11,hy-20); ctx.lineTo(hx-4.5,hy-42); ctx.lineTo(hx-1,hy-42); ctx.lineTo(hx-4,hy-20); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#c25e06';
    rr(hx-19,hy-18,38,8,3.5); ctx.fill();
    ctx.strokeStyle='#8a3f04'; ctx.lineWidth=1.4; rr(hx-19,hy-18,38,8,3.5); ctx.stroke();
    const wg=ctx.createLinearGradient(hx-11,0,hx+11,0);
    wg.addColorStop(0,'#ffffff'); wg.addColorStop(0.5,'#e9e2d0'); wg.addColorStop(1,'#cfc4a8');
    ctx.fillStyle=wg;
    ctx.beginPath(); ctx.moveTo(hx-9.5,hy-31); ctx.lineTo(hx+8.5,hy-31); ctx.lineTo(hx+10.5,hy-22); ctx.lineTo(hx-11.5,hy-22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(140,120,90,0.8)'; ctx.lineWidth=1.1; ctx.stroke();
    ctx.strokeStyle='rgba(90,45,5,0.55)'; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.moveTo(hx-8,hy-40); ctx.lineTo(hx-3,hy-38); ctx.moveTo(hx+6,hy-18); ctx.lineTo(hx+10,hy-15); ctx.stroke();
    if(dmg){ ctx.strokeStyle='rgba(70,35,3,0.9)'; ctx.lineWidth=1.7;
      ctx.beginPath(); ctx.moveTo(hx+4,hy-45); ctx.lineTo(hx+1,hy-33); ctx.lineTo(hx+6,hy-24); ctx.stroke(); }
  }
  if(z.type==='bucket'&&z.hp>z.maxHp-z.accMax){
    const dmg=z.hp<z.maxHp-z.accMax*0.55;
    const bg=ctx.createLinearGradient(hx-20,hy,hx+20,hy);
    bg.addColorStop(0,'#d4d8de'); bg.addColorStop(0.3,'#a7adb6'); bg.addColorStop(0.55,'#c9ced5'); bg.addColorStop(0.8,'#8d939c'); bg.addColorStop(1,'#6d737c');
    ctx.fillStyle=bg; rr(hx-20,hy-43,40,37,5); ctx.fill();
    ctx.strokeStyle='#4e535a'; ctx.lineWidth=1.9; rr(hx-20,hy-43,40,37,5); ctx.stroke();
    ctx.fillStyle='#c3c8cf'; ellipse(hx,hy-43,20,5.5); ctx.fill();
    ctx.strokeStyle='#5d6269'; ctx.lineWidth=1.5; ellipse(hx,hy-43,20,5.5); ctx.stroke();
    ctx.fillStyle='#565b62'; ellipse(hx,hy-43.5,13,3.4); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.55)'; ctx.lineWidth=2.6;
    ctx.beginPath(); ctx.moveTo(hx-12,hy-38); ctx.lineTo(hx-13,hy-12); ctx.stroke();
    ctx.strokeStyle='#6d727a'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(hx-20,hy-12); ctx.lineTo(hx+20,hy-12); ctx.stroke();
    // handle hanging at the back side
    ctx.strokeStyle='#7c828b'; ctx.lineWidth=2.6; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(hx+16,hy-30,9,-1.2,1.5); ctx.stroke();
    ctx.fillStyle='#5d6269'; circle(hx+19,hy-38,2.4); ctx.fill(); circle(hx+19,hy-22,2.4); ctx.fill();
    // scratches + dents
    ctx.strokeStyle='rgba(70,74,80,0.7)'; ctx.lineWidth=1.3;
    ctx.beginPath();
    ctx.moveTo(hx-7,hy-32); ctx.lineTo(hx-2,hy-27); ctx.moveTo(hx+6,hy-20); ctx.lineTo(hx+11,hy-24);
    ctx.moveTo(hx-15,hy-20); ctx.lineTo(hx-10,hy-17); ctx.stroke();
    if(dmg){ ctx.strokeStyle='rgba(50,52,56,0.85)'; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(hx-8,hy-35); ctx.lineTo(hx-3,hy-24); ctx.lineTo(hx-9,hy-16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx+8,hy-31); ctx.lineTo(hx+12,hy-20); ctx.lineTo(hx+8,hy-14); ctx.stroke(); }
  }
  if(z.type==='football'&&z.hp>z.maxHp-z.accMax){
    const dmg=z.hp<z.maxHp-z.accMax*0.55;
    const hg3=ctx.createLinearGradient(hx-22,hy-26,hx+22,hy);
    hg3.addColorStop(0,'#a5522f'); hg3.addColorStop(0.5,'#8a5a33'); hg3.addColorStop(1,'#6b4020');
    ctx.fillStyle=hg3;
    ctx.beginPath(); ctx.arc(hx,hy-3,23.5,Math.PI*0.92,Math.PI*2.05); ctx.lineTo(hx+22,hy-1); ctx.lineTo(hx-22,hy-1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#4e2e14'; ctx.lineWidth=1.9; ctx.stroke();
    ctx.fillStyle='rgba(255,220,180,0.35)'; ellipse(hx-10,hy-20,8,4,-0.4); ctx.fill();
    // centre stripe + ear hole
    ctx.fillStyle='#f2eee2'; rr(hx-3,hy-26.5,6,24,3); ctx.fill();
    ctx.strokeStyle='rgba(90,55,25,0.7)'; ctx.lineWidth=1.1; rr(hx-3,hy-26.5,6,24,3); ctx.stroke();
    ctx.fillStyle='#3d2410'; circle(hx+13,hy-8,3.4); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.4)'; ctx.lineWidth=2.4;
    ctx.beginPath(); ctx.arc(hx,hy-5,20.5,Math.PI*1.2,Math.PI*1.7); ctx.stroke();
    // facemask bars in front of the face (left side)
    ctx.strokeStyle='#aab0b8'; ctx.lineWidth=2.8; ctx.lineCap='round';
    ctx.beginPath();
    ctx.moveTo(hx-20,hy-7); ctx.lineTo(hx-26,hy+9);
    ctx.moveTo(hx-27,hy+1); ctx.lineTo(hx-12,hy+1);
    ctx.moveTo(hx-26,hy+9); ctx.lineTo(hx-14,hy+9);
    ctx.moveTo(hx-21,hy-12); ctx.lineTo(hx-27,hy+1);
    ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.5)'; ctx.lineWidth=1.1;
    ctx.beginPath(); ctx.moveTo(hx-21.5,hy-6); ctx.lineTo(hx-26.5,hy+8); ctx.stroke();
    ctx.fillStyle='#5d3d20'; rr(hx-8,hy+13,12,5,2.5); ctx.fill();
    if(dmg){ ctx.strokeStyle='rgba(45,25,8,0.9)'; ctx.lineWidth=1.7;
      ctx.beginPath(); ctx.moveTo(hx-6,hy-25); ctx.lineTo(hx-2,hy-13); ctx.lineTo(hx-8,hy-5); ctx.stroke(); }
  }
  if(z.type==='pole'){
    ctx.fillStyle='#b02a30'; rr(hx-19,hy-19,38,6.5,3.2); ctx.fill();
    ctx.strokeStyle='#7d1a20'; ctx.lineWidth=1.2; rr(hx-19,hy-19,38,6.5,3.2); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.45)'; ctx.fillRect(hx-17,hy-18.2,34,1.8);
    // fluttering knot tails behind
    const fl=Math.sin(tGlobal*9+z.phase)*2.5;
    ctx.fillStyle='#b02a30';
    ctx.beginPath(); ctx.moveTo(hx+18,hy-17); ctx.quadraticCurveTo(hx+28,hy-15+fl,hx+33,hy-11+fl);
    ctx.quadraticCurveTo(hx+26,hy-10,hx+18,hy-12); ctx.closePath(); ctx.fill();
  }
  // hit flash / frozen crystals on head & shoulders
  if(z.hitFlash>0){ ctx.fillStyle=`rgba(255,255,255,${clamp(z.hitFlash*4,0,0.45)})`;
    ellipse(fx,fy-52,27,53); ctx.fill(); }
  if(slowed){
    ctx.fillStyle='rgba(255,255,255,0.92)'; ctx.strokeStyle='#7fc4ea'; ctx.lineWidth=1;
    const shard=(x,y,s,rot)=>{ ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
      ctx.beginPath(); ctx.moveTo(-3.5*s,4*s); ctx.lineTo(0,-6.5*s); ctx.lineTo(3.5*s,4*s); ctx.lineTo(0,1*s);
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); };
    shard(hx-10,hy-24,1,-0.3); shard(hx+8,hy-26,1.15,0.15); shard(hx-17,hy-13,0.8,-0.7); shard(fx-14,shY+1,0.9,0.4);
  }
  ctx.restore();
}
const fakeImp={type:'imp',hp:180,maxHp:180,accMax:0,accHp:0,scaleF:0.42,slowed:0,state:'walk',
  eating:false,enraged:false,hitFlash:0,animT:2,eatT:0,phase:3,vaulted:true,paper:0};
function drawGargantuarFigure(z,fx,fy){
  const slowed=z.slowed>0&&z.state!=='dying';
  const skin=slowed?'#9db9d4':'#9db38b', skinL=slowed?'#c2ddef':'#b3c49e', skinD=slowed?'#7ba7c4':'#6f8560';
  const ph=z.animT, legSwing=z.state==='walk'?Math.sin(ph)*12:0;
  const hipY=fy-72;
  ctx.lineCap='round'; ctx.lineJoin='round';
  const bareLeg=(hipX,footX,far)=>{
    const kneeX=(hipX+footX)/2-6, kneeY=hipY+24;
    const thigh=far?'#52402e':'#5b4a3a', calf=far?skinD:skin;
    taperedLimb(hipX,hipY,21,kneeX,kneeY,17,thigh,'#33281c');
    taperedLimb(kneeX,kneeY,16,footX,fy-8,10.5,calf,'rgba(60,75,45,0.6)');
    // shorts cuff
    ctx.strokeStyle=far?'#3a2c1e':'#463625'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(kneeX-8,kneeY-4); ctx.lineTo(kneeX+8,kneeY-2); ctx.stroke();
    // calf muscle shade
    ctx.strokeStyle='rgba(70,90,55,0.4)'; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.moveTo(kneeX+3,kneeY+3); ctx.quadraticCurveTo(footX+4,(kneeY+fy)/2,footX+2,fy-12); ctx.stroke();
    // big bare foot with toes (points left)
    ctx.fillStyle=calf;
    ctx.beginPath();
    ctx.moveTo(footX+9,fy-9); ctx.lineTo(footX-11,fy-4);
    ctx.quadraticCurveTo(footX-16,fy-2,footX-14,fy+1);
    ctx.lineTo(footX+8,fy+1); ctx.quadraticCurveTo(footX+11,fy-4,footX+9,fy-9);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(60,75,45,0.65)'; ctx.lineWidth=1.4; ctx.stroke();
    ctx.fillStyle=calf;
    [[-14,-1,3.2],[-11,0.8,2.7],[-7.5,1.4,2.2]].forEach(t2=>{ circle(footX+t2[0],fy+t2[1],t2[2]); ctx.fill(); });
    ctx.strokeStyle='rgba(60,75,45,0.5)'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(footX-12,fy-3); ctx.lineTo(footX-10,fy+0.5);
    ctx.moveTo(footX-8.5,fy-2); ctx.lineTo(footX-7,fy+1); ctx.stroke();
  };
  bareLeg(fx+13,fx+15-legSwing,true);
  bareLeg(fx-13,fx-16+legSwing,false);
  // far arm hanging (behind torso)
  const farBob=Math.sin(ph)*3;
  taperedLimb(fx+21,fy-134,18,fx+31,fy-98,14,skinD,'rgba(60,75,45,0.7)');
  taperedLimb(fx+31,fy-98,14,fx+27,fy-66+farBob,11,skinD,'rgba(60,75,45,0.7)');
  ctx.fillStyle=skinD;
  ctx.beginPath(); ctx.ellipse(fx+26,fy-60+farBob,11,12,0.2,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(60,75,45,0.7)'; ctx.lineWidth=1.6; ctx.stroke();
  ctx.strokeStyle=skinD; ctx.lineWidth=4.5;
  ctx.beginPath();
  ctx.moveTo(fx+18,fy-56+farBob); ctx.lineTo(fx+17,fy-47+farBob);
  ctx.moveTo(fx+25,fy-54+farBob); ctx.lineTo(fx+25,fy-44+farBob);
  ctx.moveTo(fx+32,fy-56+farBob); ctx.lineTo(fx+33,fy-47+farBob);
  ctx.stroke();
  // ---- torso: huge bare chest ----
  const tg=ctx.createLinearGradient(fx-34,fy-152,fx+34,fy-64);
  tg.addColorStop(0,skinL); tg.addColorStop(0.45,skin); tg.addColorStop(1,skinD);
  ctx.fillStyle=tg;
  ctx.beginPath();
  ctx.moveTo(fx-27,fy-146);
  ctx.quadraticCurveTo(fx-36,fy-104,fx-25,fy-74);
  ctx.lineTo(fx+25,fy-74);
  ctx.quadraticCurveTo(fx+36,fy-104,fx+27,fy-146);
  ctx.quadraticCurveTo(fx,fy-158,fx-27,fy-146);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle=skinD; ctx.lineWidth=2.4; ctx.stroke();
  // side shadow + chest highlight
  ctx.fillStyle='rgba(90,115,70,0.25)';
  ctx.beginPath(); ctx.ellipse(fx+20,fy-105,13,32,0.15,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='rgba(230,245,205,0.35)';
  ellipse(fx-16,fy-128,12,9,-0.4); ctx.fill();
  // chest/neck veins
  ctx.strokeStyle='rgba(80,105,60,0.5)'; ctx.lineWidth=1.6;
  ctx.beginPath();
  ctx.moveTo(fx-24,fy-140); ctx.quadraticCurveTo(fx-18,fy-128,fx-19,fy-118);
  ctx.moveTo(fx+22,fy-138); ctx.quadraticCurveTo(fx+16,fy-126,fx+19,fy-114);
  ctx.stroke();
  // pecs
  ctx.fillStyle='rgba(255,250,230,0.20)';
  ellipse(fx-13,fy-122,13,8,-0.15); ctx.fill(); ellipse(fx+13,fy-122,13,8,0.15); ctx.fill();
  ctx.strokeStyle='rgba(85,108,62,0.6)'; ctx.lineWidth=2;
  ctx.beginPath();
  ctx.moveTo(fx-24,fy-119); ctx.quadraticCurveTo(fx-13,fy-112,fx-2,fy-120);
  ctx.moveTo(fx+24,fy-119); ctx.quadraticCurveTo(fx+13,fy-112,fx+2,fy-120);
  ctx.stroke();
  // abs
  ctx.strokeStyle='rgba(85,108,62,0.55)'; ctx.lineWidth=1.8;
  ctx.beginPath();
  ctx.moveTo(fx-1,fy-112); ctx.lineTo(fx-1,fy-84);
  ctx.moveTo(fx-9,fy-101); ctx.quadraticCurveTo(fx-1,fy-98,fx+7,fy-101);
  ctx.moveTo(fx-8,fy-89); ctx.quadraticCurveTo(fx-1,fy-86,fx+6,fy-89);
  ctx.stroke();
  ctx.fillStyle='rgba(70,90,50,0.6)'; circle(fx-1,fy-95,1.6); ctx.fill();
  // torn shirt draped over far shoulder
  ctx.fillStyle='#74513a';
  ctx.beginPath();
  ctx.moveTo(fx+29,fy-146); ctx.lineTo(fx+13,fy-152); ctx.lineTo(fx+16,fy-134);
  ctx.lineTo(fx+11,fy-126); ctx.lineTo(fx+20,fy-122); ctx.lineTo(fx+24,fy-132);
  ctx.lineTo(fx+30,fy-128); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#4d3320'; ctx.lineWidth=1.6; ctx.stroke();
  ctx.strokeStyle='rgba(255,220,180,0.35)'; ctx.lineWidth=1.3;
  ctx.beginPath(); ctx.moveTo(fx+24,fy-144); ctx.quadraticCurveTo(fx+21,fy-134,fx+23,fy-126); ctx.stroke();
  // baggy shorts + belt
  ctx.fillStyle='#5b4a3a';
  ctx.beginPath();
  ctx.moveTo(fx-25,fy-82); ctx.lineTo(fx+25,fy-82); ctx.lineTo(fx+26,fy-58);
  ctx.lineTo(fx+14,fy-64); ctx.lineTo(fx+8,fy-56); ctx.lineTo(fx+1,fy-63);
  ctx.lineTo(fx-7,fy-56); ctx.lineTo(fx-14,fy-63); ctx.lineTo(fx-26,fy-58);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#33281c'; ctx.lineWidth=1.9; ctx.stroke();
  ctx.fillStyle='#463625'; rr(fx-25,fy-84,50,11,4); ctx.fill();
  ctx.strokeStyle='#2c2013'; ctx.lineWidth=1.5; rr(fx-25,fy-84,50,11,4); ctx.stroke();
  for(let i=-2;i<=2;i++){ ctx.fillStyle='#33281c'; ctx.fillRect(fx+i*11-1.6,fy-83,3.2,9); }
  ctx.fillStyle='#d9a441'; rr(fx-5,fy-82.5,10,8,2); ctx.fill();
  ctx.strokeStyle='#8a6420'; ctx.lineWidth=1.2; rr(fx-5,fy-82.5,10,8,2); ctx.stroke();
  // stitched patch on shorts
  ctx.save(); ctx.translate(fx-15,fy-66); ctx.rotate(-0.12);
  ctx.fillStyle='rgba(0,0,0,0.2)'; rr(-6,-5,12,10,1.5); ctx.fill();
  ctx.strokeStyle='rgba(45,32,18,0.7)'; ctx.lineWidth=1.3; ctx.setLineDash([2.4,1.8]);
  rr(-6,-5,12,10,1.5); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  // imp riding piggyback (until thrown)
  if(!z.impThrown){
    ctx.save(); ctx.translate(fx+31,fy-120); ctx.rotate(-0.14);
    drawZombieFigure(fakeImp,0,0,0);
    ctx.restore();
  }
  // ---- telephone pole + near arm ----
  const gripX=fx-15, gripY=fy-122+Math.sin(ph)*2;
  let tipX,tipY;
  if(z.state==='windup'){ const pr=clamp(z.stateT/0.6,0,1);
    tipX=lerp(fx+54,fx-36,pr); tipY=lerp(fy-216,fy-236,pr); }
  else if(z.state==='smash'){ const pr=clamp(z.stateT/0.18,0,1);
    tipX=lerp(fx-36,fx-82,pr); tipY=lerp(fy-236,fy-10,pr); }
  else { tipX=fx+54; tipY=fy-216; }
  const dirx=tipX-gripX, diry=tipY-gripY, dl=Math.hypot(dirx,diry)||1;
  const ux=dirx/dl, uy=diry/dl, px=-uy, py=ux;
  const bx2=gripX-ux*20, by2=gripY-uy*20;
  // pole body (tapered polygon with wood gradient)
  const pg3=ctx.createLinearGradient(gripX+px*8,gripY+py*8,gripX-px*8,gripY-py*8);
  pg3.addColorStop(0,'#9a7444'); pg3.addColorStop(0.5,'#7c5228'); pg3.addColorStop(1,'#5d3d20');
  ctx.fillStyle=pg3;
  ctx.beginPath();
  ctx.moveTo(bx2+px*8.5,by2+py*8.5); ctx.lineTo(tipX+px*5.5,tipY+py*5.5);
  ctx.lineTo(tipX-px*5.5,tipY-py*5.5); ctx.lineTo(bx2-px*8.5,by2-py*8.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#3f2a12'; ctx.lineWidth=1.9; ctx.stroke();
  // grain + knots
  ctx.strokeStyle='rgba(60,38,14,0.55)'; ctx.lineWidth=1.3;
  for(const off of [-3.5,0,3.5]){
    ctx.beginPath();
    ctx.moveTo(bx2+px*off+2,by2+py*off);
    ctx.quadraticCurveTo(gripX+px*off+dirx*0.18,gripY+py*off+diry*0.18,tipX+px*off*0.6,tipY+py*off*0.6);
    ctx.stroke();
  }
  ctx.strokeStyle='rgba(46,29,10,0.7)'; ctx.lineWidth=1.4;
  ellipse(gripX+dirx*0.35+px*2,gripY+diry*0.35+py*2,3.4,2.2,Math.atan2(diry,dirx)); ctx.stroke();
  // crossarm + insulators near tip
  const cxx=gripX+dirx*0.8, cyy=gripY+diry*0.8;
  taperedLimb(cxx-px*21,cyy-py*21,7.5,cxx+px*21,cyy+py*21,7.5,'#7c5228','#3f2a12');
  for(const sgn of [-1,1]){
    const ix=cxx+px*16*sgn, iy=cyy+py*16*sgn;
    ctx.fillStyle='#cfd4d8';
    ctx.beginPath(); ctx.ellipse(ix,iy,3.4,4.6,Math.atan2(py,px),0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#6d727a'; ctx.lineWidth=1.1; ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.75)'; circle(ix-1,iy-1.6,1.2); ctx.fill();
  }
  // near arm: deltoid -> elbow -> fist on pole
  taperedLimb(fx-21,fy-138,20,fx-28,fy-108,15,skin,'rgba(60,75,45,0.7)');
  taperedLimb(fx-28,fy-108,15,gripX,gripY,12.5,skin,'rgba(60,75,45,0.7)');
  ctx.fillStyle=skin; circle(fx-21,fy-138,12.4); ctx.fill();
  ctx.strokeStyle='rgba(60,75,45,0.6)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.arc(fx-21,fy-138,12.4,-2.4,-0.9); ctx.stroke();
  // arm veins
  ctx.strokeStyle='rgba(80,105,60,0.45)'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.moveTo(fx-25,fy-130); ctx.quadraticCurveTo(fx-29,fy-116,fx-24,fy-106); ctx.stroke();
  // fist wrapped around pole
  ctx.save(); ctx.translate(gripX,gripY); ctx.rotate(Math.atan2(diry,dirx));
  ctx.fillStyle=skin;
  ctx.beginPath(); ctx.ellipse(0,0,13,11.5,0,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(60,75,45,0.8)'; ctx.lineWidth=1.8; ctx.stroke();
  ctx.fillStyle=skin;
  for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.ellipse(i*7.5,8.5,4.6,5.4,0,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='rgba(60,75,45,0.65)'; ctx.lineWidth=1.3; ctx.stroke(); }
  ctx.fillStyle='rgba(255,250,230,0.35)'; ellipse(-4,-6,5,3,-0.4); ctx.fill();
  ctx.restore();
  // ---- head (small, furious) ----
  const hx=fx-9, hy=fy-162+Math.sin(ph*2)*1.5;
  ctx.fillStyle=skinD;
  ctx.beginPath(); ctx.moveTo(hx-4,hy+17); ctx.lineTo(hx+13,hy+15); ctx.lineTo(hx+9,fy-140); ctx.lineTo(hx-7,fy-141); ctx.closePath(); ctx.fill();
  const hs=ctx.createRadialGradient(hx-7,hy-9,3,hx,hy,27);
  hs.addColorStop(0,skinL); hs.addColorStop(0.55,skin); hs.addColorStop(1,skinD);
  ctx.fillStyle=hs; ellipse(hx-3,hy+9,16,12); ctx.fill();
  ctx.fillStyle=hs; ellipse(hx,hy,19.5,21.5); ctx.fill();
  ctx.strokeStyle=skinD; ctx.lineWidth=2;
  ctx.beginPath(); ctx.ellipse(hx,hy,19.5,21.5,0,Math.PI*0.8,Math.PI*1.95); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(hx-3,hy+9,16,12,0,Math.PI*0.12,Math.PI*0.85); ctx.stroke();
  // ear + broad nose
  ctx.fillStyle=skin; circle(hx+17,hy+2,5.4); ctx.fill();
  ctx.strokeStyle=skinD; ctx.lineWidth=1.4; circle(hx+17,hy+2,5.4); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx+17,hy+2,2.4,0.3*Math.PI,1.4*Math.PI); ctx.stroke();
  ctx.fillStyle=skin;
  ctx.beginPath();
  ctx.moveTo(hx-16,hy-3); ctx.quadraticCurveTo(hx-24,hy+2,hx-21,hy+7);
  ctx.quadraticCurveTo(hx-18,hy+10,hx-14,hy+8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle=skinD; ctx.lineWidth=1.3;
  ctx.beginPath(); ctx.moveTo(hx-16,hy-3); ctx.quadraticCurveTo(hx-24,hy+2,hx-21,hy+7); ctx.stroke();
  ctx.fillStyle='rgba(50,65,35,0.85)';
  circle(hx-20,hy+6.5,1.5); ctx.fill(); circle(hx-15.5,hy+7.5,1.3); ctx.fill();
  // cheek scars
  ctx.strokeStyle='rgba(230,240,200,0.7)'; ctx.lineWidth=1.4; ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(hx-13,hy+6); ctx.lineTo(hx-9,hy+10);
  ctx.moveTo(hx-11,hy+4); ctx.lineTo(hx-7,hy+8);
  ctx.stroke();
  // sparse hair
  ctx.strokeStyle=slowed?'#6f96b4':'#453e30'; ctx.lineWidth=1.9;
  ctx.beginPath();
  ctx.moveTo(hx-4,hy-20); ctx.quadraticCurveTo(hx-6,hy-28,hx-11,hy-28);
  ctx.moveTo(hx+4,hy-21); ctx.quadraticCurveTo(hx+7,hy-28,hx+12,hy-27);
  ctx.stroke();
  // angry eyes under heavy brow
  ctx.fillStyle='#fdfdf6'; circle(hx-9,hy-3,5.6); ctx.fill(); circle(hx+5,hy-4,5); ctx.fill();
  ctx.strokeStyle='rgba(60,70,50,0.65)'; ctx.lineWidth=1.2;
  circle(hx-9,hy-3,5.6); ctx.stroke(); circle(hx+5,hy-4,5); ctx.stroke();
  ctx.strokeStyle='rgba(205,60,45,0.75)'; ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(hx-12,hy-6); ctx.quadraticCurveTo(hx-9,hy-7,hx-7,hy-5);
  ctx.moveTo(hx+2,hy-7); ctx.quadraticCurveTo(hx+5,hy-8,hx+7,hy-6); ctx.stroke();
  ctx.fillStyle='#14100a';
  circle(hx-11,hy-2.2,2.5); ctx.fill(); circle(hx+3,hy-3.2,2.2); ctx.fill();
  ctx.fillStyle='#fff'; circle(hx-12,hy-3.4,0.9); ctx.fill(); circle(hx+2.1,hy-4.3,0.8); ctx.fill();
  ctx.strokeStyle='#232b1a'; ctx.lineWidth=3.4; ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(hx-16,hy-12); ctx.lineTo(hx-4,hy-8.5);
  ctx.moveTo(hx+12,hy-12); ctx.lineTo(hx+1,hy-8.5);
  ctx.stroke();
  // clenched grimace: teeth grid
  ctx.save(); ctx.translate(hx-4,hy+11.5); ctx.rotate(-0.08);
  ctx.fillStyle='#f2e8d2';
  ctx.beginPath(); ctx.ellipse(0,0,9.5,5.6,0,0,Math.PI*2); ctx.fill();
  ctx.clip();
  ctx.strokeStyle='rgba(90,70,40,0.75)'; ctx.lineWidth=1.1;
  ctx.beginPath();
  ctx.moveTo(-9.5,0.4); ctx.lineTo(9.5,0.4);
  for(let i=-2;i<=2;i++){ ctx.moveTo(i*3.6,-5.5); ctx.lineTo(i*3.6,5.5); }
  ctx.stroke();
  ctx.fillStyle='rgba(120,30,20,0.55)'; ctx.fillRect(-9.5,2.6,19,3);
  ctx.restore();
  ctx.strokeStyle='#2c2013'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.ellipse(hx-4,hy+11.5,9.5,5.6,-0.08,0,Math.PI*2); ctx.stroke();
  ctx.strokeStyle='rgba(50,60,40,0.7)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(hx-17,hy+4); ctx.quadraticCurveTo(hx-20,hy+8,hx-16,hy+10); ctx.stroke();
  if(z.hitFlash>0){ ctx.fillStyle=`rgba(255,255,255,${clamp(z.hitFlash*4,0,0.45)})`;
    ellipse(fx,fy-100,42,88); ctx.fill(); }
  if(slowed){
    ctx.fillStyle='rgba(255,255,255,0.92)'; ctx.strokeStyle='#7fc4ea'; ctx.lineWidth=1.2;
    [[hx-8,hy-25],[hx+7,hy-26],[fx-22,fy-142]].forEach(pt=>{ ctx.beginPath();
      ctx.moveTo(pt[0]-4,pt[1]+5); ctx.lineTo(pt[0],pt[1]-7); ctx.lineTo(pt[0]+4,pt[1]+5); ctx.lineTo(pt[0],pt[1]+1);
      ctx.closePath(); ctx.fill(); ctx.stroke(); });
  }
}


function drawSkyStrip(){
  const g=ctx.createLinearGradient(0,GY-18,0,GY);
  g.addColorStop(0,'#a8d8f5'); g.addColorStop(0.6,'#cdeffd'); g.addColorStop(1,'#e4f5da');
  ctx.fillStyle=g; ctx.fillRect(0,GY-18,W,18);
  // layered distant tree canopy
  ctx.fillStyle='#6f9f4c';
  for(let x=GX;x<GRID_R;x+=46){ circle(x+19,GY-4,16); ctx.fill(); }
  ctx.fillStyle='#84b85e';
  for(let x=GX;x<GRID_R;x+=46){ circle(x+13,GY-8,11); ctx.fill(); circle(x+26,GY-7,9); ctx.fill(); }
  ctx.fillStyle='rgba(220,245,180,0.55)';
  for(let x=GX+8;x<GRID_R;x+=46){ circle(x,GY-11,3); ctx.fill(); }
  // neighbour rooftop with shingles + chimney
  ctx.fillStyle='#b8a888'; ctx.fillRect(GRID_R+60,GY-19,56,19);
  ctx.strokeStyle='rgba(120,105,80,0.6)'; ctx.lineWidth=1.2;
  for(let x=GRID_R+68;x<GRID_R+116;x+=12){ ctx.beginPath(); ctx.moveTo(x,GY-19); ctx.lineTo(x,GY); ctx.stroke(); }
  ctx.fillStyle='#7a4a3a';
  ctx.beginPath(); ctx.moveTo(GRID_R+54,GY-19); ctx.lineTo(GRID_R+88,GY-31); ctx.lineTo(GRID_R+122,GY-19); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='rgba(90,45,30,0.7)'; ctx.lineWidth=1.4;
  for(let i=1;i<4;i++){ const yy=GY-19-i*3.4, half=34-i*8.6;
    ctx.beginPath(); ctx.moveTo(GRID_R+88-half,yy); ctx.lineTo(GRID_R+88+half,yy); ctx.stroke(); }
  ctx.fillStyle='#9a8f7a'; ctx.fillRect(GRID_R+100,GY-28,9,11);
  ctx.fillStyle='#6d96ad'; ctx.fillRect(GRID_R+76,GY-14,14,10);
  ctx.fillStyle='rgba(255,255,255,0.55)'; ctx.fillRect(GRID_R+76,GY-14,14,3.5);
  ctx.strokeStyle='#5d7d90'; ctx.lineWidth=1.3; ctx.strokeRect(GRID_R+76,GY-14,14,10);
}
function drawHouseAndStreet(){
  // ---- street (right): asphalt with speckle + gradient ----
  const ag=ctx.createLinearGradient(GRID_R,GY,GRID_R+40,GY+300);
  ag.addColorStop(0,'#77787e'); ag.addColorStop(0.5,'#68696e'); ag.addColorStop(1,'#55565a');
  ctx.fillStyle=ag; ctx.fillRect(GRID_R,GY-18,W-GRID_R,H-GY+18);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fillRect(GRID_R,GY-18,W-GRID_R,200);
  ctx.fillStyle='rgba(0,0,0,0.12)';
  ellipse(GRID_R+58,GY+170,20,9); ctx.fill(); ellipse(GRID_R+95,GY+330,15,7); ctx.fill();
  // deterministic asphalt speckle
  for(let i=0;i<90;i++){
    const sx=GRID_R+((i*613)%120), sy=GY-10+((i*389)%452);
    ctx.fillStyle=i%3?'rgba(255,255,255,0.10)':'rgba(0,0,0,0.16)';
    circle(sx,sy,i%4===0?1.8:1.1); ctx.fill();
  }
  ctx.strokeStyle='rgba(45,45,50,0.55)'; ctx.lineWidth=1.6; ctx.lineCap='round';
  for(const pts of cracks){ ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i][0],pts[i][1]); ctx.stroke(); }
  ctx.strokeStyle='rgba(255,255,255,0.14)'; ctx.lineWidth=1;
  for(const pts of cracks){ ctx.beginPath(); ctx.moveTo(pts[0][0]+1.2,pts[0][1]+1.2);
    for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i][0]+1.2,pts[i][1]+1.2); ctx.stroke(); }
  // curb stones with bevel
  ctx.fillStyle='#a49f8f'; ctx.fillRect(GRID_R-9,GY-18,9,H-GY+18);
  ctx.fillStyle='rgba(255,255,255,0.35)'; ctx.fillRect(GRID_R-9,GY-18,2.4,H-GY+18);
  ctx.fillStyle='rgba(0,0,0,0.20)'; ctx.fillRect(GRID_R-2.4,GY-18,2.4,H-GY+18);
  ctx.strokeStyle='rgba(80,76,66,0.65)'; ctx.lineWidth=1.4;
  for(let y=GY-18;y<H;y+=34){ ctx.beginPath(); ctx.moveTo(GRID_R-9,y); ctx.lineTo(GRID_R,y); ctx.stroke(); }
  // dead twigs at curb base
  ctx.strokeStyle='#5d4630'; ctx.lineWidth=1.8; ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(GRID_R+10,GY+118); ctx.quadraticCurveTo(GRID_R+20,GY+104,GRID_R+28,GY+100);
  ctx.moveTo(GRID_R+17,GY+108); ctx.lineTo(GRID_R+24,GY+94);
  ctx.moveTo(GRID_R+6,GY+300); ctx.quadraticCurveTo(GRID_R+14,GY+288,GRID_R+24,GY+286);
  ctx.moveTo(GRID_R+11,GY+294); ctx.lineTo(GRID_R+18,GY+282);
  ctx.stroke();
  // ---- mailbox ----
  {
    const mx=GRID_R+62, my=GY+6;
    ctx.fillStyle='rgba(0,0,0,0.22)';
    ellipse(mx+16,my+44,17,4); ctx.fill();
    ctx.fillStyle='#4c4f55'; ctx.fillRect(mx+13,my+22,6,22);
    ctx.fillStyle='rgba(255,255,255,0.25)'; ctx.fillRect(mx+13,my+22,1.8,22);
    const mb=ctx.createLinearGradient(mx,my,mx,my+24);
    mb.addColorStop(0,'#4a74b8'); mb.addColorStop(0.5,'#3a5a8c'); mb.addColorStop(1,'#2b4470');
    ctx.fillStyle=mb;
    ctx.beginPath();
    ctx.moveTo(mx,my+22); ctx.lineTo(mx,my+10);
    ctx.arc(mx+15,my+10,15,Math.PI,0);
    ctx.lineTo(mx+30,my+22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#1f3252'; ctx.lineWidth=2; ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.4)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(mx+15,my+10,11.5,Math.PI*1.15,Math.PI*1.65); ctx.stroke();
    ctx.fillStyle='#243d5e'; circle(mx+15,my+8,3); ctx.fill();
    ctx.fillStyle='#c23b22'; rr(mx+27,my-6,5,14,2); ctx.fill();
    ctx.fillStyle='#e0573f'; rr(mx+27,my-6,5,5,2); ctx.fill();
    ctx.fillStyle='#f5f0e6'; rr(mx+6,my+18,18,7,2); ctx.fill();
    ctx.strokeStyle='rgba(36,61,94,0.7)'; ctx.lineWidth=1; ctx.strokeRect(mx+6,my+18,18,7);
  }
  // ---- house wall (left): siding planks ----
  ctx.fillStyle='#ddcdb0'; ctx.fillRect(0,GY-18,GX,H-GY+18);
  for(let y=GY-18;y<H-GY+18;y+=15){
    ctx.fillStyle='rgba(255,255,255,0.16)'; ctx.fillRect(0,y,GX,4);
    ctx.fillStyle='rgba(120,105,75,0.28)'; ctx.fillRect(0,y+11,GX,4);
    ctx.strokeStyle='rgba(150,135,100,0.5)'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(0,y+15); ctx.lineTo(GX,y+15); ctx.stroke();
  }
  ctx.fillStyle='rgba(150,130,95,0.5)'; ctx.fillRect(GX-5,GY-18,5,H-GY+18);
  const win=(wy)=>{
    ctx.fillStyle='rgba(0,0,0,0.16)'; rr(23,wy+4,52,60,4); ctx.fill();
    ctx.fillStyle='#f7f3e6'; rr(19,wy-2,54,64,4); ctx.fill();
    ctx.strokeStyle='#7a6a4c'; ctx.lineWidth=2.6; rr(19,wy-2,54,64,4); ctx.stroke();
    ctx.strokeStyle='#a68f66'; ctx.lineWidth=1.2; rr(22,wy+1,48,58,3); ctx.stroke();
    const gl=ctx.createLinearGradient(24,wy+4,68,wy+56);
    gl.addColorStop(0,'#9cc8e8'); gl.addColorStop(0.5,'#6ea8d4'); gl.addColorStop(1,'#4d84b4');
    ctx.fillStyle=gl; ctx.fillRect(24,wy+4,44,52);
    // diagonal glass reflection
    ctx.fillStyle='rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.moveTo(28,wy+30); ctx.lineTo(40,wy+4); ctx.lineTo(48,wy+4); ctx.lineTo(36,wy+34); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(42,wy+40); ctx.lineTo(50,wy+24); ctx.lineTo(55,wy+24); ctx.lineTo(47,wy+42); ctx.closePath(); ctx.fill();
    // curtain valance
    ctx.fillStyle='#c96a5a'; ctx.fillRect(24,wy+4,44,9);
    ctx.fillStyle='#b05748';
    for(let x=24;x<68;x+=11){ ctx.beginPath(); ctx.arc(x+5.5,wy+13,5.5,0,Math.PI); ctx.fill(); }
    ctx.fillStyle='#8f4438'; ctx.fillRect(24,wy+4,44,1.8);
    // mullions + sill
    ctx.fillStyle='#f7f3e6'; ctx.fillRect(19,wy+28,54,4.5); ctx.fillRect(43.5,wy-2,5,64);
    ctx.strokeStyle='rgba(120,105,75,0.55)'; ctx.lineWidth=1;
    ctx.strokeRect(19,wy-2,54,64);
    ctx.fillStyle='#e2d5b4'; rr(15,wy+60,62,6,3); ctx.fill();
    ctx.strokeStyle='#97835c'; ctx.lineWidth=1.4; rr(15,wy+60,62,6,3); ctx.stroke();
    // flower box under sill
    ctx.fillStyle='#7c4a2e'; rr(22,wy+66,48,10,3); ctx.fill();
    ctx.strokeStyle='#54331e'; ctx.lineWidth=1.4; rr(22,wy+66,48,10,3); ctx.stroke();
    for(let i=0;i<6;i++){
      ctx.fillStyle='#4c8f2e'; circle(28+i*8,wy+64,4.4); ctx.fill();
      ctx.fillStyle=i%2?'#e8b23a':'#d9574a'; circle(28+i*8,wy+62,2); ctx.fill();
    }
  };
  win(GY+112); win(GY+292);
  // ---- door ----
  {
    const dx=16, dy=GY+344, dw=56, dh=106;
    ctx.fillStyle='rgba(0,0,0,0.18)'; rr(dx+3,dy+5,dw,dh,5); ctx.fill();
    const dg=ctx.createLinearGradient(dx,dy,dx+dw,dy);
    dg.addColorStop(0,'#9a6a3b'); dg.addColorStop(0.45,'#8a6134'); dg.addColorStop(1,'#6e4a26');
    ctx.fillStyle=dg; rr(dx,dy,dw,dh,5); ctx.fill();
    ctx.strokeStyle='#4a3212'; ctx.lineWidth=2.6; rr(dx,dy,dw,dh,5); ctx.stroke();
    const panel=(px2,py2,pw2,ph2)=>{
      ctx.strokeStyle='rgba(40,24,8,0.65)'; ctx.lineWidth=2; rr(px2,py2,pw2,ph2,3); ctx.stroke();
      ctx.strokeStyle='rgba(255,220,170,0.4)'; ctx.lineWidth=1.2;
      ctx.beginPath(); ctx.moveTo(px2+2,py2+ph2-2); ctx.lineTo(px2+2,py2+3); ctx.lineTo(px2+pw2-2,py2+3); ctx.stroke();
    };
    panel(dx+9,dy+10,dw-18,34); panel(dx+9,dy+54,dw-18,42);
    // wood grain streaks
    ctx.strokeStyle='rgba(60,38,14,0.35)'; ctx.lineWidth=1.2;
    for(const off of [14,24,38,48]){ ctx.beginPath(); ctx.moveTo(dx+off,dy+4);
      ctx.quadraticCurveTo(dx+off+2,dy+dh/2,dx+off-1,dy+dh-4); ctx.stroke(); }
    // mail slot + knob
    ctx.fillStyle='#c9a35c'; rr(dx+14,dy+48,28,6,3); ctx.fill();
    ctx.strokeStyle='#8a6420'; ctx.lineWidth=1.2; rr(dx+14,dy+48,28,6,3); ctx.stroke();
    const kg=ctx.createRadialGradient(dx+dw-12,dy+62,1,dx+dw-11,dy+63,6);
    kg.addColorStop(0,'#ffe9a8'); kg.addColorStop(1,'#b8862e');
    ctx.fillStyle=kg; circle(dx+dw-11,dy+63,5); ctx.fill();
    ctx.strokeStyle='#7a5814'; ctx.lineWidth=1.2; circle(dx+dw-11,dy+63,5); ctx.stroke();
    ctx.fillStyle='#4a3208'; circle(dx+dw-11,dy+63,1.5); ctx.fill();
    // doormat
    ctx.fillStyle='#8f3a30'; rr(dx-2,GY+448,dw+6,10,3); ctx.fill();
    ctx.strokeStyle='#6e2a22'; ctx.lineWidth=1.3; rr(dx-2,GY+448,dw+6,10,3); ctx.stroke();
    ctx.strokeStyle='rgba(255,220,190,0.4)'; ctx.lineWidth=1;
    ctx.strokeRect(dx+3,GY+451,dw-2,4);
  }
  // porch roof: shingle scallops + shadow
  ctx.fillStyle='#7a4a3a'; ctx.fillRect(0,GY-18,GX,15);
  ctx.fillStyle='#8a563f';
  for(let x=0;x<GX;x+=18){ ctx.beginPath(); ctx.arc(x+9,GY-3,9,0,Math.PI); ctx.fill(); }
  ctx.fillStyle='rgba(255,210,180,0.3)'; ctx.fillRect(0,GY-18,GX,3);
  const psh=ctx.createLinearGradient(0,GY-3,0,GY+26);
  psh.addColorStop(0,'rgba(40,35,20,0.30)'); psh.addColorStop(1,'rgba(40,35,20,0)');
  ctx.fillStyle=psh; ctx.fillRect(0,GY-3,GX,29);
  // wall shadow onto lawn edge
  const sh=ctx.createLinearGradient(GX-26,0,GX+6,0);
  sh.addColorStop(0,'rgba(40,50,20,0.20)'); sh.addColorStop(1,'rgba(40,50,20,0)');
  ctx.fillStyle=sh; ctx.fillRect(GX-26,GY,32,CH*ROWS);
  // ---- bottom sidewalk: concrete slabs ----
  const sg2=ctx.createLinearGradient(0,GRID_B,0,H);
  sg2.addColorStop(0,'#b3ac9c'); sg2.addColorStop(1,'#9a947f');
  ctx.fillStyle=sg2; ctx.fillRect(0,GRID_B,W,H-GRID_B);
  ctx.fillStyle='rgba(255,255,255,0.25)'; ctx.fillRect(0,GRID_B,W,3);
  for(let i=0;i<40;i++){
    const sx=(i*211)%W, sy=GRID_B+4+((i*97)%36);
    ctx.fillStyle=i%3?'rgba(0,0,0,0.10)':'rgba(255,255,255,0.18)';
    circle(sx,sy,1.3); ctx.fill();
  }
  ctx.strokeStyle='rgba(85,80,65,0.75)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(0,GRID_B); ctx.lineTo(W,GRID_B); ctx.stroke();
  ctx.lineWidth=1.5;
  for(let x=30;x<W;x+=86){ ctx.beginPath(); ctx.moveTo(x,GRID_B+3); ctx.lineTo(x,H); ctx.stroke(); }
  ctx.strokeStyle='rgba(255,255,255,0.20)';
  for(let x=34;x<W;x+=86){ ctx.beginPath(); ctx.moveTo(x,GRID_B); ctx.lineTo(x,H); ctx.stroke(); }
}
function drawLawn(){
  ctx.fillStyle='rgba(60,55,40,0.45)'; ctx.fillRect(GX-2,GY-2,GRID_R-GX+5,GRID_B-GY+6);
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const x=GX+c*CW, y=GY+r*CH;
    const light=((r+c)%2===0);
    const g=ctx.createLinearGradient(x,y,x,y+CH);
    if(light){ g.addColorStop(0,'#a9d65c'); g.addColorStop(0.5,'#97c94e'); g.addColorStop(1,'#84b53d'); }
    else { g.addColorStop(0,'#8fc743'); g.addColorStop(0.5,'#7fb53a'); g.addColorStop(1,'#6da331'); }
    ctx.fillStyle=g; ctx.fillRect(x,y,CW,CH);
    // row shadow at bottom, highlight at top (mowed ridge)
    ctx.fillStyle='rgba(0,55,0,0.15)'; ctx.fillRect(x,y+CH-6,CW,6);
    ctx.fillStyle='rgba(255,255,230,0.10)'; ctx.fillRect(x,y,CW,3.5);
    // grass blades: fans of 3 tapered strokes
    const arr=cellSpeck[r*COLS+c]; ctx.lineCap='round';
    for(let i=0;i<arr.length;i++){ const s=arr[i];
      if(s.k<0.62){
        const bx=x+s.dx, by=y+s.dy;
        ctx.lineWidth=1.5;
        for(let b=-1;b<=1;b++){
          ctx.strokeStyle=b===0?'rgba(52,105,22,0.5)':'rgba(70,130,32,0.45)';
          ctx.beginPath(); ctx.moveTo(bx+b*1.6,by);
          ctx.quadraticCurveTo(bx+b*2.6,by-s.len*0.6,bx+b*3.4-b*0.8,by-s.len); ctx.stroke();
        }
      } else { ctx.fillStyle='rgba(255,255,240,0.16)'; circle(x+s.dx,y+s.dy,1.2); ctx.fill(); } }
  }
  for(const f of clover){
    ctx.fillStyle=f.c;
    circle(f.x-1.6,f.y+0.8,1.5); ctx.fill(); circle(f.x+1.6,f.y+0.8,1.5); ctx.fill(); circle(f.x,f.y-1.5,1.5); ctx.fill();
    ctx.fillStyle='#ffd94d'; circle(f.x,f.y,0.9); ctx.fill();
  }
  const lg=ctx.createLinearGradient(0,GY,0,GRID_B);
  lg.addColorStop(0,'rgba(255,255,220,0.07)'); lg.addColorStop(1,'rgba(0,50,0,0.08)');
  ctx.fillStyle=lg; ctx.fillRect(GX,GY,GRID_R-GX,GRID_B-GY);
  ctx.strokeStyle='#527a28'; ctx.lineWidth=3.5; ctx.strokeRect(GX,GY,GRID_R-GX,GRID_B-GY);
  ctx.strokeStyle='rgba(200,240,150,0.35)'; ctx.lineWidth=1.2;
  ctx.strokeRect(GX+2.5,GY+2.5,GRID_R-GX-5,GRID_B-GY-5);
}
function drawMower(m){
  if(m.state==='gone') return;
  const fy=feetYOf(m.row)+8, x=m.x;
  const vib=m.state==='running'?Math.sin(tGlobal*46+m.row)*0.7:0;
  ctx.save(); ctx.translate(x,fy+vib); ctx.lineJoin='round';
  // handle
  ctx.lineCap='round';
  ctx.strokeStyle='#26262a'; ctx.lineWidth=5;
  ctx.beginPath(); ctx.moveTo(-6,-15); ctx.quadraticCurveTo(-25,-30,-36,-27); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(-7,-16); ctx.quadraticCurveTo(-25,-29,-34,-27); ctx.stroke();
  ctx.fillStyle='#17171a'; rr(-42,-31,12,6,3); ctx.fill();
  // deck: shaded red trapezoid
  const g=ctx.createLinearGradient(0,-22,0,2);
  g.addColorStop(0,'#e85a44'); g.addColorStop(0.45,'#d13a28'); g.addColorStop(1,'#9c2415');
  ctx.fillStyle=g;
  ctx.beginPath();
  ctx.moveTo(-17,-8); ctx.lineTo(-15,-20); ctx.quadraticCurveTo(0,-25,15,-20);
  ctx.lineTo(19,-8); ctx.quadraticCurveTo(0,-3,-17,-8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#6e1a10'; ctx.lineWidth=1.9; ctx.stroke();
  ctx.fillStyle='rgba(255,200,170,0.5)'; ellipse(-6,-19,9,2.6,-0.15); ctx.fill();
  // discharge chute (front)
  ctx.fillStyle='#a52a1c';
  ctx.beginPath(); ctx.moveTo(12,-14); ctx.lineTo(21,-12); ctx.lineTo(20,-5); ctx.lineTo(11,-7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#6e1a10'; ctx.lineWidth=1.4; ctx.stroke();
  // engine block with cooling fins
  const eg=ctx.createLinearGradient(-10,-29,6,-18);
  eg.addColorStop(0,'#9aa0a8'); eg.addColorStop(1,'#6d727a');
  ctx.fillStyle=eg; rr(-10,-29,17,12,3); ctx.fill();
  ctx.strokeStyle='#454a51'; ctx.lineWidth=1.6; rr(-10,-29,17,12,3); ctx.stroke();
  ctx.strokeStyle='rgba(50,54,60,0.7)'; ctx.lineWidth=1.3;
  for(let i=0;i<3;i++){ ctx.beginPath(); ctx.moveTo(-8,-26+i*3.4); ctx.lineTo(5,-26+i*3.4); ctx.stroke(); }
  ctx.fillStyle='#ffd94d'; circle(1,-24,3.1); ctx.fill();
  ctx.strokeStyle='#a8790f'; ctx.lineWidth=1.1; circle(1,-24,3.1); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.8)'; circle(0,-25.2,1.1); ctx.fill();
  // wheels with tread + hub
  const wheel=(wx,wy)=>{
    ctx.fillStyle='#1b1b1e'; circle(wx,wy,6.4); ctx.fill();
    ctx.strokeStyle='#000'; ctx.lineWidth=1.2; circle(wx,wy,6.4); ctx.stroke();
    ctx.strokeStyle='#3a3a40'; ctx.lineWidth=1.4; ctx.lineCap='round';
    for(let i=0;i<6;i++){ const a=i/6*Math.PI*2+(m.state==='running'?tGlobal*14:0.4);
      ctx.beginPath(); ctx.moveTo(wx+Math.cos(a)*4.4,wy+Math.sin(a)*4.4);
      ctx.lineTo(wx+Math.cos(a)*6,wy+Math.sin(a)*6); ctx.stroke(); }
    ctx.fillStyle='#9aa0a8'; circle(wx,wy,2.6); ctx.fill();
    ctx.fillStyle='#555b62'; circle(wx,wy,1.1); ctx.fill();
  };
  wheel(-9,-3); wheel(12,-3);
  ctx.restore();
}
function drawSunToken(s){
  let alpha=1;
  if(s.state==='idle'&&s.ttl<2.5) alpha=Math.sin(tGlobal*18)>0?0.35:0.95;
  let scale=1+Math.sin(tGlobal*3+s.phase)*0.06;
  if(s.state==='collect') scale=lerp(1,0.35,clamp(s.collectT,0,1));
  ctx.save(); ctx.translate(s.x,s.y); ctx.scale(scale,scale); ctx.globalAlpha=alpha; ctx.lineJoin='round';
  const gl=ctx.createRadialGradient(0,0,4,0,0,38);
  gl.addColorStop(0,'rgba(255,230,140,0.55)'); gl.addColorStop(1,'rgba(255,225,120,0)');
  ctx.fillStyle=gl; circle(0,0,38); ctx.fill();
  // alternating rays with outline
  for(let i=0;i<12;i++){
    const a=(i/12)*Math.PI*2+tGlobal*0.4;
    const R=i%2?27:32;
    ctx.save(); ctx.rotate(a);
    const rg=ctx.createLinearGradient(12,0,R,0);
    rg.addColorStop(0,'#ffb52e'); rg.addColorStop(1,'#ff9d1e');
    ctx.fillStyle=rg; ctx.strokeStyle='#d97c00'; ctx.lineWidth=1.1;
    ctx.beginPath(); ctx.moveTo(13,-5.5); ctx.lineTo(R,0); ctx.lineTo(13,5.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  const g=ctx.createRadialGradient(-7,-8,3,0,0,22);
  g.addColorStop(0,'#fff6bc'); g.addColorStop(0.45,'#ffd94d'); g.addColorStop(0.8,'#ffb52e'); g.addColorStop(1,'#ff9d1e');
  ctx.fillStyle=g; circle(0,0,20); ctx.fill();
  ctx.strokeStyle='#d97c00'; ctx.lineWidth=2.2; circle(0,0,20); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,235,0.75)'; ctx.lineWidth=2.2;
  ctx.beginPath(); ctx.arc(0,0,15.5,-2.5,-1.5); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,0.85)';
  const tw=0.6+0.4*Math.sin(tGlobal*5+s.phase);
  ctx.save(); ctx.globalAlpha*=tw;
  ctx.beginPath();
  ctx.moveTo(-9,-10); ctx.lineTo(-7.2,-7); ctx.lineTo(-4,-8.2); ctx.lineTo(-6,-5.2); ctx.lineTo(-3.4,-3.4);
  ctx.lineTo(-6.6,-2.8); ctx.lineTo(-6,-6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}



function drawExplosion(e){
  const p=clamp(e.t/e.life,0,1);
  const cherry=e.type==='cherry';
  ctx.save(); ctx.translate(e.x,e.y); ctx.lineJoin='round';
  const R=(cherry?98:62)*(0.3+p*0.95);
  const rot=p*0.35;
  const star=(rrF,rot2,col1,col2,col3,alpha)=>{
    const g=ctx.createRadialGradient(0,0,2,0,0,rrF);
    g.addColorStop(0,col1); g.addColorStop(0.55,col2); g.addColorStop(1,col3);
    ctx.globalAlpha=alpha; ctx.fillStyle=g; ctx.strokeStyle='rgba(122,52,4,0.7)'; ctx.lineWidth=2;
    ctx.beginPath();
    for(let i=0;i<18;i++){
      const ang=rot2+(i/18)*Math.PI*2;
      const rad=rrF*(i%2===0?1:(0.52+((i*37)%10)/38));
      const px=Math.cos(ang)*rad, py=Math.sin(ang)*rad*0.82;
      if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha=1;
  };
  if(cherry){ star(R,rot,'#ffb52e','#ff7a2e','#e85d10',1-p*0.55);
    star(R*0.62,rot+0.4,'#ffe98a','#ffb52e','#ff8a2e',1-p*0.3); }
  else { star(R,rot,'#dcb27c','#b57e3e','#8a5a26',1-p*0.5);
    star(R*0.6,rot+0.4,'#ecc493','#c99e62','#a8763a',1-p*0.25); }
  const cg=ctx.createRadialGradient(-R*0.12,-R*0.14,2,0,0,R*0.34);
  cg.addColorStop(0,'rgba(255,252,230,0.95)'); cg.addColorStop(0.6,cherry?'rgba(255,200,90,0.8)':'rgba(230,190,120,0.8)');
  cg.addColorStop(1,'rgba(255,180,80,0)');
  ctx.fillStyle=cg; circle(0,0,R*0.34); ctx.fill();
  if(cherry){
    ctx.fillStyle=`rgba(205,205,205,${0.75*(1-p)})`;
    circle(-R*0.28,-R*0.55-p*30,R*0.3); ctx.fill();
    circle(R*0.05,-R*0.78-p*42,R*0.24); ctx.fill();
    circle(R*0.34,-R*0.6-p*34,R*0.19); ctx.fill();
    ctx.fillStyle=`rgba(240,240,240,${0.5*(1-p)})`;
    circle(-R*0.34,-R*0.62-p*30,R*0.12); ctx.fill();
  }
  ctx.rotate(-0.08*p);
  ctx.font=`900 ${Math.round(30+p*16)}px "Creepster",Impact,sans-serif`;
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
  ctx.lineWidth=7; ctx.strokeStyle='#4a1500'; ctx.strokeText(e.text,0,0);
  const tg=ctx.createLinearGradient(0,-16,0,14);
  tg.addColorStop(0,'#fff3b0'); tg.addColorStop(1,'#ffb52e');
  ctx.fillStyle=tg; ctx.fillText(e.text,0,0);
  ctx.restore();
}

/* ===================== texture baking (Phaser canvas textures) ===================== */
function bakeTex(scene, key, w, h, fn) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h);
  const c = tex.getContext();
  const prev = ctx; ctx = c;
  try { fn(c); } finally { ctx = prev; }
  tex.refresh();
  return key;
}
function fakePlant(type, tG) {
  return { type, row: 2, col: 4, x: cellCX(4), baseY: feetYOf(2) + 4,
    hp: 300, maxHp: 300, phase: 1.1, shootTimer: 0.5, sunTimer: 6, armTimer: 0, armed: true,
    fuse: 0.45, burstLeft: 0, burstTimer: 0, lobTimer: 1, chewT: 0, biteT: 0, recoil: 0, glow: 0,
    hitT: 0, popT: 9, lookDir: 1, lookT: 2, jumping: false, jumpT: 0, jumpDX: 0, jumpH: 0, jumpToX: 0, dead: false, tGlobal: (tG === undefined ? 1.2 : tG) };
}
function fakeZombie(type, opts) {
  opts = opts || {};
  const z = { type, row: (opts.row !== undefined ? opts.row : 2), x: cellCX(4),
    hp: 1000, maxHp: 1000, accHp: 0, accMax: 0, speed: 17, reach: 38, hitW: 24,
    scaleF: type === 'imp' ? 0.55 : 1, slowed: 0, animT: (opts.animT !== undefined ? opts.animT : 0.8),
    eatT: 0, eating: !!opts.eating, target: null, state: 'walk', stateT: 0, vaultT: 0,
    vaulted: type !== 'pole', paper: type === 'newspaper' ? 165 : 0, enraged: !!opts.enraged,
    impThrown: false, throwT: 0, fromX: 0, toX: 0, throwX: 0, throwY: 0, hitFlash: 0,
    deathT: 0, corpseTimer: 0.3, phase: 2.2 };
  if (type === 'cone') { z.accHp = 330; z.accMax = 330; }
  if (type === 'bucket') { z.accHp = 940; z.accMax = 940; }
  if (type === 'football') { z.accHp = 1290; z.accMax = 1290; z.reach = 40; }
  if (type === 'flag') { z.speed = 22; }
  if (type === 'pole' && opts.postVault) z.vaulted = true;
  if (type === 'gargantuar') { z.hp = 3000; z.maxHp = 3000; z.reach = 62; z.hitW = 40; }
  return z;
}
/* Bake one plant figure (origin = cell centre-x, feet line). Plant art is
   drawn around baseY=feetYOf(row)+4 in board coords; we translate so that
   the figure origin lands at (w/2, h-14). */
function bakePlant(scene, type, suffix, animT) {
  const key = 'plant_' + type + suffix;
  const w = 240, h = 260;
  bakeTex(scene, key, w, h, (c) => {
    c.scale(2, 2);
    const p = fakePlant(type, animT === undefined ? 1.2 : animT);
    p.x = w / 4; p.baseY = h / 2 - 7;
    if (type === 'cherrybomb') p.fuse = 0.45;
    if (type === 'potatomine') p.armed = true;
    if (type === 'chomper') { p.chewT = 0; p.biteT = 0; }
    if (type === 'squash') { p.jumping = false; p.jumpDX = 0; p.jumpH = 0; }
    if (type === 'sunflower') p.glow = 0;
    try { drawPlantFigure(p, p.tGlobal); } catch (e) { if (window.__PVZ_DEBUG__) console.error(e); }
  });
  return key;
}
function bakePlantIcon(scene, type) {
  const key = 'icon_' + type;
  const w = 200, h = 240;
  bakeTex(scene, key, w, h, (c) => {
    c.scale(2, 2);
    const p = fakePlant(type, 1.2);
    p.x = w / 4; p.baseY = 100;
    if (type === 'cherrybomb') p.fuse = 0.45;
    if (type === 'potatomine') p.armed = true;
    if (type === 'chomper') { p.chewT = 0; p.biteT = 0; }
    if (type === 'squash') { p.jumping = false; p.jumpDX = 0; p.jumpH = 0; }
    try { drawPlantFigure(p, 1.2); } catch (e) {}
  });
  return key;
}
/* Bake one zombie walk frame. Figure is drawn in "feet" coords:
   drawZombieFigure(z, fx, fy) draws with feet at fy. We call it with
   fx=w/2 logical, fy=h-16 logical, then texture is 2x. */
function bakeZombie(scene, type, suffix, opts) {
  opts = opts || {};
  const key = 'zom_' + type + suffix;
  const garg = type === 'gargantuar';
  const w = garg ? 260 : (type === 'imp' ? 130 : 180);
  const h = garg ? 380 : (type === 'imp' ? 150 : 230);
  bakeTex(scene, key, w, h, (c) => {
    c.scale(2, 2);
    const z = fakeZombie(type, opts);
    const fx = w / 4, fy = h / 2 - 8;
    try { drawZombieFigure(z, fx, fy, 0); } catch (e) { if (window.__PVZ_DEBUG__) console.error(e); }
  });
  return key;
}
function bakeBackground(scene) {
  const key = 'lawn_bg';
  bakeTex(scene, key, W * 2, H * 2, (c) => {
    c.scale(2, 2);
    const skyG = c.createLinearGradient(0, 0, 0, GY);
    skyG.addColorStop(0, '#8ec9ef'); skyG.addColorStop(0.6, '#cdeffd'); skyG.addColorStop(1, '#e4f5da');
    c.fillStyle = skyG; c.fillRect(0, 0, W, GY + 2);
    c.fillStyle = '#87b8d9'; c.fillRect(0, 86, W, H - 86);
    try { drawSkyStrip(); } catch (e) {}
    try { drawHouseAndStreet(); } catch (e) {}
    try { drawLawn(); } catch (e) {}
  });
  return key;
}
function bakeMower(scene) {
  return bakeTex(scene, 'mower', 140, 110, (c) => {
    c.scale(2, 2);
    c.translate(-14, -144); // drawMower draws around (50, feetYOf(0)+8=189) -> lands at (36,45)
    try { drawMower({ row: 0, x: 50, state: 'idle' }); } catch (e) {}
  });
}
function bakeSun(scene) {
  return bakeTex(scene, 'sun_token', 110, 110, (c) => {
    c.scale(2, 2);
    const s = { x: 27.5, y: 27.5, state: 'idle', ttl: 9, t: 0, collectT: 0, phase: 0.6 };
    try { drawSunToken(s); } catch (e) {}
  });
}
function bakeSunSmall(scene) {
  return bakeTex(scene, 'sun_small', 34, 34, (c) => {
    c.scale(2, 2);
    c.translate(8.5, 8.5);
    c.fillStyle = '#ffb52e'; circle(0, 0, 6.5); c.fill();
    c.strokeStyle = '#e08a00'; c.lineWidth = 1.3; circle(0, 0, 6.5); c.stroke();
  });
}
function bakePea(scene) {
  bakeTex(scene, 'pea', 40, 40, (c) => {
    c.scale(2, 2); c.translate(10, 10);
    const g = c.createRadialGradient(-2, -2, 1, 0, 0, 9);
    g.addColorStop(0, '#c8f09a'); g.addColorStop(0.55, '#7ec850'); g.addColorStop(1, '#4c9427');
    c.fillStyle = g; circle(0, 0, 7.5); c.fill();
    c.strokeStyle = '#3c7a1c'; c.lineWidth = 1.2; circle(0, 0, 7.5); c.stroke();
    c.fillStyle = 'rgba(240,255,210,0.9)'; circle(-2.4, -2.8, 2.2); c.fill();
  });
  bakeTex(scene, 'pea_snow', 40, 40, (c) => {
    c.scale(2, 2); c.translate(10, 10);
    const g = c.createRadialGradient(-2, -2, 1, 0, 0, 9);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#a8e2ff'); g.addColorStop(1, '#4fb3e8');
    c.fillStyle = g; circle(0, 0, 7.5); c.fill();
    c.strokeStyle = '#2e7fb8'; c.lineWidth = 1.2; circle(0, 0, 7.5); c.stroke();
    c.fillStyle = '#ffffff'; circle(-2.4, -2.8, 2.2); c.fill();
  });
  bakeTex(scene, 'pea_fire', 44, 44, (c) => {
    c.scale(2, 2); c.translate(11, 11);
    const g = c.createRadialGradient(-2, -2, 1, 0, 0, 10);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#ffb52e'); g.addColorStop(1, '#ff6a1e');
    c.fillStyle = g; circle(0, 0, 8); c.fill();
    c.fillStyle = '#fff3b0'; circle(-2.6, -3, 2.4); c.fill();
  });
  bakeTex(scene, 'cabbage', 44, 44, (c) => {
    c.scale(2, 2); c.translate(11, 11); c.rotate(0.4);
    const g = c.createRadialGradient(-3, -4, 2, 0, 0, 13);
    g.addColorStop(0, '#c2ec9a'); g.addColorStop(0.6, '#8fd44f'); g.addColorStop(1, '#57a639');
    c.fillStyle = g; circle(0, 0, 9); c.fill();
    c.strokeStyle = '#3c7a1c'; c.lineWidth = 1.4; circle(0, 0, 9); c.stroke();
    c.strokeStyle = 'rgba(60,122,28,0.6)'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(0, 0, 5.5, 0.3, 2.6); c.stroke();
    c.beginPath(); c.arc(1, 1, 3, 2.8, 5.2); c.stroke();
  });
}
function bakePole(scene) {
  return bakeTex(scene, 'pole_drop', 260, 30, (c) => {
    c.scale(2, 2); c.translate(65, 8);
    c.strokeStyle = '#8a5f36'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-62, 0); c.lineTo(62, -3); c.stroke();
    c.strokeStyle = 'rgba(255,220,170,0.5)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-62, -1.5); c.lineTo(62, -4.5); c.stroke();
  });
}
function bakeExplosion(scene, kind) {
  const key = 'expl_' + kind;
  const size = kind === 'cherry' ? 480 : 320;
  return bakeTex(scene, key, size, size, (c) => {
    c.scale(2, 2); c.translate(size / 4, size / 4);
    const e = { x: 0, y: 0, t: 0.16, life: 0.65, type: kind, text: kind === 'cherry' ? 'POW!!' : 'SPUDOW!!' };
    try { drawExplosion(e); } catch (err) {}
  });
}
function bakeShovel(scene) {
  return bakeTex(scene, 'shovel', 90, 130, (c) => {
    c.scale(2, 2); c.translate(22.5, 32.5);
    c.strokeStyle = '#9a6a3f'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 16); c.lineTo(0, -16); c.stroke();
    c.fillStyle = '#b85f3d'; rr(-9, -24, 18, 10, 4); c.fill();
    c.strokeStyle = '#6e3520'; c.lineWidth = 1.6; rr(-9, -24, 18, 10, 4); c.stroke();
    c.fillStyle = '#b9bfc7';
    c.beginPath(); c.moveTo(-5, 12); c.lineTo(5, 12); c.lineTo(8, 22);
    c.quadraticCurveTo(0, 32, -8, 22); c.closePath(); c.fill();
    c.strokeStyle = '#6d727a'; c.lineWidth = 1.6; c.stroke();
  });
}
function bakeBrain(scene) {
  return bakeTex(scene, 'brain', 60, 60, (c) => {
    c.scale(2, 2); c.translate(15, 15);
    try { drawBrainIcon(0, 0, 1.15); } catch (e) {}
  });
}
function bakeShadow(scene) {
  return bakeTex(scene, 'shadow_blob', 120, 40, (c) => {
    c.scale(2, 2); c.translate(30, 10);
    c.fillStyle = 'rgba(30,60,10,0.3)';
    ellipse(0, 0, 26, 7); c.fill();
  });
}
function bakePlantUnarmed(scene) {
  const w = 240, h = 260;
  bakeTex(scene, 'plant_potatomine_unarmed', w, h, (c) => {
    c.scale(2, 2);
    const p = fakePlant('potatomine', 1.2);
    p.x = w / 4; p.baseY = h / 2 - 7; p.armed = false;
    try { drawPlantFigure(p, p.tGlobal); } catch (e) {}
  });
}
function bakeAll(scene) {
  const types = ['sunflower','peashooter','snowpea','repeater','wallnut','potatomine','cherrybomb','chomper','torchwood','cabbagepult','squash'];
  for (const tp of types) {
    bakePlant(scene, tp, '', 1.2);
    bakePlant(scene, tp, '_alt', 2.3);
    bakePlantIcon(scene, tp);
  }
  const ztypes = ['basic','flag','cone','newspaper','pole','bucket','football','gargantuar','imp'];
  for (const zp of ztypes) {
    bakeZombie(scene, zp, '_a', { animT: 0.8 });
    bakeZombie(scene, zp, '_b', { animT: 3.94 });
    bakeZombie(scene, zp, '_eat', { animT: 1.1, eating: true });
  }
  bakePlantUnarmed(scene);
  bakeZombie(scene, 'newspaper', '_rage', { animT: 0.8, enraged: true });
  bakeZombie(scene, 'pole', '_run', { animT: 0.8 });
  bakeBackground(scene);
  bakeMower(scene);
  bakeSun(scene);
  bakeSunSmall(scene);
  bakePea(scene);
  bakePole(scene);
  bakeExplosion(scene, 'cherry');
  bakeExplosion(scene, 'potato');
  bakeShovel(scene);
  bakeBrain(scene);
  bakeShadow(scene);
}
global.PVZPaint = { bakeTex, bakePlant, bakePlantIcon, bakeZombie, bakeBackground, bakeMower, bakeSun, bakeSunSmall,
  bakePea, bakePole, bakeExplosion, bakeShovel, bakeBrain, bakeShadow, bakeAll, fakePlant, fakeZombie };
})(typeof window !== 'undefined' ? window : globalThis);
