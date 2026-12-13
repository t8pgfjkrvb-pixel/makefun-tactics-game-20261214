// Pure tactics rules: movement flood-fill, weapon ranges, combat forecast,
// enemy target choice, win/lose and rank. No DOM, no canvas — the Node test
// suite imports this file directly and checks the numbers the UI displays.
import { CLASSES, COLS, ROWS, TERRAIN, TRIANGLE } from './config.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
export function makeUnit(spec, team) {
  const base = CLASSES[spec.cls];
  const u = {
    id: nextId++, cls: spec.cls, name: spec.name, team,
    x: spec.x, y: spec.y, lord: !!spec.lord, boss: spec.cls === 'boss',
    weapon: base.weapon, move: base.move, range: base.range.slice(),
    maxHp: base.hp + (spec.hp || 0), atk: base.atk + (spec.atk || 0),
    def: base.def + (spec.def || 0), spd: base.spd + (spec.spd || 0),
    res: base.res, crit: base.crit, acted: false, alive: true,
    px: spec.x, py: spec.y, flash: 0, lunge: 0, lungeDir: [0, 0],
  };
  u.hp = u.maxHp;
  return u;
}

export function terrainAt(grid, x, y) {
  return TERRAIN[grid[y][x]];
}

// Dijkstra over terrain entry costs. Occupied tiles: allies may be passed
// through but not stopped on; enemies block entirely. Returns a Map of
// "x,y" -> {x, y, cost, prev} for every tile the unit can end its move on
// (including its start tile at cost 0).
export function moveRange(unit, grid, units) {
  const occupied = new Map();
  for (const u of units) if (u.alive && u.id !== unit.id) occupied.set(key(u.x, u.y), u);
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(grid, nx, ny).move;
      if (!isFinite(step)) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const seen = best.get(key(nx, ny));
      if (!seen || cost < seen.cost) {
        best.set(key(nx, ny), { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end on an ally's tile.
  for (const [k, node] of [...best]) {
    const occ = occupied.get(k);
    if (occ && !(node.x === unit.x && node.y === unit.y)) best.delete(k);
  }
  return best;
}

// Reconstruct the tile path moveRange found, for slide animation.
export function pathTo(range, x, y) {
  const path = [];
  let node = range.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? range.get(node.prev) : null;
  }
  return path;
}

// Every tile a unit standing at (x, y) could strike with its weapon ring.
export function attackTiles(unit, x, y) {
  const out = [];
  const [lo, hi] = unit.range;
  for (let ty = y - hi; ty <= y + hi; ty++) {
    for (let tx = x - hi; tx <= x + hi; tx++) {
      if (!inBounds(tx, ty)) continue;
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= lo && d <= hi) out.push({ x: tx, y: ty });
    }
  }
  return out;
}

// Union of attack tiles from every reachable move tile: the red danger
// overlay shown while a unit is selected.
export function threatTiles(unit, range) {
  const set = new Set();
  for (const node of range.values()) {
    for (const t of attackTiles(unit, node.x, node.y)) set.add(key(t.x, t.y));
  }
  return set;
}

export function canHit(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const d = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  return d >= attacker.range[0] && d <= attacker.range[1];
}

// +1 advantage, -1 disadvantage, 0 neutral, by the weapon triangle.
export function triangleEdge(weaponA, weaponB) {
  if (TRIANGLE[weaponA] === weaponB) return 1;
  if (TRIANGLE[weaponB] === weaponA) return -1;
  return 0;
}

function besidePeak(grid, u) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
    inBounds(u.x + dx, u.y + dy) && grid[u.y + dy][u.x + dx] === 'M');
}

// One strike's numbers: damage if it lands, hit %, crit %.
// Magic (tome) checks RES; everything else checks DEF plus terrain DEF.
// The Banner Knight aura adds +1 DEF to nearby allies of the defender.
export function strikeNumbers(attacker, defender, grid, units) {
  const edge = triangleEdge(attacker.weapon, defender.weapon);
  const ground = terrainAt(grid, defender.x, defender.y);
  let guard = attacker.weapon === 'tome' ? defender.res : defender.def + ground.def;
  if (defender.cls === 'lance' && (grid[defender.y][defender.x] === 'F' || grid[defender.y][defender.x] === 'T')) guard += 2;
  const banner = units.some(u => u.alive && u.team === defender.team && u.cls === 'knight' && u.id !== defender.id && dist(u, defender) <= 2);
  if (banner && attacker.weapon !== 'tome') guard += 1;
  const dmg = Math.max(0, attacker.atk + edge * 2 - guard);
  let hit = 88 + edge * 15 + (attacker.spd - defender.spd) * 2 - ground.avo;
  if (attacker.cls === 'archer' && besidePeak(grid, attacker)) hit += 10;
  hit = Math.max(30, Math.min(100, hit));
  let crit = attacker.crit;
  if (attacker.cls === 'sword' && attacker.spd > defender.spd) crit += 15;
  return { dmg, hit, crit, edge };
}

// Full exchange preview: attacker's strike, defender's counter if the
// defender's weapon ring covers the distance, and a follow-up second
// strike for whoever is at least 4 SPD faster (classic doubling).
export function forecast(attacker, defender, grid, units) {
  const d = dist(attacker, defender);
  const atk = strikeNumbers(attacker, defender, grid, units);
  const counter = d >= defender.range[0] && d <= defender.range[1] && defender.weapon !== 'staff'
    ? strikeNumbers(defender, attacker, grid, units) : null;
  const doubles = attacker.spd - defender.spd >= 4 ? 'attacker'
    : defender.spd - attacker.spd >= 4 ? 'defender' : null;
  return { atk, counter, doubles, distance: d };
}

// Expected damage of one strike, used by the AI to rank targets.
export function expectedDamage(numbers) {
  return numbers.dmg * (numbers.hit / 100) * (1 + numbers.crit / 100 * 1.5);
}

// Enemy brain: from every tile it can reach, consider every hero it could
// strike from there. Score prefers a kill, then the cleric, then low HP,
// then raw expected damage, minus the counter it would eat. If nothing is
// in reach, advance toward the nearest hero (path cost aware: pick the
// reachable tile minimising distance to that hero, preferring cover).
export function aiPlan(unit, grid, units) {
  const range = moveRange(unit, grid, units);
  const heroes = units.filter(u => u.alive && u.team !== unit.team);
  let best = null;
  for (const node of range.values()) {
    for (const hero of heroes) {
      if (!canHit(unit, hero, node.x, node.y)) continue;
      const ghost = { ...unit, x: node.x, y: node.y };
      const fc = forecast(ghost, hero, grid, units);
      let score = expectedDamage(fc.atk) * 10;
      if (fc.atk.dmg >= hero.hp && fc.atk.hit >= 60) score += 500;      // secure the kill
      if (hero.cls === 'cleric') score += 60;                            // kill the healer first
      if (hero.lord) score += 40;
      score += (hero.maxHp - hero.hp) * 1.5;                             // finish the wounded
      if (fc.counter) score -= expectedDamage(fc.counter) * 6;           // fear the counter
      score += terrainAt(grid, node.x, node.y).def * 4;                  // prefer cover
      if (!best || score > best.score) best = { score, moveTo: { x: node.x, y: node.y }, targetId: hero.id, range };
    }
  }
  if (best) return best;
  // No target reachable: march on the nearest hero.
  let target = null, targetDist = Infinity;
  for (const hero of heroes) {
    const d = dist(unit, hero);
    if (d < targetDist) { targetDist = d; target = hero; }
  }
  let advance = { x: unit.x, y: unit.y }, advanceScore = -Infinity;
  for (const node of range.values()) {
    const score = -dist(node, target) * 10 + terrainAt(grid, node.x, node.y).def * 3 - node.cost * 0.1;
    if (score > advanceScore) { advanceScore = score; advance = { x: node.x, y: node.y }; }
  }
  return { score: 0, moveTo: advance, targetId: null, range };
}

// 'victory' when every enemy is down (or the boss is), 'defeat' when the
// lord falls or the whole party is down, else null.
export function outcome(units) {
  const heroes = units.filter(u => u.team === 'player');
  const foes = units.filter(u => u.team === 'enemy');
  if (foes.every(u => !u.alive)) return 'victory';
  const boss = foes.find(u => u.boss);
  if (boss && !boss.alive) return 'victory';
  if (heroes.every(u => !u.alive)) return 'defeat';
  const lord = heroes.find(u => u.lord);
  if (lord && !lord.alive) return 'defeat';
  return null;
}

// S/A/B/C from turns vs par and how many heroes are still standing.
export function rank(turns, par, heroesAlive, heroesTotal) {
  let points = 100 - Math.max(0, turns - par) * 8 - (heroesTotal - heroesAlive) * 15;
  if (turns < par) points += (par - turns) * 4;
  if (points >= 92) return 'S';
  if (points >= 74) return 'A';
  if (points >= 52) return 'B';
  return 'C';
}
