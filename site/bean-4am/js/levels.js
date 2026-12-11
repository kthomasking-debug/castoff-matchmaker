'use strict';
// Level data. Wall chars: # violet block, W catio wood, P poster wall (CPR logo), C couch cushion wall, D exit door.
// Entity chars (sit on floor): S start, v vacuum, r roomba, M mega vac,
// c wet-food can, k golden catnip key, l laser pointer, z zoomies, b bouncy yarn.
const LEVELS = [
  {
    name: 'LEVEL 1: THE CAT ROOM',
    intro: '4:00 AM! Find the Golden Catnip Key and escape the vacuums!',
    par: 100,
    theme: { floor: 'tile', ceil: 'panels', floorA: [74, 62, 94], floorB: [62, 50, 82], tempo: 112, track: 'audio/bean_4am_theme.mp3' },
    rows: [
      'P#############',
      '#S....#k....c#',
      '#.WW..#..WWW.#',
      '#.W.v.....W..#',
      '#.c.##.##....#',
      '#...#...#.WWv#',
      '##.##..v..W..#',
      '#.....WW.....#',
      '#.W..vW..##..#',
      '#.WW.c...#.v.D',
      '#....b...#.c.#',
      '#############P',
    ],
  },
  {
    name: 'LEVEL 2: THE CATIO',
    intro: 'Out on the catio! Roombas are fast but one swat poofs them.',
    par: 130,
    theme: { floor: 'boards', ceil: 'sky', floorA: [118, 88, 62], floorB: [100, 74, 52], tempo: 124, track: 'audio/bean_4am_theme.mp3' },
    rows: [
      '################',
      '#S...#....W...c#',
      '#....#....W..v.#',
      '#..c.......WWW.#',
      '###.####.......#',
      '#...r..#...WW.z#',
      '#.WW...#.......#',
      '#.W..k.....#..v#',
      '#.....###..#...#',
      '#.c...#.....b..D',
      '#...v...#..l...#',
      '################',
    ],
  },
  {
    name: 'LEVEL 3: THE FOREVER COUCH',
    intro: 'The Forever Couch lobby! The Mega Vac guards the exit door.',
    par: 160,
    theme: { floor: 'rug', ceil: 'beams', floorA: [96, 52, 70], floorB: [74, 38, 58], tempo: 134, track: 'audio/bean_4am_boss.mp3' },
    rows: [
      '##P#######P#######',
      '#S..#.......#..c.#',
      '#...#..v....#....#',
      '#.c.....CC.r....k#',
      '#.####.....#####.#',
      '#...v..z....W....#',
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
const ENTITY_CHARS = { v: 'vac', r: 'roomba', M: 'mega', c: 'can', k: 'key', l: 'laser', z: 'zoom', b: 'bounce' };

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
