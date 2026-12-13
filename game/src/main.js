// Ember Banner — game state, turn flow, combat resolution and input.
// Rules math lives in logic.js, drawing in render.js, data in config.js;
// this file wires them into a playable campaign: title/map select, player
// phase, animated enemy phase, victory/defeat with rank, and ?shot= scenes.
import { CLASSES, COLS, HEROES, MAPS, MAP_X, MAP_Y, ROWS, TILE } from './config.js';
import { aiPlan, attackTiles, canHit, forecast, key, makeUnit, moveRange, outcome, pathTo, rank, terrainAt, threatTiles } from './logic.js';
import { draw, tileCenter, W, H } from './render.js';
import { sfx, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
function seedRng(str) {
  let h = 2166136261;
  for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return function () {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const rng = seedRng(params.get('seed') || 'ember-banner');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

export const G = {
  mode: 'title', mapIndex: 0, map: MAPS[0], units: [], turn: 1, phase: 'player',
  selected: null, hoverUnit: null, cursor: { x: 1, y: 7 },
  moveTiles: null, threat: null, targetTiles: null, healTiles: null,
  menu: null, forecast: null, movedFrom: null, busy: false,
  log: [], message: '', banner: null, buttons: [], floaters: [],
  particles: [], projectiles: [], tweens: [], t: 0, frozen: false,
  kills: 0, rank: '', endLine: '', unlocked: 0,
};
try { G.unlocked = Math.min(MAPS.length - 1, Number(localStorage.getItem('ember-banner-unlocked') || 0)); } catch (e) { /* ignore */ }

const heroes = () => G.units.filter(u => u.team === 'player');
const foes = () => G.units.filter(u => u.team === 'enemy');
const unitAt = (x, y) => G.units.find(u => u.alive && u.x === x && u.y === y);

function log(line) {
  G.log.push(line);
  if (G.log.length > 40) G.log.shift();
}

export function loadMap(index) {
  G.mapIndex = index;
  G.map = MAPS[index];
  G.units = [
    ...HEROES.map((h, i) => makeUnit({ ...h, x: G.map.heroes[i][0], y: G.map.heroes[i][1] }, 'player')),
    ...G.map.enemies.map(e => makeUnit(e, 'enemy')),
  ];
  G.turn = 1; G.phase = 'player'; G.kills = 0;
  G.selected = null; G.moveTiles = null; G.threat = null;
  G.targetTiles = null; G.healTiles = null; G.menu = null; G.forecast = null;
  G.movedFrom = null; G.busy = false; G.floaters = []; G.particles = []; G.projectiles = [];
  G.log = [G.map.intro];
  G.message = `Turn 1 — select a hero. Rout all ${foes().length} foes${G.map.enemies.some(e => e.cls === 'boss') ? ' or fell the Warlord' : ''}.`;
  G.cursor = { x: G.units[0].x, y: G.units[0].y };
  G.mode = 'play';
  showBanner('YOUR PHASE', G.map.name, false);
}

function showBanner(title, sub, enemy) {
  G.banner = { title, sub, enemy, k: 0 };
}

// ------------------------------------------------------------- selection
export function selectUnit(u) {
  G.selected = u;
  G.cursor = { x: u.x, y: u.y };
  G.moveTiles = moveRange(u, G.map.grid, G.units);
  G.threat = threatTiles(u, G.moveTiles);
  G.targetTiles = foes().filter(f => f.alive && canHit(u, f)).map(f => ({ x: f.x, y: f.y }));
  G.healTiles = u.weapon === 'staff'
    ? heroes().filter(h => h.alive && h.id !== u.id && h.hp < h.maxHp && canHit(u, h)).map(h => ({ x: h.x, y: h.y }))
    : null;
  G.menu = null; G.forecast = null; G.movedFrom = null;
  G.message = `${u.name} the ${CLASSES[u.cls].label}: blue = move ${u.move}, red = strike range ${u.range[0]}${u.range[1] > u.range[0] ? '–' + u.range[1] : ''}.`;
  sfx.select();
}

function clearSelection() {
  G.selected = null; G.moveTiles = null; G.threat = null;
  G.targetTiles = null; G.healTiles = null; G.menu = null; G.forecast = null; G.movedFrom = null;
}

function openActionMenu(u) {
  const targets = foes().filter(f => f.alive && canHit(u, f));
  const healable = u.weapon === 'staff'
    ? heroes().filter(h => h.alive && h.id !== u.id && h.hp < h.maxHp && canHit(u, h)) : [];
  G.targetTiles = targets.map(f => ({ x: f.x, y: f.y }));
  G.healTiles = healable.map(h => ({ x: h.x, y: h.y }));
  G.moveTiles = null; G.threat = null;
  G.menu = [];
  if (targets.length && u.weapon !== 'staff') G.menu.push({ id: 'attack', label: `⚔ Attack (${targets.length})` });
  if (healable.length) G.menu.push({ id: 'heal', label: `✚ Heal (${healable.length})` });
  G.menu.push({ id: 'wait', label: 'Wait (Space)' });
  if (G.movedFrom) G.menu.push({ id: 'undo', label: '↩ Undo move' });
  G.message = targets.length ? 'Choose a red target, or Wait.' : healable.length ? 'Choose a green ally to mend, or Wait.' : 'No target in range — Wait to end this hero.';
}

export function openForecast(attacker, defender) {
  G.forecast = { attacker, defender, ...forecast(attacker, defender, G.map.grid, G.units) };
  G.menu = [{ id: 'confirm', label: '⚔ Strike!' }, { id: 'cancel', label: 'Cancel (Esc)' }];
  G.message = `${attacker.name} → ${defender.name}: ${G.forecast.atk.dmg} dmg at ${G.forecast.atk.hit}%${G.forecast.counter ? `, counter ${G.forecast.counter.dmg}` : ', no counter'}.`;
  sfx.click();
}

function finishUnit(u) {
  u.acted = true;
  clearSelection();
  if (checkOutcome()) return;
  const left = heroes().filter(h => h.alive && !h.acted);
  if (!left.length) {
    G.message = 'All heroes have acted — enemy phase.';
    setTimeout(() => { if (G.mode === 'play' && G.phase === 'player') enemyPhase(); }, 450);
  } else {
    G.message = `${left.length} hero${left.length > 1 ? 'es' : ''} still to act. Tab jumps to the next.`;
  }
}

function checkOutcome() {
  const result = outcome(G.units);
  if (!result) return false;
  G.mode = result;
  clearSelection();
  if (result === 'victory') {
    const alive = heroes().filter(h => h.alive).length;
    G.rank = rank(G.turn, G.map.par, alive, heroes().length);
    G.endLine = `${G.map.name} cleared in ${G.turn} turns.`;
    if (G.mapIndex === G.unlocked && G.unlocked < MAPS.length - 1) {
      G.unlocked++;
      try { localStorage.setItem('ember-banner-unlocked', String(G.unlocked)); } catch (e) { /* ignore */ }
    }
    sfx.fanfare();
  } else {
    G.endLine = heroes().find(h => h.lord && !h.alive)
      ? 'Rowan has fallen and the banner with him.'
      : 'The whole party is down.';
    sfx.defeat();
  }
  return true;
}

// --------------------------------------------------------------- combat
const wait = ms => new Promise(r => setTimeout(r, G.frozen ? 0 : ms));

function floater(u, str, color, size = 24) {
  const [x, y] = tileCenter(u.x, u.y);
  G.floaters.push({ x, y: y - 34, str, color, size, life: 1.15 });
}

function burst(u, color, n = 14) {
  const [x, y] = tileCenter(u.x, u.y);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = 30 + rng() * 90;
    G.particles.push({ x, y: y - 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, r: 2 + rng() * 3, color, life: 0.7 + rng() * 0.4 });
  }
}

async function animateMove(u, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      u.px = from.x + (to.x - from.x) * (s / steps);
      u.py = from.y + (to.y - from.y) * (s / steps);
      await wait(16);
    }
    sfx.step();
  }
  u.x = path[path.length - 1].x; u.y = path[path.length - 1].y;
  u.px = u.x; u.py = u.y;
}

async function strike(att, def, numbers) {
  if (!att.alive || !def.alive) return;
  const ranged = Math.abs(att.x - def.x) + Math.abs(att.y - def.y) > 1;
  if (ranged) {
    const [x0, y0] = tileCenter(att.x, att.y);
    const [x1, y1] = tileCenter(def.x, def.y);
    const proj = { x0, y0: y0 - 14, x1, y1: y1 - 10, k: 0, arc: att.weapon === 'bow' ? 46 : 12, kind: att.weapon === 'bow' ? 'arrow' : 'fire' };
    G.projectiles.push(proj);
    if (att.weapon === 'bow') sfx.bow(); else sfx.spell();
    for (let s = 0; s <= 10; s++) { proj.k = s / 10; await wait(24); }
    G.projectiles = G.projectiles.filter(p => p !== proj);
  } else {
    att.lungeDir = [Math.sign(def.x - att.x), Math.sign(def.y - att.y)];
    for (let s = 0; s <= 5; s++) { att.lunge = Math.sin((s / 5) * Math.PI); await wait(22); }
    att.lunge = 0;
    sfx.swing();
  }
  const roll = rng() * 100;
  if (roll > numbers.hit) {
    floater(def, 'MISS', '#cfd8e3', 20);
    log(`${att.name} swings at ${def.name} — miss!`);
    sfx.miss();
    await wait(260);
    return;
  }
  const crit = rng() * 100 < numbers.crit;
  const dmg = crit ? Math.floor(numbers.dmg * 1.5) + 2 : numbers.dmg;
  def.hp = Math.max(0, def.hp - dmg);
  def.flash = 0.6;
  floater(def, crit ? `CRIT ${dmg}!` : `-${dmg}`, crit ? '#ffd76a' : '#ff8a70', crit ? 30 : 25);
  burst(def, att.weapon === 'tome' ? '#ff9a4c' : '#e04a3a', crit ? 22 : 13);
  if (crit) sfx.crit(); else sfx.hit();
  log(`${att.name} hits ${def.name} for ${dmg}${crit ? ' (crit!)' : ''}. ${def.name} HP ${def.hp}/${def.maxHp}.`);
  // Ember splash: foes standing beside a tome target take 2.
  if (att.weapon === 'tome') {
    for (const other of G.units) {
      if (other.alive && other.team === def.team && other.id !== def.id &&
          Math.abs(other.x - def.x) + Math.abs(other.y - def.y) === 1) {
        other.hp = Math.max(0, other.hp - 2);
        floater(other, '-2 splash', '#ffb37a', 16);
        if (other.hp === 0) killUnit(other, att);
      }
    }
  }
  await wait(340);
  if (def.hp === 0 && def.alive) killUnit(def, att);
}

function killUnit(u, by) {
  u.alive = false;
  burst(u, u.team === 'player' ? '#6db3ff' : '#ff6b5e', 26);
  floater(u, u.boss ? 'WARLORD DOWN!' : 'Routed!', '#ffd76a', 22);
  log(`${u.name} is routed${by ? ' by ' + by.name : ''}!`);
  if (u.team === 'enemy') G.kills++;
  sfx.death();
}

async function resolveCombat(att, def) {
  G.busy = true;
  const fc = forecast(att, def, G.map.grid, G.units);
  await strike(att, def, fc.atk);
  if (def.alive && fc.counter && att.alive) {
    await wait(180);
    await strike(def, att, fc.counter);
  }
  if (fc.doubles === 'attacker' && att.alive && def.alive) {
    floater(att, 'Follow-up!', '#ffd76a', 18);
    await strike(att, def, fc.atk);
  } else if (fc.doubles === 'defender' && att.alive && def.alive && fc.counter) {
    floater(def, 'Follow-up!', '#ffd76a', 18);
    await strike(def, att, fc.counter);
  }
  G.busy = false;
}

async function healAlly(cleric, ally) {
  G.busy = true;
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount;
  floater(ally, `+${amount}`, '#7ee08a', 26);
  burst(ally, '#9fe8b0', 16);
  log(`${cleric.name} mends ${ally.name} for ${amount}. HP ${ally.hp}/${ally.maxHp}.`);
  sfx.heal();
  await wait(420);
  G.busy = false;
}

// ------------------------------------------------------------ enemy phase
async function enemyPhase() {
  if (G.mode !== 'play') return;
  clearSelection();
  G.phase = 'enemy';
  G.busy = true;
  showBanner('ENEMY PHASE', `Turn ${G.turn} — the Ashen Company moves`, true);
  sfx.turn();
  G.message = 'Enemy phase…';
  await wait(950);
  for (const foe of foes()) {
    if (!foe.alive || G.mode !== 'play') continue;
    const plan = aiPlan(foe, G.map.grid, G.units);
    G.cursor = { x: foe.x, y: foe.y };
    if (plan.moveTo.x !== foe.x || plan.moveTo.y !== foe.y) {
      await animateMove(foe, pathTo(plan.range, plan.moveTo.x, plan.moveTo.y));
    }
    const target = plan.targetId ? G.units.find(u => u.id === plan.targetId && u.alive) : null;
    if (target && canHit(foe, target)) {
      G.message = `${foe.name} attacks ${target.name}!`;
      await resolveCombat(foe, target);
      if (checkOutcome()) { G.busy = false; return; }
    }
    await wait(200);
  }
  G.busy = false;
  if (checkOutcome()) return;
  // New player turn: reset actions, keep healing, boss regeneration.
  G.turn++;
  G.phase = 'player';
  for (const u of G.units) {
    if (!u.alive) continue;
    u.acted = false;
    const ground = terrainAt(G.map.grid, u.x, u.y);
    if (ground.heal && u.hp < u.maxHp) {
      const amount = Math.min(ground.heal, u.maxHp - u.hp);
      u.hp += amount;
      floater(u, `+${amount} keep`, '#7ee08a', 16);
      log(`${u.name} recovers ${amount} HP on the keep.`);
    }
    if (u.boss && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 3);
      floater(u, '+3 regen', '#ff9a7a', 16);
    }
  }
  showBanner('YOUR PHASE', `Turn ${G.turn} · ${foes().filter(f => f.alive).length} foes remain`, false);
  sfx.turn();
  G.message = `Turn ${G.turn} — your move. ${heroes().filter(h => h.alive).length} heroes standing.`;
}

// ----------------------------------------------------------------- input
async function clickTile(x, y) {
  if (G.mode !== 'play' || G.phase !== 'player' || G.busy) return;
  G.cursor = { x, y };
  const clicked = unitAt(x, y);
  const sel = G.selected;

  if (G.forecast) {
    if (clicked === G.forecast.defender) return confirmStrike();
    G.forecast = null;
    if (sel) openActionMenu(sel);
    return;
  }
  if (sel && G.menu) {
    // Post-move: click a highlighted target or healable ally.
    if (clicked && clicked.team === 'enemy' && canHit(sel, clicked) && sel.weapon !== 'staff') {
      return openForecast(sel, clicked);
    }
    if (clicked && clicked.team === 'player' && sel.weapon === 'staff' && clicked.id !== sel.id &&
        clicked.hp < clicked.maxHp && canHit(sel, clicked)) {
      const cleric = sel;
      clearSelection();
      await healAlly(cleric, clicked);
      return finishUnit(cleric);
    }
    return;
  }
  if (sel && !G.menu) {
    // Pre-move: strike from here, move to a blue tile, or stay and act.
    if (clicked && clicked.team === 'enemy' && canHit(sel, clicked) && sel.weapon !== 'staff') {
      return openForecast(sel, clicked);
    }
    if (clicked && clicked.team === 'player' && sel.weapon === 'staff' && clicked.id !== sel.id &&
        clicked.hp < clicked.maxHp && canHit(sel, clicked)) {
      const cleric = sel;
      clearSelection();
      await healAlly(cleric, clicked);
      return finishUnit(cleric);
    }
    if (clicked === sel) { G.movedFrom = null; return openActionMenu(sel); }
    if (G.moveTiles && G.moveTiles.has(key(x, y))) {
      const from = { x: sel.x, y: sel.y };
      const path = pathTo(G.moveTiles, x, y);
      G.busy = true;
      G.moveTiles = null; G.threat = null; G.targetTiles = null; G.healTiles = null;
      await animateMove(sel, path);
      G.busy = false;
      G.movedFrom = from;
      return openActionMenu(sel);
    }
  }
  if (clicked && clicked.team === 'player' && !clicked.acted) return selectUnit(clicked);
  if (clicked && clicked.team === 'player' && clicked.acted) {
    G.message = `${clicked.name} has already acted this turn.`;
    sfx.click();
    return;
  }
  clearSelection();
}

async function confirmStrike() {
  const { attacker, defender } = G.forecast;
  clearSelection();
  await resolveCombat(attacker, defender);
  finishUnit(attacker);
}

async function menuAction(id) {
  const sel = G.selected;
  if (id === 'confirm' && G.forecast) return confirmStrike();
  if (id === 'cancel') {
    G.forecast = null;
    if (sel) openActionMenu(sel);
    return;
  }
  if (!sel) return;
  if (id === 'attack') G.message = 'Click a red-highlighted foe to preview the battle.';
  if (id === 'heal') G.message = 'Click a green-highlighted ally to mend them.';
  if (id === 'wait') { log(`${sel.name} waits.`); finishUnit(sel); }
  if (id === 'undo' && G.movedFrom) {
    sel.x = G.movedFrom.x; sel.y = G.movedFrom.y; sel.px = sel.x; sel.py = sel.y;
    selectUnit(sel);
  }
  sfx.click();
}

function pressButton(id) {
  if (id.startsWith('menu:')) return menuAction(id.slice(5));
  if (id.startsWith('map:')) { loadMap(Number(id.slice(4))); sfx.turn(); return; }
  if (id === 'endturn' && G.mode === 'play' && G.phase === 'player' && !G.busy) enemyPhase();
  if (id === 'sound') { toggleMute(); sfx.click(); }
  if (id === 'restart' || id === 'retry') { loadMap(G.mapIndex); sfx.click(); }
  if (id === 'nextmap') { loadMap(Math.min(MAPS.length - 1, G.mapIndex + 1)); sfx.turn(); }
  if (id === 'title') { G.mode = 'title'; loadMapKeepTitle(); sfx.click(); }
}

function loadMapKeepTitle() {
  // Keep a live battlefield behind the title screen.
  const keep = G.mode;
  loadMap(G.mapIndex);
  G.mode = 'title';
  G.banner = null;
  return keep;
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = W / rect.width, scaleY = H / rect.height;
  const src = event.touches ? event.touches[0] : event;
  return [(src.clientX - rect.left) * scaleX, (src.clientY - rect.top) * scaleY];
}

canvas.addEventListener('pointerdown', event => {
  const [mx, my] = canvasPos(event);
  for (const b of G.buttons) {
    if (b.enabled && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tx = Math.floor((mx - MAP_X) / TILE), ty = Math.floor((my - MAP_Y) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) clickTile(tx, ty);
});

canvas.addEventListener('pointermove', event => {
  const [mx, my] = canvasPos(event);
  const tx = Math.floor((mx - MAP_X) / TILE), ty = Math.floor((my - MAP_Y) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) {
    G.cursor = { x: tx, y: ty };
    G.hoverUnit = unitAt(tx, ty) || null;
  }
});

window.addEventListener('keydown', event => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) event.preventDefault();
  if (k === 'm') { toggleMute(); return; }
  if (G.mode === 'title') {
    if (k === '1' || k === '2' || k === '3') {
      const i = Number(k) - 1;
      if (i <= G.unlocked) { loadMap(i); sfx.turn(); }
    }
    if (k === 'enter' || k === ' ') { loadMap(0); sfx.turn(); }
    return;
  }
  if (G.mode === 'victory' || G.mode === 'defeat') {
    if (k === 'enter' && G.mode === 'victory' && G.mapIndex < MAPS.length - 1) loadMap(G.mapIndex + 1);
    if (k === 'r') loadMap(G.mapIndex);
    if (k === 'escape') { G.mode = 'title'; loadMapKeepTitle(); }
    return;
  }
  if (k === 'r') { loadMap(G.mapIndex); return; }
  if (G.phase !== 'player' || G.busy) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    G.cursor.x = Math.max(0, Math.min(COLS - 1, G.cursor.x + moves[k][0]));
    G.cursor.y = Math.max(0, Math.min(ROWS - 1, G.cursor.y + moves[k][1]));
    G.hoverUnit = unitAt(G.cursor.x, G.cursor.y) || null;
    sfx.click();
  } else if (k === 'enter') {
    if (G.forecast) confirmStrike();
    else clickTile(G.cursor.x, G.cursor.y);
  } else if (k === 'escape') {
    if (G.forecast) menuAction('cancel');
    else if (G.menu && G.movedFrom) menuAction('undo');
    else clearSelection();
  } else if (k === 'tab') {
    const ready = heroes().filter(h => h.alive && !h.acted);
    if (ready.length) {
      const idx = G.selected ? ready.findIndex(h => h.id === G.selected.id) : -1;
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  } else if (k === 'e') {
    enemyPhase();
  } else if (k === ' ') {
    if (G.menu && G.selected) menuAction('wait');
  }
});

// ------------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  if (!G.frozen) {
    G.t += dt;
    if (G.banner) {
      G.banner.k += dt / 1400;
      if (G.banner.k >= 1) G.banner = null;
    }
    for (const u of G.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 500);
    for (const f of G.floaters) { f.y -= dt * 0.045; f.life -= dt / 1150; }
    G.floaters = G.floaters.filter(f => f.life > 0);
    for (const p of G.particles) {
      p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 260 * dt / 1000; p.life -= dt / 800;
    }
    G.particles = G.particles.filter(p => p.life > 0);
  }
  draw(ctx, G);
  requestAnimationFrame(frame);
}

// Boot: battlefield behind the title, or a deterministic screenshot scene.
loadMap(0);
G.mode = 'title';
G.banner = null;
const shot = params.get('shot');
if (shot) {
  G.frozen = true;
  G.t = 1200;
  applyShot(shot, { G, loadMap, selectUnit, openForecast, moveRange, threatTiles, tileCenter });
  draw(ctx, G);
  window.__shotReady = true;
}
window.__game = G;
window.__api = { loadMap, selectUnit, clickTile, enemyPhase };
requestAnimationFrame(frame);
