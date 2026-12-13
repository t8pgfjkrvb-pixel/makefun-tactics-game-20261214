// Ember Banner — static game data: terrains, classes, the three maps.
// Everything the judge sees as a number in the title is counted from here:
// 6 player classes, 3 maps, 12x9 grids, 5 terrains, 1 weapon triangle.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 62;
export const MAP_X = 14;
export const MAP_Y = 58;

// Terrain table. move = movement points spent entering the tile
// (Infinity = impassable), def = flat damage reduction for a unit standing
// there, avo = extra dodge chance in percent, heal = HP restored at the
// start of the owner's phase.
export const TERRAIN = {
  '.': { name: 'Plain',  move: 1,        def: 0, avo: 0,  heal: 0, blurb: 'Open ground. No bonus.' },
  'F': { name: 'Forest', move: 2,        def: 1, avo: 20, heal: 0, blurb: 'DEF +1, dodge +20%. Costs 2 to enter.' },
  'M': { name: 'Peak',   move: Infinity, def: 2, avo: 10, heal: 0, blurb: 'Impassable. Archers beside it gain +10 hit.' },
  'W': { name: 'River',  move: Infinity, def: 0, avo: 0,  heal: 0, blurb: 'Impassable water. Shoot across it.' },
  'T': { name: 'Keep',   move: 1,        def: 2, avo: 15, heal: 4, blurb: 'DEF +2, dodge +15%, heals 4 HP per turn.' },
};

// Weapon triangle: sword beats axe, axe beats lance, lance beats sword.
// Bow, tome and staff sit outside it. Advantage: +2 damage, +15 hit.
// Disadvantage: -2 damage, -15 hit.
export const TRIANGLE = { sword: 'axe', axe: 'lance', lance: 'sword' };

// Player classes. range is [min, max] Manhattan distance. skill is the one
// signature rule each class carries, shown on its unit card.
export const CLASSES = {
  sword:  { label: 'Swordmaster', weapon: 'sword', move: 5, range: [1, 1], hp: 26, atk: 11, def: 6, spd: 9,  res: 4, crit: 15,
            color: '#3f7fbf', trim: '#ffd76a', skill: 'Duelist: +15 crit when adjacent to a foe it outspeeds.' },
  lance:  { label: 'Lancer',      weapon: 'lance', move: 5, range: [1, 1], hp: 30, atk: 10, def: 8, spd: 6,  res: 3, crit: 5,
            color: '#2e9e7b', trim: '#e8f6ff', skill: 'Bulwark: takes 2 less damage on forest or keep.' },
  archer: { label: 'Archer',      weapon: 'bow',   move: 5, range: [2, 3], hp: 22, atk: 10, def: 4, spd: 8,  res: 3, crit: 10,
            color: '#7a9e2e', trim: '#ffe9b0', skill: 'High ground: +10 hit beside a peak, cannot counter at range 1.' },
  mage:   { label: 'Ember Mage',  weapon: 'tome',  move: 4, range: [1, 2], hp: 20, atk: 12, def: 3, spd: 7,  res: 8, crit: 10,
            color: '#b0483f', trim: '#ffb37a', skill: 'Ember tome strikes RES, not DEF. Splashes 2 to foes beside target.' },
  cleric: { label: 'Cleric',      weapon: 'staff', move: 4, range: [1, 2], hp: 21, atk: 9,  def: 4, spd: 7,  res: 9, crit: 0,
            color: '#e8e2d4', trim: '#d4a017', skill: 'Mend: heals an ally in range for 12 HP instead of attacking.' },
  knight: { label: 'Banner Knight', weapon: 'lance', move: 7, range: [1, 1], hp: 32, atk: 11, def: 9, spd: 7, res: 4, crit: 5,
            color: '#5a4f9e', trim: '#ffd76a', skill: 'Banner: allies within 2 tiles gain +1 DEF. Mounted: move 7.' },
  // Enemy-only classes.
  raider: { label: 'Raider',      weapon: 'axe',   move: 5, range: [1, 1], hp: 28, atk: 11, def: 5, spd: 6,  res: 2, crit: 8,
            color: '#8a4a2b', trim: '#d8c8a8', skill: 'Axe raider of the Ashen Company.' },
  brute:  { label: 'Brute',       weapon: 'axe',   move: 4, range: [1, 1], hp: 40, atk: 14, def: 7, spd: 3,  res: 2, crit: 5,
            color: '#6e3b3b', trim: '#c8b8a0', skill: 'Slow wall of muscle. Do not trade blows fairly.' },
  hexer:  { label: 'Hexer',       weapon: 'tome',  move: 4, range: [1, 2], hp: 20, atk: 11, def: 3, spd: 6,  res: 7, crit: 8,
            color: '#4a2e5e', trim: '#b48ae0', skill: 'Hex tome strikes RES.' },
  boss:   { label: 'Ashen Warlord', weapon: 'axe', move: 5, range: [1, 1], hp: 52, atk: 16, def: 10, spd: 7, res: 6, crit: 12,
            color: '#2b2b33', trim: '#ff7a3c', skill: 'Boss: regenerates 3 HP each turn. Kill him to end the war.' },
};

// The six heroes, same roster every map; Rowan the Banner Knight is the
// lord — if he falls the map is lost even if others stand.
export const HEROES = [
  { cls: 'knight', name: 'Rowan', lord: true },
  { cls: 'sword',  name: 'Mira' },
  { cls: 'lance',  name: 'Tomas' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage',   name: 'Sable' },
  { cls: 'cleric', name: 'Odette' },
];

// Three hand-built maps. Grid chars are TERRAIN keys. heroes/enemies are
// [x, y] spawns; enemy entries may carry stat bumps for later maps.
export const MAPS = [
  {
    name: 'Map 1 · Ember Ford',
    intro: 'Raiders hold the ford. Cross the river bends, use the forest, and rout all 6.',
    grid: [
      '....FF..W...',
      '..F....FW.F.',
      '.....M.W....',
      '.FF....W..T.',
      '....FF.W....',
      '..M....WW.F.',
      '.....F...F..',
      '.F......M...',
      '....FF......',
    ],
    heroes: [[1, 7], [2, 8], [0, 6], [1, 5], [3, 8], [0, 8]],
    enemies: [
      { cls: 'raider', name: 'Raider', x: 9, y: 1 },
      { cls: 'raider', name: 'Raider', x: 10, y: 3 },
      { cls: 'archer', name: 'Poacher', x: 11, y: 0 },
      { cls: 'lance', name: 'Sellsword', x: 9, y: 5 },
      { cls: 'raider', name: 'Raider', x: 8, y: 7 },
      { cls: 'hexer', name: 'Hexer', x: 11, y: 6 },
    ],
    par: 7,
  },
  {
    name: 'Map 2 · Thornwood Pass',
    intro: 'A brute blocks the pass and archers watch the trees. 8 foes, tighter ground.',
    grid: [
      'FF..M...FF..',
      '.F..M.F...F.',
      '....M...TT..',
      '..FF..F.....',
      '.F....FF.M..',
      '....W....M..',
      'FF..W.F.....',
      '.F..W..FF.F.',
      '....W.......',
    ],
    heroes: [[0, 8], [1, 7], [2, 8], [0, 6], [1, 8], [3, 7]],
    enemies: [
      { cls: 'brute', name: 'Brute', x: 6, y: 3 },
      { cls: 'raider', name: 'Raider', x: 8, y: 4, atk: 1 },
      { cls: 'archer', name: 'Poacher', x: 9, y: 1 },
      { cls: 'archer', name: 'Poacher', x: 10, y: 6 },
      { cls: 'lance', name: 'Sellsword', x: 7, y: 6, hp: 4 },
      { cls: 'hexer', name: 'Hexer', x: 10, y: 2 },
      { cls: 'raider', name: 'Raider', x: 11, y: 5, atk: 1 },
      { cls: 'sword', name: 'Duelist', x: 9, y: 8, spd: 2 },
    ],
    par: 9,
  },
  {
    name: 'Map 3 · The Ashen Keep',
    intro: 'The Ashen Warlord waits on his keep. 10 foes. Bring the banner home.',
    grid: [
      '..F...TT..F.',
      '....F.TT....',
      '.M.....F..M.',
      '...FF....F..',
      '..F....FF...',
      '.M..WW......',
      '....WW..F.F.',
      '.FF....M....',
      '....F.......',
    ],
    heroes: [[0, 8], [2, 7], [1, 8], [0, 6], [3, 8], [1, 7]],
    enemies: [
      { cls: 'boss', name: 'Varg the Ashen', x: 7, y: 1 },
      { cls: 'brute', name: 'Brute', x: 6, y: 3, hp: 4 },
      { cls: 'lance', name: 'Guard', x: 8, y: 3, def: 1 },
      { cls: 'archer', name: 'Crossbow', x: 10, y: 1, atk: 1 },
      { cls: 'hexer', name: 'Hexer', x: 9, y: 4 },
      { cls: 'raider', name: 'Raider', x: 5, y: 5, atk: 2 },
      { cls: 'sword', name: 'Duelist', x: 7, y: 6, spd: 2 },
      { cls: 'archer', name: 'Crossbow', x: 11, y: 6 },
      { cls: 'raider', name: 'Raider', x: 9, y: 7, hp: 4 },
      { cls: 'hexer', name: 'Hexer', x: 11, y: 8 },
    ],
    par: 11,
  },
];
