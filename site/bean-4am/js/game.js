'use strict';
// Game state, AI, input, UI flow. Rendering is in render.js, art in art.js, sound in audio.js.
const $ = (id) => document.getElementById(id);

const ENEMY = {
  vac: { hp: 2, speed: 0.95, r: 0.28, scale: 0.62, pts: 150, dmg: 18, drop: 0.25 },
  camera: { hp: 2, speed: 1.0, r: 0.28, scale: 0.52, pts: 150, dmg: 16, drop: 0.25, range: 2.1, reach: 2.6, wait: 0.7, stop: 1.5 }, // snaps from a distance
  phone: { hp: 1, speed: 2.1, r: 0.22, scale: 0.4, pts: 100, dmg: 10, drop: 0.15 },
  mega: { hp: 8, speed: 0.7, r: 0.42, scale: 0.72, pts: 800, dmg: 30, drop: 0 },
};
const POWER_TIME = { laser: 8, zoom: 7, bounce: 10, blankey: 6 };
const BLISS_TIME = 1.3;
const MOUSE_STUN = 4;
// Phones that can vibrate do (mostly Android, and only after a tap). The SFX button turns it off too.
function buzz(pattern) { if (Snd.sfxOn) { try { navigator.vibrate?.(pattern); } catch (_) { /* not allowed here */ } } }

// The toy mouse skitters about, and runs from Bean a little slower than he walks
function updateMouse(m, dt) {
  const dx = m.x - player.x;
  const dy = m.y - player.y;
  const near = Math.hypot(dx, dy) < 2.2;
  m.turn = (m.turn || 0) - dt;
  if (m.turn <= 0) {
    m.dir = near ? Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
    m.turn = 0.25 + Math.random() * 0.45;
  }
  const step = (near ? 1.7 : 0.6) * dt;
  const x = m.x;
  const y = m.y;
  moveEntity(m, Math.cos(m.dir) * step, Math.sin(m.dir) * step, 0.18);
  if (Math.hypot(m.x - x, m.y - y) < step * 0.4) m.turn = 0; // bumped a wall
}
const FOE_NAME = { vac: 'vacuum', camera: 'camera', phone: 'phone', mega: 'Paparazzo' };
// Real photos of Bean. Each time a camera gets him, one of these "goes online".
const CAUGHT = [
  { src: 'images/caught/blankey.jpg', excuse: 'Bean was inspecting the blankey.' },
  { src: 'images/caught/sink.jpg', excuse: 'Bean was guarding the sink.' },
  { src: 'images/caught/red_pillow.jpg', excuse: 'Bean was resting one eye. Both eyes.' },
  { src: 'images/caught/blanket_nibble.jpg', excuse: 'That is not his blanket. No comment.' },
  { src: 'images/caught/tap_drink.jpg', excuse: 'Bean was testing the plumbing.' },
  { src: 'images/caught/tap_stare.jpg', excuse: 'Delete that.' },
];
CAUGHT.forEach((c) => { new Image().src = c.src; });
let album = [];      // photos taken this run
let caughtTimer = null;
const PLAYER_R = 0.24;
const HI_KEY = 'bean4amHi';

const game = {
  mode: 'title', // title | play | paused | between | end
  levelIdx: 0,
  time: 0,
  totalTime: 0,
  score: 0,
  kills: 0,
  levelKills: 0,
  levelEnemies: 0,
  showMap: true,
  look: false,
  hi: 0,
};

let player = null;
let level = null;
let entities = [];
let shots = [];
let particles = [];
let floaters = [];
let message = { text: '', timer: 0 };
let shake = 0;
let flow = null;
let flowKey = -1;
let doorMsgCd = 0;
let animalsData = null;
const keys = { up: false, down: false, left: false, right: false, sl: false, sr: false };

// Checkpoint: the level reached, kept in this browser. Private mode or blocked storage just means no Continue button.
const SAVE_KEY = 'beanRunSave';
let checkpoint = null;
function readSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    const ok = s && Number.isInteger(s.level) && s.level > 0 && s.level < LEVELS.length && Number.isFinite(s.score) && Array.isArray(s.album);
    return ok ? s : null;
  } catch (_) { return null; }
}
function writeSave(s) {
  checkpoint = s;
  try { if (s) localStorage.setItem(SAVE_KEY, JSON.stringify(s)); else localStorage.removeItem(SAVE_KEY); } catch (_) { /* private mode */ }
}

function loadHi() {
  try { return parseInt(localStorage.getItem(HI_KEY) || '0', 10) || 0; } catch (_) { return 0; }
}
function saveHi(v) {
  try { localStorage.setItem(HI_KEY, String(v)); } catch (_) { /* private mode */ }
}
game.hi = loadHi();

// Optional hook. Does nothing unless the host page defines dataLayer or BEAN_4AM_ANALYTICS_URL.
function track(name, data = {}) {
  try {
    if (window.dataLayer) window.dataLayer.push({ event: `bean_4am_${name}`, ...data });
    if (window.BEAN_4AM_ANALYTICS_URL && navigator.sendBeacon) {
      navigator.sendBeacon(window.BEAN_4AM_ANALYTICS_URL, JSON.stringify({ name, ...data, t: Date.now() }));
    }
  } catch (_) { /* ignore */ }
}

function showBanner(text, sec = 2.4) {
  message.text = text;
  message.timer = sec;
}

// ---------- World helpers ----------
function tileAt(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);
  if (mx < 0 || my < 0 || mx >= level.w || my >= level.h) return 1;
  return level.map[my * level.w + mx];
}
const solid = (x, y) => tileAt(x, y) !== 0;
const blocked = (x, y, r) => solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r);

function moveEntity(o, dx, dy, r) {
  let moved = false;
  if (!blocked(o.x + dx, o.y, r)) { o.x += dx; moved = true; }
  if (!blocked(o.x, o.y + dy, r)) { o.y += dy; moved = true; }
  return moved;
}

function hasLOS(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(d / 0.2);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (solid(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

function updateFlow() {
  const px = Math.floor(player.x);
  const py = Math.floor(player.y);
  const key = py * level.w + px;
  if (key === flowKey) return;
  flowKey = key;
  const d = new Int16Array(level.w * level.h).fill(-1);
  const q = [key];
  d[key] = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi];
    const cx = cur % level.w;
    const cy = (cur / level.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
      const ni = ny * level.w + nx;
      if (d[ni] !== -1 || level.map[ni] !== 0) continue;
      d[ni] = d[cur] + 1;
      q.push(ni);
    }
  }
  flow = d;
}

// ---------- Effects ----------
function burst(x, y, z, count, colors, speed = 2.2, size = 1) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.3 + Math.random());
    particles.push({
      x, y, z,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 1 + Math.random() * 2.2,
      life: 0.5 + Math.random() * 0.5, max: 1,
      color: colors[(Math.random() * colors.length) | 0], size,
    });
  }
}

function floater(x, y, text, color = '#fde047', z = 0.6) {
  floaters.push({ x, y, z, text, color, life: 1.1 });
}

function addShake(v) { shake = Math.max(shake, v); }

// ---------- Setup ----------
function makeEntity(s) {
  const def = ENEMY[s.type];
  if (def) {
    return {
      type: s.type, x: s.x, y: s.y, alive: true, def, hp: def.hp,
      hitFlash: 0, cd: 0.6 + Math.random() * 0.6, windup: 0, stun: 0, kb: 0, kvx: 0, kvy: 0,
      charge: false, dashT: 0, cdx: 0, cdy: 0,
    };
  }
  return { type: s.type, x: s.x, y: s.y, alive: true };
}

function newPlayer(start, hp) {
  return {
    x: start.x, y: start.y, ang: 0.1, hp, hasKey: false, bob: 0,
    swatTimer: 0, hurtFlash: 0, happyFlash: 0, invuln: 0, bliss: 0, flash: 0,
    powers: { laser: 0, zoom: 0, bounce: 0, blankey: 0 }, combo: { n: 0, timer: 0 },
  };
}

function loadLevel(idx, keepHp) {
  game.levelIdx = idx;
  level = parseLevel(LEVELS[idx]);
  Art.setTheme(level.theme);
  const hp = keepHp && player ? Math.min(100, player.hp + 30) : 100;
  player = newPlayer(level.start, hp);
  entities = level.spawns.map(makeEntity);
  shots = [];
  particles = [];
  floaters = [];
  flow = null;
  flowKey = -1;
  shake = 0;
  game.time = 0;
  game.levelKills = 0;
  game.levelEnemies = entities.filter((e) => e.def).length;
  doorMsgCd = 0;
  showBanner(level.intro, 3.6);
  updateHud();
}

function startNewRun() {
  writeSave(null);
  game.score = 0;
  game.kills = 0;
  game.totalTime = 0;
  album = [];
  hideCaught();
  player = null;
  loadLevel(0, false);
  game.mode = 'play';
  Snd.resume();
  Snd.startMusic(level.theme.tempo, level.theme.track, level.theme.loop);
  hideAll();
  window.countGame?.('started');
  track('start');
}

// Back to the start of the last level reached, with the score and photos from that moment and full Dignity
function continueRun() {
  if (!checkpoint) { startNewRun(); return; }
  game.score = checkpoint.score;
  game.kills = checkpoint.kills || 0;
  game.totalTime = checkpoint.totalTime || 0;
  album = checkpoint.album.map((i) => CAUGHT[i]).filter(Boolean);
  hideCaught();
  player = null;
  loadLevel(checkpoint.level, false);
  game.mode = 'play';
  Snd.resume();
  Snd.startMusic(level.theme.tempo, level.theme.track, level.theme.loop);
  hideAll();
  window.countGame?.('continued');
  track('continue', { level: game.levelIdx + 1 });
}

// ---------- Combat ----------
function swat() {
  if (game.mode !== 'play' || player.swatTimer > 0 || player.bliss > 0) return;
  const laser = player.powers.laser > 0;
  const bounce = player.powers.bounce > 0;
  player.swatTimer = laser ? 0.14 : 0.28;
  const sp = laser ? 14 : bounce ? 8.5 : 7.5;
  const c = Math.cos(player.ang);
  const s = Math.sin(player.ang);
  shots.push({
    type: 'shot', kind: laser ? 'laser' : bounce ? 'bounce' : 'normal',
    x: player.x + c * 0.3, y: player.y + s * 0.3, vx: c * sp, vy: s * sp,
    life: laser ? 0.9 : 1.3, bounces: bounce ? 3 : 0, dmg: laser ? 0.5 : 1,
  });
  if (laser) Snd.fx.zap(); else Snd.fx.swat();
  buzz(25);
}

function killEnemy(e) {
  e.alive = false;
  game.kills++;
  game.levelKills++;
  player.combo.n = player.combo.timer > 0 ? player.combo.n + 1 : 1;
  player.combo.timer = 3;
  const mult = Math.min(5, player.combo.n);
  const pts = e.def.pts * mult;
  game.score += pts;
  player.happyFlash = 0.35;
  floater(e.x, e.y, mult > 1 ? `+${pts} x${mult}` : `+${pts}`, '#fde047', 0.7);
  burst(e.x, e.y, 0.3, e.type === 'mega' ? 40 : 16, ['#111827', '#93c5fd', '#e5e7eb', '#facc15'], e.type === 'mega' ? 3.5 : 2.2, e.type === 'mega' ? 1.6 : 1);
  if (e.type === 'mega') {
    Snd.fx.megaDown();
    addShake(0.7);
    showBanner(`THE PAPARAZZO IS DOWN! +${pts}`, 2.4);
  } else {
    Snd.fx.poof();
    addShake(0.18);
    showBanner(`${{ vac: 'Vacuum poofed!', phone: 'Phone dropped!', camera: 'No pictures, please!' }[e.type]} +${pts}`, 1.4);
  }
  if (Math.random() < e.def.drop) entities.push({ type: 'kibble', x: e.x, y: e.y, alive: true });
}

function damageEnemy(e, dmg, vx, vy) {
  e.hp -= dmg;
  e.hitFlash = 0.15;
  const m = Math.hypot(vx, vy) || 1;
  const kbPower = e.type === 'mega' ? 0.5 : 3.4;
  e.kvx = (vx / m) * kbPower;
  e.kvy = (vy / m) * kbPower;
  e.kb = 0.1;
  if (e.type === 'camera' && e.windup > 0) { e.windup = 0; e.cd = 0.7; } // a swat spoils the shot
  if (e.hp <= 0) killEnemy(e);
  else Snd.fx.hit();
}

function hurtPlayer(e) {
  if (player.invuln > 0 || game.mode !== 'play') return;
  if (player.powers.blankey > 0) { floater(e.x, e.y, 'SAFE', '#f9a8d4', 0.7); return; }
  const snapped = e.type !== 'vac';
  const dmg = Math.round(e.def.dmg * (snapped && player.bliss > 0 ? 1.5 : 1));
  player.hp -= dmg;
  if (snapped) player.flash = 0.5; else player.hurtFlash = 0.3;
  player.invuln = 0.8;
  player.combo.n = 0;
  player.combo.timer = 0;
  addShake(0.35);
  buzz(snapped ? [120, 60, 120] : 200);
  if (snapped) {
    Snd.fx.shutter();
    const c = showCaught(player.bliss > 0);
    showBanner(`${c.excuse} -${dmg}% Dignity`, 2.2);
  } else {
    Snd.fx.hurt();
    showBanner(`Bumped by a vacuum! -${dmg}% Dignity`, 1.4);
  }
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const m = Math.hypot(dx, dy) || 1;
  if (!e.def.range) moveEntity(player, (dx / m) * 0.45, (dy / m) * 0.45, PLAYER_R);
  if (player.hp <= 0) {
    player.hp = 0;
    updateHud();
    endGame(false);
  }
}

// Real photo pops up, stamped, for a moment
function showCaught(blissful) {
  const left = CAUGHT.filter((c) => !album.includes(c));
  const pick = (left.length ? left : CAUGHT)[Math.floor(Math.random() * (left.length || CAUGHT.length))];
  if (!album.includes(pick)) album.push(pick);
  $('caughtImg').src = pick.src;
  $('caughtStamp').textContent = blissful ? 'CAUGHT PURRING' : 'CAUGHT BEING CUTE';
  const el = $('caught');
  el.classList.remove('show');
  void el.offsetWidth; // restart the pop animation
  el.classList.add('show');
  clearTimeout(caughtTimer);
  caughtTimer = setTimeout(hideCaught, 1900);
  return pick;
}
function hideCaught() { $('caught').classList.remove('show'); }

// ---------- Enemy AI ----------
function separate(e) {
  for (const o of entities) {
    if (o === e || !o.alive || !o.def) continue;
    const dx = e.x - o.x;
    const dy = e.y - o.y;
    const d = Math.hypot(dx, dy);
    const min = e.def.r + o.def.r;
    if (d > 0 && d < min) {
      const push = (min - d) * 0.5;
      moveEntity(e, (dx / d) * push, (dy / d) * push, e.def.r * 0.8);
    }
  }
}

function updateEnemy(e, dt) {
  const def = e.def;
  if (e.hitFlash > 0) e.hitFlash -= dt;
  if (e.cd > 0) e.cd -= dt;
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy);

  if (e.kb > 0) {
    e.kb -= dt;
    moveEntity(e, e.kvx * dt, e.kvy * dt, def.r * 0.8);
    return;
  }
  if (e.stun > 0) { e.stun -= dt; return; }

  // Mega charge dash
  if (e.dashT > 0) {
    e.dashT -= dt;
    const moved = moveEntity(e, e.cdx * 5.2 * dt, e.cdy * 5.2 * dt, def.r * 0.8);
    if (dist < def.r + 0.55) hurtPlayer(e);
    if (!moved) {
      e.dashT = 0;
      e.stun = 1.6;
      e.cd = 3;
      addShake(0.4);
      burst(e.x, e.y, 0.4, 14, ['#a78bfa', '#fde047', '#fff'], 2.5);
      showBanner('The Paparazzo hit the wall! Swat it now!', 1.8);
    } else if (e.dashT <= 0) {
      e.cd = 3;
    }
    return;
  }

  // Wind-up then strike
  if (e.windup > 0) {
    e.windup -= dt;
    if (e.windup <= 0) {
      if (e.charge) {
        e.dashT = 0.7;
        e.charge = false;
      } else {
        if (dist < (def.reach || def.r + 0.75) && hasLOS(e.x, e.y, player.x, player.y)) hurtPlayer(e);
        else if (def.reach) floater(e.x, e.y, 'BLURRY!', '#93c5fd', 0.7);
        e.cd = def.reach ? 1.8 : 1.1;
      }
    }
    return;
  }

  const los = hasLOS(e.x, e.y, player.x, player.y);

  if (e.type === 'mega' && e.cd <= 0 && los && dist > 2 && dist < 7) {
    e.windup = 0.6;
    e.charge = true;
    e.cdx = dx / dist;
    e.cdy = dy / dist;
    Snd.fx.windup();
    showBanner('The Paparazzo wants a close-up! Sidestep!', 1.4);
    return;
  }
  if (dist < (def.range || def.r + 0.6) && e.cd <= 0 && (los || !def.range)) {
    e.windup = def.wait || 0.35;
    e.charge = false;
    Snd.fx.windup();
    return;
  }

  let tx = null;
  let ty = null;
  if (los && dist < 9) {
    tx = player.x;
    ty = player.y;
  } else if (flow) {
    const ex = Math.floor(e.x);
    const ey = Math.floor(e.y);
    const cur = flow[ey * level.w + ex];
    if (cur >= 0 && cur <= (player.powers.blankey > 0 ? 99 : 16)) {
      if (cur === 0) {
        tx = player.x;
        ty = player.y;
      } else {
        let best = cur;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = ex + ox;
          const ny = ey + oy;
          if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
          const v = flow[ny * level.w + nx];
          if (v >= 0 && v < best) { best = v; tx = nx + 0.5; ty = ny + 0.5; }
        }
      }
    }
  }
  if (tx !== null && dist > (los && def.stop ? def.stop : def.r + 0.35)) {
    const mx = tx - e.x;
    const my = ty - e.y;
    const m = Math.hypot(mx, my) || 1;
    moveEntity(e, (mx / m) * def.speed * dt, (my / m) * def.speed * dt, def.r * 0.8);
  }
  separate(e);
}

// ---------- Update ----------
function update(dt) {
  if (game.mode !== 'play') return;
  game.time += dt;
  game.totalTime += dt;

  const turn = 2.4;
  if (keys.left) player.ang -= turn * dt;
  if (keys.right) player.ang += turn * dt;

  const speed = 3.1 * (player.powers.zoom > 0 ? 1.5 : 1) * (player.bliss > 0 ? 0.25 : 1);
  let fwd = 0;
  if (keys.up) fwd += 1;
  if (keys.down) fwd -= 0.75;
  let str = 0;
  if (keys.sr) str += 0.85;
  if (keys.sl) str -= 0.85;
  if (fwd !== 0 || str !== 0) {
    const c = Math.cos(player.ang);
    const s = Math.sin(player.ang);
    const dx = (c * fwd - s * str) * speed * dt;
    const dy = (s * fwd + c * str) * speed * dt;
    moveEntity(player, dx, dy, PLAYER_R);
    player.bob += dt * 10;
  }

  // Exit doors
  if (doorMsgCd > 0) doorMsgCd -= dt;
  for (const d of level.doors) {
    if (Math.hypot(player.x - (d.x + 0.5), player.y - (d.y + 0.5)) < 1.0) {
      if (player.hasKey) {
        clearLevel();
        return;
      }
      if (doorMsgCd <= 0) {
        showBanner('Cat door locked! Grab the Golden Catnip Key first!', 2.0);
        Snd.fx.locked();
        doorMsgCd = 1.8;
      }
    }
  }

  if (player.swatTimer > 0) player.swatTimer = Math.max(0, player.swatTimer - dt);
  if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  if (player.happyFlash > 0) player.happyFlash = Math.max(0, player.happyFlash - dt);
  if (player.invuln > 0) player.invuln -= dt;
  if (player.bliss > 0) {
    player.bliss = Math.max(0, player.bliss - dt);
    if (player.bliss === 0) Snd.muffle(false);
  }
  if (player.flash > 0) player.flash = Math.max(0, player.flash - dt);
  if (message.timer > 0) message.timer = Math.max(0, message.timer - dt);
  if (player.combo.timer > 0) player.combo.timer -= dt;
  for (const k of Object.keys(player.powers)) if (player.powers[k] > 0) player.powers[k] = Math.max(0, player.powers[k] - dt);
  if (shake > 0) shake = Math.max(0, shake - dt * 1.6);

  updateFlow();

  // Shots
  for (let i = shots.length - 1; i >= 0; i--) {
    const b = shots[i];
    b.life -= dt;
    let dead = b.life <= 0;
    const nx = b.x + b.vx * dt;
    if (solid(nx, b.y)) {
      if (b.bounces > 0) { b.vx = -b.vx; b.bounces--; Snd.fx.bounce(); burst(b.x, b.y, 0.3, 4, ['#cab6e1', '#fff'], 1.2, 0.7); } else dead = true;
    } else b.x = nx;
    const ny = b.y + b.vy * dt;
    if (solid(b.x, ny)) {
      if (b.bounces > 0) { b.vy = -b.vy; b.bounces--; Snd.fx.bounce(); burst(b.x, b.y, 0.3, 4, ['#cab6e1', '#fff'], 1.2, 0.7); } else dead = true;
    } else b.y = ny;
    if (!dead) {
      for (const e of entities) {
        if (e.def && e.alive && Math.hypot(e.x - b.x, e.y - b.y) < e.def.r + 0.18) {
          damageEnemy(e, b.dmg, b.vx, b.vy);
          dead = true;
          break;
        }
      }
    }
    if (dead) {
      if (b.life > 0 && solid(b.x + b.vx * dt, b.y + b.vy * dt)) burst(b.x, b.y, 0.3, 3, ['#ff8f77', '#fff'], 1.0, 0.7);
      shots.splice(i, 1);
    }
  }

  // Entities
  for (const e of entities) {
    if (!e.alive) continue;
    if (e.def) {
      updateEnemy(e, dt);
      if (game.mode !== 'play') return;
      continue;
    }
    if (e.type === 'mouse') updateMouse(e, dt);
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    if (e.type === 'mouse' && dist < 0.55) {
      e.alive = false;
      game.score += 300;
      player.happyFlash = 0.6;
      for (const f of entities) if (f.def && f.alive) { f.stun = MOUSE_STUN; f.windup = 0; }
      addShake(0.6);
      Snd.fx.rattle();
      buzz([60, 40, 60, 40, 60, 40, 60, 40, 300]);
      floater(e.x, e.y, '+300', '#f9a8d4');
      showBanner(`You caught the buzzing mouse! Everything shakes. Nothing can move for ${MOUSE_STUN} seconds.`, 2.8);
    } else if (e.type === 'scratch' && dist < 0.55) {
      e.alive = false;
      game.score += 200;
      player.hp = Math.min(100, player.hp + 45);
      player.bliss = BLISS_TIME;
      Snd.fx.purr();
      Snd.muffle(true);
      floater(e.x, e.y, '+200', '#ff9a80');
      showBanner('Chin scratch! +45% Dignity. Nobody saw that. Probably.', 2.4);
    } else if (e.type === 'kibble' && dist < 0.55) {
      e.alive = false;
      game.score += 100;
      const healed = player.hp < 100;
      player.hp = Math.min(100, player.hp + 20);
      player.happyFlash = 0.4;
      Snd.fx.crunch();
      floater(e.x, e.y, healed ? '+100 +20%' : '+100', '#86efac');
      showBanner('Dry food! The good stuff. +100 pts, +20% Dignity', 1.8);
    } else if (e.type === 'key' && dist < 0.6) {
      e.alive = false;
      player.hasKey = true;
      game.score += 250;
      player.happyFlash = 0.6;
      Snd.fx.key(); // no meow: Bean is famously quiet
      floater(e.x, e.y, '+250', '#fde047');
      showBanner('Catnip Key! Bean says nothing. Head to the cat door!', 3.2);
    } else if (POWER_TIME[e.type] && dist < 0.55) {
      e.alive = false;
      player.powers[e.type] = POWER_TIME[e.type];
      game.score += 50;
      Snd.fx.power();
      if (e.type === 'blankey') Snd.fx.purr(POWER_TIME.blankey);
      const names = { laser: 'LASER POINTER! Rapid fire!', zoom: 'ZOOMIES! Extra speed!', bounce: 'BOUNCY YARN! Shots ricochet!', blankey: 'PINK BLANKEY! Safe for 6 seconds. Every camera is coming.' };
      showBanner(names[e.type], 2.2);
      floater(e.x, e.y, '+50', '#cab6e1');
    }
  }

  // Particles and floaters
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vz -= 6 * dt;
    p.z += p.vz * dt * 0.4;
    if (p.z < 0) { p.z = 0; p.vz *= -0.35; }
    const nx = p.x + p.vx * dt;
    const ny = p.y + p.vy * dt;
    if (!solid(nx, p.y)) p.x = nx;
    if (!solid(p.x, ny)) p.y = ny;
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    f.z += 0.35 * dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }

  updateHud();
}

// ---------- Level flow ----------
function clearLevel() {
  game.mode = 'between';
  Snd.stopMusic();
  Snd.fx.clear();
  Snd.fx.doorMeow();
  const bonus = Math.max(0, Math.round(level.par - game.time)) * 10;
  game.score += 500 + bonus;
  updateHud();
  const last = game.levelIdx >= LEVELS.length - 1;
  $('lvlTitle').textContent = last ? 'FOREVER COUCH REACHED!' : 'LEVEL CLEARED!';
  $('lvlStats').innerHTML = '';
  const rows = [
    ['Time', `${fmtTime(game.time)} (par ${fmtTime(level.par)})`],
    ['Cameras and vacuums stopped', `${game.levelKills} of ${game.levelEnemies}`],
    ['Cute photos leaked so far', `${album.length} of ${CAUGHT.length}`],
    ['Door bonus', '+500'],
    ['Time bonus', `+${bonus}`],
    ['Score', String(game.score)],
  ];
  for (const [k, v] of rows) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const a = document.createElement('span');
    a.textContent = k;
    const b = document.createElement('b');
    b.textContent = v;
    row.append(a, b);
    $('lvlStats').appendChild(row);
  }
  $('nextBtn').textContent = last ? 'MEET REAL CATS' : 'NEXT LEVEL';
  if (!last) writeSave({ level: game.levelIdx + 1, score: game.score, kills: game.kills, totalTime: game.totalTime, album: album.map((c) => CAUGHT.indexOf(c)) });
  $('lvlTreat').classList.toggle('hidden', last); // the last level gets a button instead
  $('lvlTreatBtn').classList.toggle('hidden', !last);
  track('level_clear', { level: game.levelIdx + 1, score: game.score });
  hideAll();
  $('levelOverlay').classList.remove('hidden');
}

function nextLevel() {
  if (game.levelIdx >= LEVELS.length - 1) {
    endGame(true);
    return;
  }
  loadLevel(game.levelIdx + 1, true);
  game.mode = 'play';
  hideAll();
  Snd.resume();
  Snd.startMusic(level.theme.tempo, level.theme.track, level.theme.loop);
}

function hideAll() {
  ['startOverlay', 'levelOverlay', 'endOverlay', 'pauseOverlay'].forEach((id) => $(id).classList.add('hidden'));
}

function togglePause(force) {
  if (game.mode === 'play' && force !== false) {
    game.mode = 'paused';
    Snd.stopMusic();
    $('pauseOverlay').classList.remove('hidden');
  } else if (game.mode === 'paused' && force !== true) {
    game.mode = 'play';
    $('pauseOverlay').classList.add('hidden');
    Snd.resume();
    Snd.startMusic(level.theme.tempo, level.theme.track, level.theme.loop);
    lastT = performance.now();
  }
}

// ---------- Ending and adoptable cats ----------
const ADOPT_BASE = 'https://new.shelterluv.com/matchme/adopt/CPRG/Cat?source=bean_4am';

function adoptableCats() {
  if (!animalsData || !Array.isArray(animalsData.animals)) return [];
  const upd = new Date(`${animalsData.updated_at}T00:00:00`);
  const ageDays = (Date.now() - upd.getTime()) / 86400000;
  if (!isFinite(ageDays) || ageDays > 14) return []; // stale list: never advertise from old data
  return animalsData.animals.filter((a) => a.species === 'cat' && /^Available/i.test(a.status || '') && !a.do_not_post && a.photo);
}

// The real photos the cameras got this run
function renderAlbum() {
  const box = $('albumList');
  box.innerHTML = '';
  $('albumTitle').textContent = album.length ? `LEAKED: ${album.length} of ${CAUGHT.length} real Bean photos` : '';
  for (const c of album) {
    const img = document.createElement('img');
    img.src = c.src;
    img.alt = c.excuse;
    box.appendChild(img);
  }
}

function renderSpotlight() {
  const box = $('spotList');
  const note = $('spotNote');
  box.innerHTML = '';
  note.textContent = '';
  const cats = adoptableCats();
  if (!cats.length) {
    const p = document.createElement('p');
    p.className = 'spot-empty';
    p.textContent = 'Meet the cats who can be adopted right now on our website.';
    box.appendChild(p);
    return;
  }
  const pool = cats.filter((c) => c.name !== 'Bean');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const bean = cats.find((c) => c.name === 'Bean');
  const picks = bean ? [bean, ...pool.slice(0, 2)] : pool.slice(0, 3); // the real Bean first, while he is available
  for (const c of picks) {
    const card = document.createElement('div');
    card.className = 'cat-card';
    const img = document.createElement('img');
    img.src = c.photo;
    img.alt = c.name;
    img.loading = 'lazy';
    img.onerror = () => { img.src = 'images/cpr_logo.png'; };
    const body = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = c.name;
    const meta = document.createElement('span');
    meta.textContent = `${c.age} | ${/foster/i.test(c.status) ? 'In a foster home' : 'At our shelter'}`;
    const fee = document.createElement('span');
    fee.textContent = c.fee || '';
    const traits = document.createElement('span');
    traits.className = 'traits';
    traits.textContent = c.curated && c.blurb ? c.blurb : (c.tags || []).slice(0, 3).join(', ');
    body.append(h, meta, fee, traits);
    card.append(img, body);
    box.appendChild(card);
  }
  const d = new Date(`${animalsData.updated_at}T12:00:00`);
  note.textContent = `From our live listings, updated ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.`;
}

function endGame(won) {
  game.mode = 'end';
  Snd.stopMusic();
  if (won) Snd.fx.clear(); else Snd.fx.lose();
  hideAll();
  hideCaught();
  const clean = won && album.length === 0;
  if (clean) game.score += 1000;
  const record = game.score > game.hi;
  if (record) { game.hi = game.score; saveHi(game.hi); }
  $('endTitle').textContent = won ? 'FOREVER COUCH REACHED!' : 'DIGNITY: 0%';
  $('endSub').textContent = won
    ? `Bean cleared all ${LEVELS.length} levels with ${game.score} points.${clean ? ' Nobody got a single photo. +1000 for perfect dignity.' : ''}`
    : `The photos are online now. Bean scored ${game.score} points and has retired to the top shelf. He has no comment.`;
  if (won) writeSave(null);
  const retry = !won && checkpoint;
  $('retryBtn').classList.toggle('hidden', !retry);
  $('endTop').classList.toggle('can-retry', !!retry);
  if (retry) $('retryBtn').textContent = `Retry Level ${checkpoint.level + 1}`;
  $('replayBtn').textContent = retry ? 'Start over at Level 1' : 'Play Again';
  renderAlbum();
  $('endHi').textContent = record ? `NEW HIGH SCORE: ${game.hi}` : `High score: ${game.hi}`;
  renderSpotlight();
  $('shareBtn').textContent = 'Share Score';
  $('endOverlay').classList.remove('hidden');
  $('endOverlay').scrollTop = 0;
  window.countGame?.('finished'); // win or lose, both reach the end screen
  track(won ? 'win' : 'lose', { score: game.score, level: game.levelIdx + 1 });
}

function shareScore() {
  const url = location.href.split('#')[0];
  const text = `I scored ${game.score} in BEAN: 4:00 AM from Castoff Pet Rescue. Can you beat it?`;
  track('share', { score: game.score });
  if (navigator.share) {
    navigator.share({ title: 'BEAN: 4:00 AM', text, url }).catch(() => {});
    return;
  }
  const full = `${text} ${url}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(full).then(() => { $('shareBtn').textContent = 'Copied!'; }).catch(() => { $('shareBtn').textContent = 'Copy failed'; });
  } else {
    window.prompt('Copy your score:', full);
  }
}

// ---------- HUD ----------
function updateHud() {
  if (!player) return;
  $('hudScore').textContent = game.score;
  $('hudHealth').textContent = `${Math.max(0, Math.round(player.hp))}%`;
  $('hudVacs').textContent = entities.filter((e) => e.def && e.alive).length;
  $('hudKey').textContent = player.hasKey ? 'YES!' : 'NO';
  $('hudKey').style.color = player.hasKey ? '#22c55e' : '#ff6d4d';
  $('hudLevel').textContent = `${game.levelIdx + 1}/${LEVELS.length}`;
  const mug = $('beanMug');
  const wrap = $('beanWrap');
  let tx = 0;
  if (keys.left) tx = -5;
  if (keys.right) tx = 5;
  mug.style.transform = `translateX(${tx}px) scale(${player.swatTimer > 0 ? 1.08 : 1})`;
  mug.className = player.hp < 30 ? 'hp-low' : player.hp < 60 ? 'hp-mid' : '';
  wrap.classList.toggle('hurt', player.hurtFlash > 0);
  wrap.classList.toggle('happy', player.happyFlash > 0);
}

// ---------- Main loop ----------
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (level) {
    update(dt);
    if (shake > 0) {
      const s = shake * 9;
      canvas.style.transform = `translate(${((Math.random() - 0.5) * s).toFixed(1)}px,${((Math.random() - 0.5) * s).toFixed(1)}px)`;
    } else if (canvas.style.transform) canvas.style.transform = '';
    render();
  }
  requestAnimationFrame(loop);
}

// ---------- Input ----------
const keyMap = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyQ: 'sl', KeyE: 'sr',
};
window.addEventListener('keydown', (e) => {
  if (keyMap[e.code]) { keys[keyMap[e.code]] = true; e.preventDefault(); }
  if (e.code === 'Space') { swat(); e.preventDefault(); }
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyF') toggleFull();
  if (e.code === 'KeyL') toggleLook();
});
window.addEventListener('keyup', (e) => {
  if (keyMap[e.code]) keys[keyMap[e.code]] = false;
});
window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); togglePause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) togglePause(true); });

canvas.addEventListener('click', swat);
document.addEventListener('mousemove', (e) => {
  if (game.look && game.mode === 'play') player.ang += e.movementX * 0.0025;
});
document.addEventListener('pointerlockchange', () => {
  game.look = document.pointerLockElement === canvas;
  $('lookBtn').textContent = game.look ? 'Mouse: On' : 'Mouse: Off';
});

// Touch: swipe to turn, tap to swat
let touchState = null;
canvas.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  touchState = { x: t.clientX, startX: t.clientX, y: t.clientY, startY: t.clientY, t: performance.now() };
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  if (!touchState || game.mode !== 'play') return;
  const t = e.changedTouches[0];
  player.ang += (t.clientX - touchState.x) * 0.008;
  touchState.x = t.clientX;
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', (e) => {
  if (touchState) {
    const t = e.changedTouches[0];
    const moved = Math.hypot(t.clientX - touchState.startX, t.clientY - touchState.startY);
    if (moved < 12 && performance.now() - touchState.t < 350) swat();
  }
  touchState = null;
  e.preventDefault();
}, { passive: false });

document.querySelectorAll('.tbtn').forEach((btn) => {
  const k = btn.dataset.key;
  const on = (e) => { e.preventDefault(); keys[k] = true; };
  const off = (e) => { e.preventDefault(); keys[k] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
});
$('swatBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); swat(); });

function toggleMap() {
  game.showMap = !game.showMap;
  $('mapBtn').textContent = game.showMap ? 'Map: On' : 'Map: Off';
}

$('startBtn').addEventListener('click', startNewRun);
$('replayBtn').addEventListener('click', startNewRun);
$('retryBtn').addEventListener('click', continueRun);
$('continueBtn').addEventListener('click', continueRun);
$('nextBtn').addEventListener('click', nextLevel);
$('resumeBtn').addEventListener('click', () => togglePause(false));
$('shareBtn').addEventListener('click', shareScore);
$('mapBtn').addEventListener('click', toggleMap);
$('muteBtn').addEventListener('click', () => {
  Snd.setSfx(!Snd.sfxOn);
  $('muteBtn').textContent = Snd.sfxOn ? 'SFX: On' : 'SFX: Off';
});
$('musicBtn').addEventListener('click', () => {
  Snd.resume();
  Snd.setMusic(!Snd.musicOn);
  $('musicBtn').textContent = Snd.musicOn ? 'Music: On' : 'Music: Off';
});
function toggleLook() {
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  else if (canvas.requestPointerLock) canvas.requestPointerLock();
}
$('lookBtn').addEventListener('click', toggleLook);

// Full screen, on computers only (phones keep the buttons under the picture). If the website's frame does not
// allow it, the button opens the game's own page, where it works.
const cabinet = document.querySelector('.cabinet');
const canFull = !!cabinet.requestFullscreen && !matchMedia('(pointer: coarse)').matches;
const framed = window.self !== window.top;
function toggleFull() {
  if (!canFull) return;
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.fullscreenEnabled) cabinet.requestFullscreen().catch(() => {});
  else if (framed) { togglePause(true); window.open(location.href, '_blank', 'noopener'); }
}
if (canFull && (document.fullscreenEnabled || framed)) $('fullBtn').classList.remove('hidden');
$('fullBtn').addEventListener('click', () => { $('fullBtn').blur(); toggleFull(); }); // blur so Space swats instead of pressing the button again
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) togglePause(true); });
$('sfxVol').addEventListener('input', (e) => { Snd.resume(); Snd.setSfxVol(e.target.value / 100); });
$('musicVol').addEventListener('input', (e) => { Snd.resume(); Snd.setMusicVol(e.target.value / 100); });
document.querySelector('[data-track="treat"]').addEventListener('click', () => window.countGame?.('treat-tap'));
document.querySelector('[data-track="treat-level"]').addEventListener('click', () => window.countGame?.('treat-tap-level'));
document.querySelectorAll('[data-track]').forEach((a) => a.addEventListener('click', () => track('click', { target: a.dataset.track })));

// Show remembered sound settings
$('muteBtn').textContent = Snd.sfxOn ? 'SFX: On' : 'SFX: Off';
$('musicBtn').textContent = Snd.musicOn ? 'Music: On' : 'Music: Off';
$('sfxVol').value = Math.round(Snd.sfxVol * 100);
$('musicVol').value = Math.round(Snd.musicVol * 100);

// Link tracking on the adopt buttons is set from one place
$('adoptBtn').href = ADOPT_BASE;

fetch('../animals.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => { animalsData = d; }).catch(() => {});

const logo = new Image();
logo.onload = () => Art.buildWalls(logo);
logo.src = 'images/cpr_logo.png';

checkpoint = readSave();
if (checkpoint) {
  $('continueBtn').textContent = `CONTINUE: LEVEL ${checkpoint.level + 1}`;
  $('continueBtn').classList.remove('hidden');
  $('startBtn').textContent = 'START OVER';
}
$('hiTitle').textContent = game.hi ? `Your high score: ${game.hi}` : '';

// Title screen backdrop: render level 1 behind the overlay
loadLevel(0, false);
game.mode = 'title';
requestAnimationFrame(loop);
