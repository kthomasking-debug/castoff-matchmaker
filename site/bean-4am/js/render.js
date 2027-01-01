'use strict';
// Raycaster renderer: textured walls (DDA), floor and ceiling casting, billboard sprites, particles, HUD text.
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const HALF = H / 2;
const PLANE_LEN = 0.66;

const flatCanvas = document.createElement('canvas');
flatCanvas.width = W;
flatCanvas.height = H;
const flatCtx = flatCanvas.getContext('2d');
const flatImg = flatCtx.createImageData(W, H);
const flat32 = new Uint32Array(flatImg.data.buffer);

const zBuf = new Float32Array(W);
const rdxArr = new Float32Array(W);
const rdyArr = new Float32Array(W);

const SHADE = [];
for (let i = 0; i <= 32; i++) SHADE.push(`rgba(14,6,26,${(i / 32).toFixed(3)})`);

// Pre-rendered vignette
const vignette = document.createElement('canvas');
vignette.width = W;
vignette.height = H;
(() => {
  const g = vignette.getContext('2d');
  const grad = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(8,2,16,0.55)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
})();

function drawFlats(dirX, dirY, planeX, planeY) {
  for (let x = 0; x < W; x++) {
    const camX = (2 * x) / W - 1;
    rdxArr[x] = dirX + planeX * camX;
    rdyArr[x] = dirY + planeY * camX;
  }
  const floorTex = Art.FLAT.floor;
  const ceilTex = Art.FLAT.ceil;
  const px = player.x;
  const py = player.y;
  for (let y = HALF | 0; y < H; y++) {
    const p = y - HALF + 0.5;
    const rowDist = HALF / p;
    const f = Math.max(0.1, 1 - rowDist / 11);
    const fy = H - 1 - y;
    const rowF = y * W;
    const rowC = fy * W;
    for (let x = 0; x < W; x++) {
      const wx = px + rdxArr[x] * rowDist;
      const wy = py + rdyArr[x] * rowDist;
      const tx = ((wx * 64) | 0) & 63;
      const ty = ((wy * 64) | 0) & 63;
      const ti = (ty << 6) | tx;
      let c = floorTex[ti];
      flat32[rowF + x] = 0xff000000 | ((((c >> 16) & 255) * f) << 16) | ((((c >> 8) & 255) * f) << 8) | ((c & 255) * f);
      c = ceilTex[ti];
      const fc = f * 0.85;
      flat32[rowC + x] = 0xff000000 | ((((c >> 16) & 255) * fc) << 16) | ((((c >> 8) & 255) * fc) << 8) | ((c & 255) * fc);
    }
  }
  flatCtx.putImageData(flatImg, 0, 0);
  ctx.drawImage(flatCanvas, 0, 0);
}

function drawWalls(dirX, dirY, planeX, planeY) {
  ctx.imageSmoothingEnabled = false;
  const mw = level.w;
  const mh = level.h;
  const map = level.map;
  for (let x = 0; x < W; x++) {
    const rdx = rdxArr[x];
    const rdy = rdyArr[x];
    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);
    const ddx = Math.abs(1 / rdx);
    const ddy = Math.abs(1 / rdy);
    let stepX;
    let stepY;
    let sdx;
    let sdy;
    if (rdx < 0) { stepX = -1; sdx = (player.x - mapX) * ddx; } else { stepX = 1; sdx = (mapX + 1 - player.x) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (player.y - mapY) * ddy; } else { stepY = 1; sdy = (mapY + 1 - player.y) * ddy; }
    let side = 0;
    let hit = 0;
    for (let i = 0; i < 64; i++) {
      if (sdx < sdy) { sdx += ddx; mapX += stepX; side = 0; } else { sdy += ddy; mapY += stepY; side = 1; }
      if (mapX < 0 || mapY < 0 || mapX >= mw || mapY >= mh) { hit = 1; break; }
      hit = map[mapY * mw + mapX];
      if (hit) break;
    }
    let perp = side === 0 ? sdx - ddx : sdy - ddy;
    if (perp < 0.05) perp = 0.05;
    zBuf[x] = perp;
    let wallX = side === 0 ? player.y + perp * rdy : player.x + perp * rdx;
    wallX -= Math.floor(wallX);
    let texX = (wallX * 64) | 0;
    if (side === 0 && rdx < 0) texX = 63 - texX;
    if (side === 1 && rdy > 0) texX = 63 - texX;
    const lineH = Math.min(H * 4, Math.floor(H / perp));
    const y0 = Math.floor((H - lineH) / 2);
    const tex = hit === 3 && player.hasKey ? Art.TEX.doorOpen : Art.TEX[hit];
    ctx.drawImage(tex, texX, 0, 1, 64, x, y0, 1, lineH);
    let a = Math.min(0.88, perp / 13);
    if (side) a = a + (1 - a) * 0.26;
    ctx.fillStyle = SHADE[Math.round(a * 32)];
    ctx.fillRect(x, y0, 1, lineH);
  }
}

function drawShadow(sx, floorY, w, ty) {
  const cx = Math.max(0, Math.min(W - 1, Math.floor(sx)));
  if (ty >= zBuf[cx]) return;
  ctx.fillStyle = 'rgba(0,0,0,0.33)';
  ctx.beginPath();
  ctx.ellipse(sx, floorY, w * 0.34, Math.max(1.5, w * 0.07), 0, 0, 7);
  ctx.fill();
}

function drawSprites(dirX, dirY, planeX, planeY, t) {
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const list = [];
  for (const e of entities) if (e.alive) list.push(e);
  for (const s of shots) list.push(s);
  for (const e of list) {
    const sx = e.x - player.x;
    const sy = e.y - player.y;
    e._tx = invDet * (dirY * sx - dirX * sy);
    e._ty = invDet * (-planeY * sx + planeX * sy);
  }
  list.sort((a, b) => b._ty - a._ty);

  for (const e of list) {
    const ty = e._ty;
    if (ty < 0.12) continue;
    const screenX = (W / 2) * (1 + e._tx / ty);
    const u = H / ty;
    let spr;
    let scale = 0.6;
    let z = 0;
    let dim = Math.max(0.4, 1 - ty / 14);
    let halo = null;
    const kind = e.type;
    if (ENEMY[kind]) {
      const def = ENEMY[kind];
      scale = def.scale;
      spr = Art.SPR[kind];
      if (e.hitFlash > 0 && Math.floor(t * 30) % 2 === 0) spr = spr.flash;
      else if (e.windup > 0 && Math.floor(t * 14) % 2 === 0) spr = spr.warn;
      else if (e.stun > 0 && Math.floor(t * 10) % 2 === 0) spr = spr.warn;
      if (kind === 'phone') z = 0.02 + Math.abs(Math.sin(t * 9 + e.x)) * 0.06;
      if (kind === 'camera') z = 0.16 + Math.sin(t * 3 + e.x * 2) * 0.05;
    } else if (kind === 'shot') {
      spr = e.kind === 'laser' ? Art.SPR.yarnLaser : e.kind === 'bounce' ? Art.SPR.yarnBounce : Art.SPR.yarn;
      scale = 0.2;
      z = 0.3;
      dim = 1;
    } else {
      spr = Art.SPR[kind];
      scale = kind === 'key' || kind === 'blankey' ? 0.5 : 0.42;
      z = 0.14 + Math.sin(t * 4 + e.x * 3) * 0.04;
      if (kind === 'mouse') { scale = 0.38; z = Math.abs(Math.sin(t * 40)) * 0.02; halo = '#f9a8d4'; } // on the floor, buzzing
      if (kind === 'key') halo = '#fde047';
      else if (kind === 'laser') halo = '#ef4444';
      else if (kind === 'zoom') halo = '#fde047';
      else if (kind === 'bounce') halo = '#cab6e1';
      else if (kind === 'scratch') halo = '#ff9a80';
      else if (kind === 'blankey') halo = '#f9a8d4';
    }
    if (!spr) continue;
    const w = u * scale;
    const drawH = w * (spr.h / 16);
    const bottom = HALF + u / 2 - z * u;
    const top = bottom - drawH;
    let jitter = 0;
    if (e.windup > 0 || e.stun > 0) jitter = Math.sin(t * 60) * (w * 0.03);
    if (kind === 'mouse') jitter = Math.sin(t * 90) * (w * 0.07);
    const x0 = Math.floor(screenX - w / 2 + jitter);

    if (kind !== 'shot') drawShadow(screenX, HALF + u / 2, w, ty);

    if (halo) {
      const cx = Math.max(0, Math.min(W - 1, Math.floor(screenX)));
      if (ty < zBuf[cx]) {
        const pulse = 0.18 + Math.sin(t * 5 + e.x) * 0.06;
        const grad = ctx.createRadialGradient(screenX, top + drawH / 2, 1, screenX, top + drawH / 2, w * 0.8);
        grad.addColorStop(0, halo);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = pulse;
        ctx.fillStyle = grad;
        ctx.fillRect(screenX - w, top - w * 0.4, w * 2, drawH + w * 0.8);
        ctx.globalAlpha = 1;
      }
    }

    ctx.globalAlpha = dim;
    const x1 = Math.floor(x0 + w);
    const sw = Math.max(1, w / 16);
    for (let col = Math.max(0, x0); col < Math.min(W, x1); col++) {
      if (ty >= zBuf[col]) continue;
      const srcX = Math.min(15, Math.floor((col - x0) / sw));
      ctx.drawImage(spr.canvas, srcX, 0, 1, spr.h, col, top, 1, drawH);
    }
    ctx.globalAlpha = 1;

    // name the good stuff when it is close
    const LABEL = { kibble: 'DRY FOOD', scratch: 'CHIN SCRATCH', blankey: 'BLANKEY', mouse: 'BZZZ' }[kind];
    const mid = Math.floor(screenX);
    if (LABEL && ty < 3.2 && mid >= 0 && mid < W && ty < zBuf[mid]) {
      ctx.font = "bold 12px 'Courier New', monospace";
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(LABEL, screenX + 1, top - 7);
      ctx.fillStyle = '#fff';
      ctx.fillText(LABEL, screenX, top - 8);
    }

    // enemy health pips over damaged enemies
    if (e.def && e.hp < e.def.hp && e.hp > 0) {
      const bw = Math.max(10, w * 0.7);
      const bx = screenX - bw / 2;
      const by = top - 5;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.def.hp), 3);
    }
  }
}

function drawParticles(dirX, dirY, planeX, planeY) {
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  for (const p of particles) {
    const sx = p.x - player.x;
    const sy = p.y - player.y;
    const tx = invDet * (dirY * sx - dirX * sy);
    const ty = invDet * (-planeY * sx + planeX * sy);
    if (ty < 0.15) continue;
    const screenX = (W / 2) * (1 + tx / ty);
    const col = Math.floor(screenX);
    if (col < 0 || col >= W || ty >= zBuf[col]) continue;
    const u = H / ty;
    const size = Math.max(1.5, u * 0.045 * p.size);
    const screenY = HALF + u * (0.5 - p.z);
    ctx.globalAlpha = Math.min(1, p.life / (p.max * 0.5));
    ctx.fillStyle = p.color;
    ctx.fillRect(screenX - size / 2, screenY - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(dirX, dirY, planeX, planeY) {
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  ctx.textAlign = 'center';
  for (const f of floaters) {
    const sx = f.x - player.x;
    const sy = f.y - player.y;
    const tx = invDet * (dirY * sx - dirX * sy);
    const ty = invDet * (-planeY * sx + planeX * sy);
    if (ty < 0.2) continue;
    const screenX = (W / 2) * (1 + tx / ty);
    const u = H / ty;
    const screenY = HALF + u * (0.5 - f.z);
    const size = Math.max(10, Math.min(22, u * 0.16));
    ctx.font = `bold ${size}px 'Courier New', monospace`;
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.fillStyle = '#000';
    ctx.fillText(f.text, screenX + 1, screenY + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, screenX, screenY);
  }
  ctx.globalAlpha = 1;
}

function drawPaw() {
  const bobX = Math.cos(player.bob) * 8;
  const bobY = Math.abs(Math.sin(player.bob)) * 8;
  const swing = player.swatTimer > 0 ? Math.sin((player.swatTimer / 0.28) * Math.PI) : 0;
  const px = W / 2 + bobX + swing * 22;
  const py = H - 36 + bobY - swing * 40;
  // forearm
  ctx.fillStyle = '#e9e5ee';
  ctx.strokeStyle = '#2a1640';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px - 26, H + 4);
  ctx.lineTo(px - 30, py + 26);
  ctx.lineTo(px + 30, py + 26);
  ctx.lineTo(px + 26, H + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // paw
  ctx.fillStyle = '#f5f3f7';
  ctx.beginPath();
  ctx.ellipse(px, py + 22, 34, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f472b6';
  [-14, 0, 14].forEach((ox) => {
    ctx.beginPath();
    ctx.arc(px + ox, py - 4 + Math.abs(ox) * 0.15, 6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.beginPath();
  ctx.ellipse(px, py + 14, 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMinimap() {
  const s = Math.max(4, Math.min(7, Math.floor(126 / level.w), Math.floor(90 / level.h)));
  const ox = 8;
  const oy = 8;
  ctx.fillStyle = 'rgba(20,10,32,0.78)';
  ctx.fillRect(ox - 2, oy - 2, level.w * s + 4, level.h * s + 4);
  const wallCol = { 1: '#7c4dff', 2: '#b08968', 4: '#c2553f', 5: '#7c4dff' };
  for (let my = 0; my < level.h; my++) {
    for (let mx = 0; mx < level.w; mx++) {
      const v = level.map[my * level.w + mx];
      if (!v) continue;
      ctx.fillStyle = v === 3 ? (player.hasKey ? '#22c55e' : '#ff6d4d') : wallCol[v];
      ctx.fillRect(ox + mx * s, oy + my * s, s - 1, s - 1);
    }
  }
  for (const e of entities) {
    if (!e.alive) continue;
    ctx.fillStyle = e.def ? '#ef4444' : e.type === 'key' ? '#fde047' : e.type === 'kibble' || e.type === 'scratch' ? '#22c55e' : e.type === 'blankey' ? '#f9a8d4' : '#cab6e1';
    ctx.fillRect(ox + e.x * s - 2, oy + e.y * s - 2, 4, 4);
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + player.x * s - 2, oy + player.y * s - 2, 5, 5);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ox + player.x * s, oy + player.y * s);
  ctx.lineTo(ox + player.x * s + Math.cos(player.ang) * 8, oy + player.y * s + Math.sin(player.ang) * 8);
  ctx.stroke();
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawHudText(t) {
  ctx.textAlign = 'right';
  ctx.font = "bold 13px 'Courier New', monospace";
  ctx.fillStyle = 'rgba(20,10,32,0.7)';
  ctx.fillRect(W - 84, 6, 78, 20);
  ctx.fillStyle = game.time > level.par ? '#ef9a9a' : '#fde047';
  ctx.fillText(fmtTime(game.time), W - 12, 21);
  ctx.font = "bold 10px 'Courier New', monospace";
  ctx.fillStyle = '#cab6e1';
  ctx.fillText(`PAR ${fmtTime(level.par)}`, W - 12, 38);

  // power-up chips
  let y = 46;
  const chips = [['blankey', 'BLANKEY', '#f9a8d4'], ['laser', 'LASER', '#ef4444'], ['zoom', 'ZOOMIES', '#fde047'], ['bounce', 'BOUNCY', '#cab6e1']];
  ctx.font = "bold 10px 'Courier New', monospace";
  for (const [k, label, col] of chips) {
    if (player.powers[k] > 0) {
      ctx.fillStyle = 'rgba(20,10,32,0.75)';
      ctx.fillRect(W - 92, y - 10, 86, 14);
      ctx.fillStyle = col;
      ctx.fillText(`${label} ${player.powers[k].toFixed(0)}s`, W - 10, y);
      y += 17;
    }
  }

  ctx.textAlign = 'center';
  if (player.combo.timer > 0 && player.combo.n > 1) {
    const m = Math.min(5, player.combo.n);
    ctx.font = `bold ${14 + m * 2}px 'Courier New', monospace`;
    ctx.fillStyle = '#000';
    ctx.fillText(`COMBO x${m}`, W / 2 + 1, 31);
    ctx.fillStyle = '#ff6d4d';
    ctx.fillText(`COMBO x${m}`, W / 2, 30);
  }
}

function render() {
  const t = performance.now() / 1000;
  const dirX = Math.cos(player.ang);
  const dirY = Math.sin(player.ang);
  const planeX = -dirY * PLANE_LEN;
  const planeY = dirX * PLANE_LEN;

  drawFlats(dirX, dirY, planeX, planeY);
  drawWalls(dirX, dirY, planeX, planeY);
  drawSprites(dirX, dirY, planeX, planeY, t);
  drawParticles(dirX, dirY, planeX, planeY);
  drawFloaters(dirX, dirY, planeX, planeY);
  drawPaw();

  ctx.drawImage(vignette, 0, 0);

  if (player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(239,68,68,${Math.min(0.6, player.hurtFlash * 1.6)})`;
    ctx.fillRect(0, 0, W, H);
  } else if (player.happyFlash > 0) {
    ctx.fillStyle = `rgba(34,197,94,${player.happyFlash * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (player.powers.zoom > 0) {
    ctx.fillStyle = 'rgba(253,224,71,0.06)';
    ctx.fillRect(0, 0, W, H);
  }

  if (player.powers.blankey > 0) {
    ctx.strokeStyle = `rgba(249,168,212,${0.5 + Math.sin(t * 6) * 0.2})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  }
  // Chin scratch: Bean's eyes drift shut
  if (player.bliss > 0) {
    const k = Math.min(1, player.bliss / 0.25, (BLISS_TIME - player.bliss) / 0.25);
    ctx.fillStyle = 'rgba(38,20,36,0.96)';
    ctx.fillRect(0, 0, W, HALF * 0.82 * k);
    ctx.fillRect(0, H - HALF * 0.82 * k, W, HALF * 0.82 * k);
    if (k >= 1) {
      ctx.fillStyle = '#ff9a80';
      ctx.font = "bold 16px 'Courier New', monospace";
      ctx.textAlign = 'center';
      ctx.fillText('purrrrrrrr', W / 2 + Math.sin(t * 40) * 1.5, 70);
    }
  }
  if (player.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, player.flash * 2.4)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // crosshair (red when laser is active)
  const laser = player.powers.laser > 0;
  ctx.strokeStyle = laser ? 'rgba(239,68,68,0.95)' : 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, HALF);
  ctx.lineTo(W / 2 + 6, HALF);
  ctx.moveTo(W / 2, HALF - 6);
  ctx.lineTo(W / 2, HALF + 6);
  ctx.stroke();
  if (laser) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(W / 2, HALF, 2.2, 0, 7);
    ctx.fill();
  }

  if (game.showMap) drawMinimap();
  drawHudText(t);

  if (message.timer > 0) {
    ctx.fillStyle = 'rgba(42,22,64,0.88)';
    ctx.fillRect(0, H - 24, W, 24);
    ctx.fillStyle = '#fde047';
    ctx.font = "bold 12px 'Courier New', monospace";
    ctx.textAlign = 'center';
    ctx.fillText(message.text, W / 2, H - 8);
  }
}
