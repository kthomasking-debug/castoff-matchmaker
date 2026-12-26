'use strict';
// All art is generated in code: wall textures, floor/ceiling tiles and pixel sprites.
const Art = (() => {
  const T = 64;

  function mkCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noise(ctx, rand, count, light = 'rgba(255,255,255,0.07)', dark = 'rgba(0,0,0,0.12)') {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = rand() < 0.5 ? light : dark;
      ctx.fillRect((rand() * T) | 0, (rand() * T) | 0, 1, 1);
    }
  }

  // ---------- Wall textures ----------
  function texBlock(base, mortar, seed) {
    const c = mkCanvas(T, T);
    const g = c.getContext('2d');
    const r = rng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, T, T);
    for (let row = 0; row < 4; row++) {
      const y = row * 16;
      const off = (row % 2) * 16;
      g.fillStyle = mortar;
      g.fillRect(0, y, T, 2);
      for (let x = -off; x < T; x += 32) g.fillRect(((x % T) + T) % T, y, 2, 16);
      // per brick tint
      for (let x = -off; x < T; x += 32) {
        g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
        g.fillRect(((x % T) + T) % T + 2, y + 2, 30, 14);
      }
    }
    noise(g, r, 260);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 58, T, 6);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(0, 58, T, 1);
    return c;
  }

  function texWood() {
    const c = mkCanvas(T, T);
    const g = c.getContext('2d');
    const r = rng(77);
    const shades = ['#a57a4e', '#9a7046', '#b08358', '#936a42'];
    for (let p = 0; p < 4; p++) {
      g.fillStyle = shades[p];
      g.fillRect(p * 16, 0, 16, T);
      for (let i = 0; i < 7; i++) {
        g.fillStyle = 'rgba(60,35,15,0.22)';
        g.fillRect(p * 16 + 1 + ((r() * 14) | 0), 0, 1, T);
      }
      g.fillStyle = 'rgba(30,15,5,0.7)';
      g.fillRect(p * 16, 0, 1, T);
    }
    // knots
    for (let i = 0; i < 2; i++) {
      const kx = 8 + ((r() * 48) | 0);
      const ky = 8 + ((r() * 48) | 0);
      g.fillStyle = 'rgba(60,30,10,0.55)';
      g.beginPath();
      g.ellipse(kx, ky, 3, 4, 0, 0, 7);
      g.fill();
    }
    // cross beam + screws
    g.fillStyle = '#7a5733';
    g.fillRect(0, 28, T, 8);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 36, T, 1);
    g.fillStyle = '#c9ccd4';
    [8, 24, 40, 56].forEach((x) => g.fillRect(x, 31, 2, 2));
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 58, T, 6);
    return c;
  }

  function texDoor(open) {
    const c = mkCanvas(T, T);
    const g = c.getContext('2d');
    const body = open ? '#22a85a' : '#ff6d4d';
    const dark = open ? '#16783f' : '#d4492e';
    const light = open ? '#5be08f' : '#ff9a80';
    g.fillStyle = body;
    g.fillRect(0, 0, T, T);
    g.fillStyle = dark;
    g.fillRect(0, 0, 3, T);
    g.fillRect(T - 3, 0, 3, T);
    g.fillRect(0, 0, T, 3);
    // panels
    g.fillStyle = dark;
    g.fillRect(8, 22, 20, 30);
    g.fillRect(36, 22, 20, 30);
    g.fillStyle = light;
    g.fillRect(10, 24, 16, 26);
    g.fillRect(38, 24, 16, 26);
    g.fillStyle = body;
    g.fillRect(11, 25, 14, 24);
    g.fillRect(39, 25, 14, 24);
    // sign
    g.fillStyle = '#fff';
    g.fillRect(14, 6, 36, 12);
    g.fillStyle = open ? '#16783f' : '#2a1640';
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    g.fillText(open ? 'GO!' : 'EXIT', 32, 16);
    if (!open) {
      // padlock
      g.fillStyle = '#fde047';
      g.fillRect(26, 34, 12, 10);
      g.strokeStyle = '#fde047';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(32, 34, 4, Math.PI, 0);
      g.stroke();
      g.fillStyle = '#2a1640';
      g.fillRect(31, 37, 2, 4);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(4, 4, T - 8, 2);
    }
    g.fillStyle = '#fde047';
    g.beginPath();
    g.arc(56, 38, 2, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 58, T, 6);
    return c;
  }

  function texCouch() {
    const c = mkCanvas(T, T);
    const g = c.getContext('2d');
    const r = rng(33);
    g.fillStyle = '#b8503c';
    g.fillRect(0, 0, T, T);
    for (let y = 0; y < T; y += 2) {
      g.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      g.fillRect(0, y, T, 1);
    }
    // tufted diamond creases
    g.strokeStyle = 'rgba(60,15,10,0.5)';
    g.lineWidth = 1;
    for (let i = -T; i <= T * 2; i += 21) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + T, T);
      g.moveTo(i + T, 0);
      g.lineTo(i, T);
      g.stroke();
    }
    g.fillStyle = '#5a1d14';
    [[10, 10], [31, 10], [52, 10], [20, 31], [42, 31], [10, 52], [31, 52], [52, 52]].forEach(([x, y]) => {
      g.beginPath();
      g.arc(x, y, 2, 0, 7);
      g.fill();
    });
    noise(g, r, 200);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 58, T, 6);
    return c;
  }

  function texPoster(logoImg) {
    const c = texBlock('#4a2570', '#2e1648', 91);
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(11, 9, 44, 46);
    g.fillStyle = '#fff';
    g.fillRect(9, 7, 44, 46);
    g.fillStyle = '#cab6e1';
    g.fillRect(9, 7, 44, 2);
    if (logoImg && logoImg.complete && logoImg.naturalWidth) {
      g.drawImage(logoImg, 15, 11, 32, 32);
    } else {
      g.fillStyle = '#49256f';
      g.beginPath();
      g.arc(31, 30, 9, 0, 7);
      g.fill();
      [[22, 20], [28, 17], [34, 17], [40, 20]].forEach(([x, y]) => {
        g.beginPath();
        g.arc(x, y, 3, 0, 7);
        g.fill();
      });
    }
    g.fillStyle = '#ff6d4d';
    g.font = 'bold 9px sans-serif';
    g.textAlign = 'center';
    g.fillText('ADOPT!', 31, 50);
    return c;
  }

  // ---------- Floor and ceiling tiles (as Uint32 pixel data) ----------
  function toU32(canvas) {
    const d = canvas.getContext('2d').getImageData(0, 0, T, T);
    return new Uint32Array(d.data.buffer.slice(0));
  }

  const rgb = (a, k = 1) => `rgb(${Math.min(255, a[0] * k) | 0},${Math.min(255, a[1] * k) | 0},${Math.min(255, a[2] * k) | 0})`;

  function floorTile(theme) {
    const c = mkCanvas(T, T);
    const g = c.getContext('2d');
    const r = rng(5);
    if (theme.floor === 'tile') {
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          g.fillStyle = (x + y) % 2 ? rgb(theme.floorA) : rgb(theme.floorB);
          g.fillRect(x * 32, y * 32, 32, 32);
        }
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, 0, T, 1);
      g.fillRect(0, 32, T, 1);
      g.fillRect(0, 0, 1, T);
      g.fillRect(32, 0, 1, T);
    } else if (theme.floor === 'boards') {
      for (let row = 0; row < 4; row++) {
        g.fillStyle = rgb(theme.floorA, row % 2 ? 1 : 0.92);
        g.fillRect(0, row * 16, T, 16);
        g.fillStyle = 'rgba(30,15,5,0.55)';
        g.fillRect(0, row * 16, T, 1);
        const jx = (row * 23) % T;
        g.fillRect(jx, row * 16, 1, 16);
        for (let i = 0; i < 5; i++) {
          g.fillStyle = 'rgba(40,20,5,0.18)';
          g.fillRect((r() * T) | 0, row * 16 + 2 + ((r() * 12) | 0), 8 + ((r() * 10) | 0), 1);
        }
      }
    } else {
      // rug with diamond pattern
      g.fillStyle = rgb(theme.floorB);
      g.fillRect(0, 0, T, T);
      g.fillStyle = rgb(theme.floorA);
      g.beginPath();
      g.moveTo(32, 2);
      g.lineTo(62, 32);
      g.lineTo(32, 62);
      g.lineTo(2, 32);
      g.closePath();
      g.fill();
      g.fillStyle = '#e8c9a0';
      g.beginPath();
      g.moveTo(32, 14);
      g.lineTo(50, 32);
      g.lineTo(32, 50);
      g.lineTo(14, 32);
      g.closePath();
      g.fill();
      g.fillStyle = rgb(theme.floorB);
      g.beginPath();
      g.arc(32, 32, 6, 0, 7);
      g.fill();
    }
    noise(g, r, 200);
    return toU32(c);
  }

  function ceilTile(theme) {
    const c = mkCanvas(T, T);
    const g = c.getContext('2d');
    const r = rng(11);
    if (theme.ceil === 'sky') {
      g.fillStyle = '#0d1230';
      g.fillRect(0, 0, T, T);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = r() < 0.2 ? '#fff6c8' : 'rgba(255,255,255,0.7)';
        g.fillRect((r() * T) | 0, (r() * T) | 0, 1, 1);
      }
      g.fillStyle = '#fff6c8';
      g.beginPath();
      g.arc(44, 20, 4, 0, 7);
      g.fill();
      g.fillStyle = '#0d1230';
      g.beginPath();
      g.arc(46, 19, 3.4, 0, 7);
      g.fill();
    } else if (theme.ceil === 'beams') {
      g.fillStyle = '#2a1830';
      g.fillRect(0, 0, T, T);
      g.fillStyle = '#6b4a34';
      g.fillRect(0, 26, T, 12);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, 38, T, 2);
      g.fillStyle = '#ffd98a';
      g.fillRect(28, 8, 8, 6);
    } else {
      g.fillStyle = '#1b0f2c';
      g.fillRect(0, 0, T, T);
      g.fillStyle = '#31204a';
      g.fillRect(2, 2, 28, 28);
      g.fillRect(34, 34, 28, 28);
      g.fillStyle = '#d9d2ea';
      g.fillRect(8, 8, 16, 16);
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.fillRect(10, 10, 12, 12);
    }
    noise(g, r, 80);
    return toU32(c);
  }

  // ---------- Pixel sprites ----------
  function makeSprite(rows, pal) {
    const w = 16;
    const rr = rows.map((s) => s.padEnd(w, '.').slice(0, w));
    let top = 0;
    let bot = rr.length - 1;
    const empty = (s) => /^\.*$/.test(s);
    while (top < bot && empty(rr[top])) top++;
    while (bot > top && empty(rr[bot])) bot--;
    const trimmed = rr.slice(top, bot + 1);
    const c = mkCanvas(w, trimmed.length);
    const g = c.getContext('2d');
    trimmed.forEach((row, y) => {
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.' || !pal[ch]) continue;
        g.fillStyle = pal[ch];
        g.fillRect(x, y, 1, 1);
      }
    });
    return { canvas: c, h: trimmed.length, flash: null };
  }

  function whiteVariant(spr, color) {
    const c = mkCanvas(16, spr.h);
    const g = c.getContext('2d');
    g.drawImage(spr.canvas, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, 16, spr.h);
    return { canvas: c, h: spr.h };
  }

  const VAC_ROWS = [
    '.......gg.......',
    '.......gg.......',
    '......gGGg......',
    '.....rrrrrr.....',
    '....rrrrrrrr....',
    '...rrkkrrkkrr...',
    '...rryyrryyrr...',
    '...rrkyrrykrr...',
    '...rrrrrrrrrr...',
    '...rrkkkkkkrr...',
    '...rrkwkwkwrr...',
    '...RRRRRRRRRR...',
    '..kkkkkkkkkkkk..',
    '.kkgkkkkkkkkgkk.',
    '.kkkkkkkkkkkkkk.',
    '..kk........kk..',
  ];
  const CAMERA_ROWS = [
    '....kkkkk..yyyy.',
    '....kGGGk..yWWy.',
    '.kkkkkkkkkkkyyk.',
    '.kggggggggggggk.',
    '.kRRgkkkkkkgRRk.',
    '.kggkbbbbbbkggk.',
    '.kgkbbkkkkbbkgk.',
    '.kgkbkrrrrkbkgk.',
    '.kgkbkrWWrkbkgk.',
    '.kgkbkrrrrkbkgk.',
    '.kgkbbkkkkbbkgk.',
    '.kggkbbbbbbkggk.',
    '.kGGGkkkkkkGGGk.',
    '.kkkkkkkkkkkkkk.',
  ];
  const PHONE_ROWS = [
    '...kkkkkkkkkk...',
    '..kvvvvvvvvvvk..',
    '..kvkkkvvkkkvk..',
    '..kvkWkvvkWkvk..',
    '..kvkkkvvkkkvk..',
    '..kvvvvyyvvvvk..',
    '..kvvvvvvvvvvk..',
    '..kvrrrrrrrrvk..',
    '..kvrWrWrWrrvk..',
    '..kvvvvvvvvvvk..',
    '..kVVVVVVVVVVk..',
    '...kkkkkkkkkk...',
    '....k......k....',
    '...kk......kk...',
  ];
  const PAPARAZZO_ROWS = [
    '.....kkkkkk.....',
    '....kPPPPkkk....',
    '....krrrrrrk....',
    '..kkkkkkkkkkkk..',
    '...yyyyy........',
    '...yWWWykkkkk...',
    'kkkyyyyykkkkkkkk',
    'kvvvvvvvvvvvvvvk',
    'kvRRkkkkkkkkRRvk',
    'kvvkbbbbbbbbkvvk',
    'kvkbbkkkkkkbbkvk',
    'kvkbkrrrrrrkbkvk',
    'kvkbkrrWWrrkbkvk',
    'kvkbkrrWWrrkbkvk',
    'kvkbkrrrrrrkbkvk',
    'kvkbbkkkkkkbbkvk',
    'kvvkbbbbbbbbkvvk',
    'kVVVkkkkkkkkVVVk',
    'kkkkkkkkkkkkkkkk',
    '......kggk......',
    '.....kgkkgk.....',
    '....kgkggkgk....',
    '...kgk.gg.kgk...',
    '..kgk..gg..kgk..',
  ];
  const KIBBLE_ROWS = [
    '......oOo.......',
    '....oOoOOoOo....',
    '...OoOOoOoOOo...',
    '..oOOoOoOOoOoO..',
    '.vvvvvvvvvvvvvv.',
    '.vllllllllllllv.',
    '..vvvwvvwvvvvv..',
    '..vvvvwwvvvvvv..',
    '...VVVVVVVVVV...',
  ];
  const SCRATCH_ROWS = [
    '...m...m..kkk...',
    '.m...m...ksssk..',
    '...m....ksssk...',
    '.......ksssk....',
    '..kkk.ksssk.....',
    '.kssskssskkk....',
    '.ksskssssssssk..',
    '..kssksssssssk..',
    '.ksksskssssssk..',
    '..kskssksssssk..',
    '...kkskssssssk..',
    '.....kkssssskvv.',
    '.......kkkkkvvvv',
    '..........vvvvvv',
  ];
  const BLANKEY_ROWS = [
    '.pppppppppppppp.',
    'ppwpwpppppwpwppp',
    'ppwwwpppppwwwppp',
    'pppwpppppppwpppp',
    'ppppppwpwppppppp',
    'ppppppwwwppppppp',
    'pppppppwpppppppp',
    'ppwpwpppppwpwppp',
    'ppwwwpppppwwwppp',
    'pppwpppppppwpppp',
    'dddddddddddddddd',
    '.dddddddddddddd.',
  ];
  const KEY_ROWS = [
    '....yyyyyy......',
    '...yyYYYYyy.....',
    '...yy....yy.....',
    '...yy....yy.....',
    '...yyYYYYyy.....',
    '....yyyyyy......',
    '......yy........',
    '......yy........',
    '......yyyy......',
    '......yy........',
    '......yyyyy.....',
    '......yy........',
  ];
  const YARN_ROWS = [
    '.....oooooo.....',
    '....oOOOOOOo....',
    '...oOoOoOOOOo...',
    '..oOOoOOoOOOOo..',
    '..oOOOoOOoOOOo..',
    '..oOOOOoOOOoOo..',
    '...oOOOOoOOoo...',
    '....ooOOOooo....',
    '.....oooooo.....',
  ];
  const LASER_ROWS = [
    '..........rr....',
    '.........rRRr...',
    '.........rRRr...',
    '....kkkkkkrr....',
    '...kggggggk.....',
    '...kgwwwwgk.....',
    '...kggggggk.....',
    '....kkkkkk......',
  ];
  const BOLT_ROWS = [
    '.......yyyy.....',
    '......yyyy......',
    '.....yyyy.......',
    '....yyyyyyy.....',
    '.......yyyy.....',
    '......yyyy......',
    '.....yyy........',
    '....yy..........',
  ];

  const SPR = {};
  function buildSprites() {
    const vp = { r: '#dc2626', R: '#7f1d1d', k: '#111827', g: '#d1d5db', G: '#9ca3af', y: '#facc15', w: '#ffffff' };
    SPR.vac = makeSprite(VAC_ROWS, vp);
    const cam = { k: '#111827', g: '#6b7280', G: '#374151', b: '#93c5fd', r: '#dc2626', R: '#f43f5e', W: '#ffffff', y: '#fde047', v: '#7c3aed', V: '#4c1d95', P: '#ffffff' };
    SPR.camera = makeSprite(CAMERA_ROWS, cam);
    SPR.phone = makeSprite(PHONE_ROWS, { ...cam, v: '#0ea5e9', V: '#0369a1', r: '#7f1d1d' });
    SPR.mega = makeSprite(PAPARAZZO_ROWS, cam);
    SPR.kibble = makeSprite(KIBBLE_ROWS, { o: '#92400e', O: '#c2783a', v: '#6d3fa3', V: '#49256f', l: '#cab6e1', w: '#ffffff' });
    SPR.scratch = makeSprite(SCRATCH_ROWS, { k: '#5b3a29', s: '#f2c9a1', v: '#ff6d4d', m: '#fde047' });
    SPR.blankey = makeSprite(BLANKEY_ROWS, { p: '#f9b4b0', w: '#ffffff', d: '#e0486b' });
    SPR.key = makeSprite(KEY_ROWS, { y: '#fde047', Y: '#ca8a04' });
    SPR.yarn = makeSprite(YARN_ROWS, { o: '#e5472a', O: '#ff8f77' });
    SPR.yarnBounce = makeSprite(YARN_ROWS, { o: '#6d3fa3', O: '#cab6e1' });
    SPR.yarnLaser = makeSprite(YARN_ROWS, { o: '#b91c1c', O: '#ffffff' });
    SPR.laser = makeSprite(LASER_ROWS, { r: '#ef4444', R: '#fecaca', k: '#111827', g: '#6b7280', w: '#e5e7eb' });
    SPR.zoom = makeSprite(BOLT_ROWS, { y: '#fde047' });
    SPR.bounce = makeSprite(YARN_ROWS, { o: '#6d3fa3', O: '#cab6e1' });
    ['vac', 'camera', 'phone', 'mega'].forEach((k) => {
      SPR[k].flash = whiteVariant(SPR[k], '#ffffff');
      SPR[k].warn = whiteVariant(SPR[k], '#facc15');
    });
  }

  // ---------- Public API ----------
  const TEX = {};
  const FLAT = { floor: null, ceil: null };

  function buildWalls(logoImg) {
    TEX[1] = texBlock('#52307f', '#34194f', 12);
    TEX[2] = texWood();
    TEX[3] = texDoor(false);
    TEX.doorOpen = texDoor(true);
    TEX[4] = texCouch();
    TEX[5] = texPoster(logoImg);
  }

  function setTheme(theme) {
    FLAT.floor = floorTile(theme);
    FLAT.ceil = ceilTile(theme);
  }

  buildSprites();
  buildWalls(null);

  return { TEX, SPR, FLAT, buildWalls, setTheme, T };
})();
