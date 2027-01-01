'use strict';
// Level data. Wall chars: # violet block, W catio wood, P poster wall (CPR logo), C couch cushion wall, D exit door.
// Entity chars (sit on floor): S start, a camera, r phone, v vacuum (one per level), M the Paparazzo,
// c dry food, h chin scratch, B pink blankey, k golden catnip key, l laser pointer, z zoomies, b bouncy yarn,
// q the buzzing toy mouse.
const LEVELS = [
  {
    name: 'LEVEL 1: THE CAT ROOM',
    intro: '4:00 AM! Get the Golden Catnip Key. Do not get caught being cute.',
    par: 100,
    theme: { floor: 'tile', ceil: 'panels', floorA: [74, 62, 94], floorB: [62, 50, 82], tempo: 112, track: 'audio/bean_jazz_catroom.mp3', loop: 51.2001 },
    rows: [
      'P#############',
      '#S..q.#k....c#',
      '#.WW..#..WWW.#',
      '#.W.a.....W..#',
      '#.c.##.##....#',
      '#..h#...#.WWa#',
      '##.##..v..W..#',
      '#.....WW.....#',
      '#.W..aW..##..#',
      '#.WW.c...#.a.D',
      '#....b...#.c.#',
      '#############P',
    ],
  },
  {
    name: 'LEVEL 2: THE CATIO',
    intro: 'The catio! Phones are fast, but one swat drops them.',
    par: 130,
    theme: { floor: 'boards', ceil: 'sky', floorA: [118, 88, 62], floorB: [100, 74, 52], tempo: 124, track: 'audio/bean_jazz_catio.mp3', loop: 52.0405 },
    rows: [
      '################',
      '#S.q.#....W...c#',
      '#..h.#....W..a.#',
      '#..c.......WWW.#',
      '###.####.......#',
      '#...r..#...WW.z#',
      '#.WW...#.......#',
      '#.W..k...B.#..a#',
      '#.....###..#...#',
      '#.c...#.....b..D',
      '#...v...#..l...#',
      '################',
    ],
  },
  {
    name: 'LEVEL 3: THE FOREVER COUCH',
    intro: 'The Forever Couch lobby! The Paparazzo guards the exit.',
    par: 160,
    theme: { floor: 'rug', ceil: 'beams', floorA: [96, 52, 70], floorB: [74, 38, 58], tempo: 134, track: 'audio/bean_jazz_boss.mp3', loop: 56.4674 },
    rows: [
      '##P#######P#######',
      '#Sq.#.......#..c.#',
      '#.h.#..a....#....#',
      '#.c.....CC.r....k#',
      '#.####.....#####.#',
      '#...a..z..B.W.h..#',
      '#.WW........r.M..D',
      '#.W.....CC...l...#',
      '#.......##.....c.#',
      '#...c.v..........#',
      '#......#.......c.#',
      '#.......b........#',
      '##################',
    ],
  },
];

const TILE_CHARS = { '#': 1, W: 2, D: 3, C: 4, P: 5 };
const ENTITY_CHARS = { a: 'camera', v: 'vac', r: 'phone', M: 'mega', c: 'kibble', h: 'scratch', B: 'blankey', k: 'key', l: 'laser', z: 'zoom', b: 'bounce', q: 'mouse' };

function parseLevel(def) {
  const h = def.rows.length;
  const w = def.rows[0].length;
  const map = new Uint8Array(w * h);
  const spawns = [];
  const doors = [];
  let start = { x: 1.5, y: 1.5 };
  for (let y = 0; y < h; y++) {
    const row = def.rows[y];
    if (row.length !== w) throw new Error(`${def.name}: row ${y} is ${row.length} wide, expected ${w}`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (TILE_CHARS[ch]) {
        map[y * w + x] = TILE_CHARS[ch];
        if (ch === 'D') doors.push({ x, y });
      } else if (ch === 'S') {
        start = { x: x + 0.5, y: y + 0.5 };
      } else if (ENTITY_CHARS[ch]) {
        spawns.push({ type: ENTITY_CHARS[ch], x: x + 0.5, y: y + 0.5 });
      }
    }
  }
  return { name: def.name, intro: def.intro, par: def.par, theme: def.theme, w, h, map, spawns, doors, start };
}

if (typeof module !== 'undefined') module.exports = { LEVELS, parseLevel };
