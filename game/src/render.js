// Canvas rendering: terrain, hand-drawn class figures, overlays, HUD panels.
// One 1280x720 logical stage; the map is 12x9 tiles of 62px on the left and
// a 492px information column on the right, so a screenshot always shows the
// grid, both armies, the selected unit card and the battle log at once.
import { CLASSES, COLS, MAPS, MAP_X, MAP_Y, ROWS, TERRAIN, TILE } from './config.js';
import { key, terrainAt } from './logic.js';
import { isMuted } from './audio.js';

export const W = 1280, H = 720;
const PANEL_X = 772;
const INK = '#f3ead8', DIM = '#b8ab90', GOLD = '#ffd76a', RED = '#ff6b5e', BLUE = '#6db3ff', GREEN = '#7ee08a';

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function tileCenter(x, y) {
  return [MAP_X + (x + 0.5) * TILE, MAP_Y + (y + 0.5) * TILE];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(24,20,32,0.92)') {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, size = 14, color = INK, align = 'left', bold = false) {
  ctx.font = `${bold ? '700 ' : ''}${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size = 13, color = DIM, lineH = 17) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, yy, size, color); line = word; yy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy + lineH;
}

// ---------------------------------------------------------------- terrain
function drawTerrain(ctx, G, t) {
  const grid = G.map.grid;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = MAP_X + x * TILE, py = MAP_Y + y * TILE;
      const kind = grid[y][x];
      const v = hash(x, y);
      if (kind === 'W') {
        ctx.fillStyle = v > 0.5 ? '#2e6ea8' : '#2a649c';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(190,225,255,0.55)'; ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const wy = py + 14 + i * 18 + Math.sin(t / 600 + x + i) * 2;
          ctx.beginPath();
          ctx.arc(px + 14 + (i % 2) * 22, wy, 8, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      } else if (kind === 'M') {
        ctx.fillStyle = '#5d5a52'; ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#7d786c';
        ctx.beginPath();
        ctx.moveTo(px + 4, py + TILE - 4); ctx.lineTo(px + TILE / 2, py + 6); ctx.lineTo(px + TILE - 4, py + TILE - 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4c4941';
        ctx.beginPath();
        ctx.moveTo(px + TILE / 2, py + 6); ctx.lineTo(px + TILE - 4, py + TILE - 4); ctx.lineTo(px + TILE / 2, py + TILE - 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f4f6f8';
        ctx.beginPath();
        ctx.moveTo(px + TILE / 2 - 9, py + 20); ctx.lineTo(px + TILE / 2, py + 6); ctx.lineTo(px + TILE / 2 + 9, py + 20);
        ctx.lineTo(px + TILE / 2 + 3, py + 16); ctx.lineTo(px + TILE / 2, py + 21); ctx.lineTo(px + TILE / 2 - 4, py + 15);
        ctx.closePath(); ctx.fill();
      } else {
        // Grass base shared by plain, forest and keep surroundings.
        ctx.fillStyle = (x + y) % 2 === 0 ? '#5d8a4a' : '#557f43';
        if (kind === 'F') ctx.fillStyle = (x + y) % 2 === 0 ? '#4a7440' : '#426a39';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(30,60,25,0.5)'; ctx.lineWidth = 1.4;
        for (let i = 0; i < 4; i++) {
          const gx = px + 8 + hash(x, y, i + 1) * (TILE - 16);
          const gy = py + 10 + hash(x, y, i + 7) * (TILE - 18);
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
          ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4, gy - 7);
          ctx.stroke();
        }
        if (kind === 'F') {
          const trees = [[16, 20, 1], [42, 14, 0.85], [30, 40, 1.1]];
          for (const [tx, ty, s] of trees) {
            ctx.fillStyle = '#5a3d22';
            ctx.fillRect(px + tx - 2.5 * s, py + ty + 8 * s, 5 * s, 10 * s);
            for (let layer = 0; layer < 3; layer++) {
              const wdt = (26 - layer * 6) * s, top = py + ty - 16 * s + layer * 9 * s;
              ctx.fillStyle = ['#2e5c33', '#35703c', '#3f8447'][layer];
              ctx.beginPath();
              ctx.moveTo(px + tx - wdt / 2, top + 16 * s);
              ctx.lineTo(px + tx, top);
              ctx.lineTo(px + tx + wdt / 2, top + 16 * s);
              ctx.closePath(); ctx.fill();
            }
          }
        }
        if (kind === 'T') {
          ctx.fillStyle = '#8d8578'; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
          ctx.strokeStyle = '#6b6455'; ctx.lineWidth = 1.5;
          for (let i = 1; i < 4; i++) {
            ctx.beginPath(); ctx.moveTo(px + 3, py + 3 + i * 14); ctx.lineTo(px + TILE - 3, py + 3 + i * 14); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px + 3 + i * 14 + (i % 2) * 6, py + 3); ctx.lineTo(px + 3 + i * 14 + (i % 2) * 6, py + TILE - 3); ctx.stroke();
          }
          ctx.fillStyle = '#7a7264';
          for (const [bx, by] of [[3, 3], [TILE - 13, 3], [3, TILE - 13], [TILE - 13, TILE - 13]]) {
            ctx.fillRect(px + bx, py + by, 10, 10);
          }
          // Little keep pennant.
          ctx.strokeStyle = '#3a3428'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(px + TILE - 12, py + 4); ctx.lineTo(px + TILE - 12, py + 22); ctx.stroke();
          ctx.fillStyle = '#c23b2e';
          ctx.beginPath();
          ctx.moveTo(px + TILE - 12, py + 4); ctx.lineTo(px + TILE - 1, py + 8); ctx.lineTo(px + TILE - 12, py + 13);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(20,26,18,0.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
}

function drawOverlays(ctx, G, t) {
  const fill = (x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(MAP_X + x * TILE + 1, MAP_Y + y * TILE + 1, TILE - 2, TILE - 2);
  };
  if (G.moveTiles) for (const node of G.moveTiles.values()) {
    fill(node.x, node.y, 'rgba(70,150,255,0.34)');
    ctx.strokeStyle = 'rgba(170,215,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(MAP_X + node.x * TILE + 2, MAP_Y + node.y * TILE + 2, TILE - 4, TILE - 4);
  }
  // Strike reach beyond the blue move tiles, in red.
  if (G.threat) for (const k of G.threat) {
    if (G.moveTiles && G.moveTiles.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    fill(x, y, 'rgba(230,60,45,0.34)');
    ctx.strokeStyle = 'rgba(255,140,115,0.65)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(MAP_X + x * TILE + 2, MAP_Y + y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (G.targetTiles) for (const tile of G.targetTiles) {
    const pulse = 0.35 + Math.sin(t / 160) * 0.15;
    fill(tile.x, tile.y, `rgba(255,70,50,${pulse})`);
    ctx.strokeStyle = '#ff8a70'; ctx.lineWidth = 2.5;
    ctx.strokeRect(MAP_X + tile.x * TILE + 2, MAP_Y + tile.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (G.healTiles) for (const tile of G.healTiles) {
    fill(tile.x, tile.y, 'rgba(90,230,140,0.35)');
    ctx.strokeStyle = '#8affb0'; ctx.lineWidth = 2.5;
    ctx.strokeRect(MAP_X + tile.x * TILE + 2, MAP_Y + tile.y * TILE + 2, TILE - 4, TILE - 4);
  }
  // Keyboard cursor: gold corner brackets.
  const cx = MAP_X + G.cursor.x * TILE, cy = MAP_Y + G.cursor.y * TILE;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  const L = 14;
  for (const [ox, oy, sx, sy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox + sx * L, cy + oy);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + sy * L);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ units
function drawFigure(ctx, u, cx, cy, s, t) {
  const cls = CLASSES[u.cls];
  const bob = Math.sin(t / 420 + u.id * 1.7) * 1.6;
  const y = cy + bob;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24 * s, 17 * s, 5.5 * s, 0, 0, Math.PI * 2); ctx.fill();

  if (u.cls === 'knight') {
    // Horse: body, neck, head, legs, tail, saddle cloth in class colour.
    ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 4.5 * s; ctx.lineCap = 'round';
    for (const [lx, ph] of [[-12, 0], [-6, 2], [9, 1], [14, 3]]) {
      const lift = Math.max(0, Math.sin(t / 300 + ph)) * 2.5;
      ctx.beginPath(); ctx.moveTo(cx + lx * s, y + 12 * s); ctx.lineTo(cx + lx * s, y + (24 - lift) * s); ctx.stroke();
    }
    ctx.fillStyle = '#6b4a2e';
    ctx.beginPath(); ctx.ellipse(cx, y + 8 * s, 19 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 13 * s, y + 4 * s); ctx.lineTo(cx + 24 * s, y - 8 * s);
    ctx.lineTo(cx + 29 * s, y - 3 * s); ctx.lineTo(cx + 18 * s, y + 9 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3d2a18';
    ctx.beginPath();
    ctx.moveTo(cx - 18 * s, y + 2 * s); ctx.quadraticCurveTo(cx - 26 * s, y + 12 * s, cx - 22 * s, y + 22 * s);
    ctx.lineTo(cx - 16 * s, y + 12 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cls.color;
    ctx.fillRect(cx - 9 * s, y + 4 * s, 17 * s, 11 * s);
    ctx.strokeStyle = cls.trim; ctx.lineWidth = 1.6 * s;
    ctx.strokeRect(cx - 9 * s, y + 4 * s, 17 * s, 11 * s);
  }

  const hipY = u.cls === 'knight' ? y + 2 * s : y + 20 * s;
  // Cloak / robe trapezoid.
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  ctx.moveTo(cx - 11 * s, hipY);
  ctx.lineTo(cx - 7 * s, y - 8 * s);
  ctx.lineTo(cx + 7 * s, y - 8 * s);
  ctx.lineTo(cx + 11 * s, hipY);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2 * s; ctx.stroke();
  // Belt and trim sash.
  ctx.fillStyle = cls.trim;
  ctx.fillRect(cx - 8 * s, y + 3 * s, 16 * s, 3.4 * s);
  // Team banner on a pole behind the shoulder.
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(cx - 13 * s, hipY); ctx.lineTo(cx - 13 * s, y - 26 * s); ctx.stroke();
  ctx.fillStyle = u.team === 'player' ? '#2e6fd8' : '#c23b2e';
  const wave = Math.sin(t / 240 + u.id) * 2 * s;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * s, y - 26 * s);
  ctx.quadraticCurveTo(cx - 5 * s, y - 25 * s + wave, cx - 1 * s, y - 22 * s + wave);
  ctx.lineTo(cx - 13 * s, y - 18 * s);
  ctx.closePath(); ctx.fill();
  if (u.lord || u.boss) {
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(cx - 9 * s, y - 22 * s + wave * 0.6, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  }
  // Head.
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(cx, y - 15 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(cx - 2.6 * s, y - 15 * s, 1.1 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 2.6 * s, y - 15 * s, 1.1 * s, 0, Math.PI * 2); ctx.fill();
  // Headgear per class.
  if (u.cls === 'knight' || u.cls === 'lance' || u.boss) {
    ctx.fillStyle = u.boss ? '#1d1d24' : '#9aa4ae';
    ctx.beginPath(); ctx.arc(cx, y - 16.5 * s, 8 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 8 * s, y - 17 * s, 16 * s, 2.4 * s);
    if (u.boss) {
      ctx.strokeStyle = '#e8ddc8'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 7 * s, y - 20 * s);
        ctx.quadraticCurveTo(cx + dir * 14 * s, y - 26 * s, cx + dir * 13 * s, y - 32 * s);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath(); ctx.arc(cx, y - 23 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = cls.trim;
      ctx.beginPath();
      ctx.moveTo(cx, y - 30 * s); ctx.quadraticCurveTo(cx + 7 * s, y - 26 * s, cx + 4 * s, y - 21 * s);
      ctx.lineTo(cx, y - 23 * s); ctx.closePath(); ctx.fill();
    }
  } else if (u.cls === 'mage' || u.cls === 'hexer') {
    ctx.fillStyle = cls.color;
    ctx.beginPath();
    ctx.moveTo(cx - 10 * s, y - 18 * s); ctx.lineTo(cx + 3 * s, y - 36 * s); ctx.lineTo(cx + 10 * s, y - 18 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 11 * s, y - 19.5 * s, 22 * s, 3 * s);
    ctx.fillStyle = cls.trim;
    ctx.beginPath(); ctx.arc(cx + 3 * s, y - 36 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.fillStyle = '#f6f1e2';
    ctx.beginPath(); ctx.arc(cx, y - 16 * s, 8.6 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(cx - 8.6 * s, y - 17 * s, 4 * s, 13 * s);
    ctx.fillRect(cx + 4.6 * s, y - 17 * s, 4 * s, 13 * s);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8 * s;
    ctx.beginPath(); ctx.arc(cx, y - 26 * s, 5.5 * s, 0, Math.PI * 2); ctx.stroke();
  } else if (u.cls === 'archer') {
    ctx.fillStyle = '#4a5e2a';
    ctx.beginPath(); ctx.arc(cx, y - 16.5 * s, 8.2 * s, Math.PI, 0); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 4 * s, y - 23 * s); ctx.lineTo(cx + 12 * s, y - 27 * s); ctx.lineTo(cx + 7 * s, y - 19 * s);
    ctx.closePath(); ctx.fill();
  } else {
    // Hair cap for sword / raider / brute.
    ctx.fillStyle = u.team === 'player' ? '#5a3a22' : '#33241a';
    ctx.beginPath(); ctx.arc(cx, y - 16.5 * s, 7.8 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    if (u.cls === 'sword') {
      ctx.fillStyle = '#c23b2e';
      ctx.fillRect(cx - 8 * s, y - 20 * s, 16 * s, 3 * s);
    }
  }
  // Weapon in the right hand.
  const hx = cx + 10 * s, hy = y - 2 * s;
  ctx.lineCap = 'round';
  if (u.weapon === 'sword') {
    ctx.strokeStyle = '#dfe6ec'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 13 * s, hy - 15 * s); ctx.stroke();
    ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(hx - 4 * s, hy - 4 * s); ctx.lineTo(hx + 3 * s, hy + 3 * s); ctx.stroke();
  } else if (u.weapon === 'lance') {
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(hx + 2 * s, hy + 16 * s); ctx.lineTo(hx + 6 * s, hy - 26 * s); ctx.stroke();
    ctx.fillStyle = '#dfe6ec';
    ctx.beginPath();
    ctx.moveTo(hx + 6 * s, hy - 34 * s); ctx.lineTo(hx + 2.5 * s, hy - 24 * s); ctx.lineTo(hx + 9.5 * s, hy - 24 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = cls.trim;
    ctx.beginPath();
    ctx.moveTo(hx + 6 * s, hy - 24 * s); ctx.lineTo(hx + 14 * s, hy - 20 * s); ctx.lineTo(hx + 6 * s, hy - 16 * s);
    ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'axe') {
    ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx - 2 * s, hy + 10 * s); ctx.lineTo(hx + 8 * s, hy - 16 * s); ctx.stroke();
    ctx.fillStyle = '#aeb8c0';
    ctx.beginPath();
    ctx.moveTo(hx + 8 * s, hy - 18 * s);
    ctx.quadraticCurveTo(hx + 20 * s, hy - 14 * s, hx + 18 * s, hy - 2 * s);
    ctx.quadraticCurveTo(hx + 12 * s, hy - 6 * s, hx + 6 * s, hy - 6 * s);
    ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(hx + 2 * s, hy - 6 * s, 15 * s, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2 * s;
    const bx = hx + 2 * s + Math.cos(Math.PI * 0.42) * 15 * s;
    ctx.beginPath();
    ctx.moveTo(bx, hy - 6 * s - Math.sin(Math.PI * 0.42) * 15 * s);
    ctx.lineTo(bx, hy - 6 * s + Math.sin(Math.PI * 0.42) * 15 * s);
    ctx.stroke();
  } else if (u.weapon === 'tome') {
    ctx.fillStyle = cls.trim;
    ctx.fillRect(hx - 2 * s, hy - 8 * s, 13 * s, 16 * s);
    ctx.fillStyle = '#f6ecd4';
    ctx.fillRect(hx, hy - 6 * s, 9 * s, 12 * s);
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.arc(hx + 4.5 * s, hy, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  } else if (u.weapon === 'staff') {
    ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(hx + 2 * s, hy + 14 * s); ctx.lineTo(hx + 5 * s, hy - 22 * s); ctx.stroke();
    ctx.fillStyle = '#9fe8ff';
    ctx.beginPath(); ctx.arc(hx + 5 * s, hy - 26 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8 * s;
    ctx.beginPath(); ctx.arc(hx + 5 * s, hy - 26 * s, 7 * s, 0, Math.PI * 2); ctx.stroke();
  }
  // Shield for lance / knight on the left arm.
  if (u.cls === 'lance' || u.cls === 'knight') {
    ctx.fillStyle = '#8d99a4';
    ctx.beginPath();
    ctx.moveTo(cx - 15 * s, y - 8 * s); ctx.lineTo(cx - 5 * s, y - 8 * s);
    ctx.lineTo(cx - 5 * s, y + 4 * s); ctx.quadraticCurveTo(cx - 10 * s, y + 10 * s, cx - 15 * s, y + 4 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = cls.color;
    ctx.beginPath(); ctx.arc(cx - 10 * s, y - 1 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawUnits(ctx, G, t) {
  const sorted = G.units.filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const [cx0, cy0] = tileCenter(u.px, u.py);
    const cx = cx0 + u.lunge * u.lungeDir[0] * 20;
    const cy = cy0 + u.lunge * u.lungeDir[1] * 20 + 4;
    if (G.selected === u) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx0, cy0 + 24, 24 + Math.sin(t / 180) * 2.5, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawFigure(ctx, u, cx, cy, u.boss ? 1.28 : u.cls === 'brute' ? 1.12 : 1, t);
    if (u.flash > 0) {
      ctx.fillStyle = `rgba(255,80,60,${Math.min(0.55, u.flash)})`;
      ctx.beginPath(); ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2); ctx.fill();
    }
    if (u.team === 'player' && u.acted && G.phase === 'player') {
      ctx.fillStyle = 'rgba(40,40,48,0.45)';
      ctx.beginPath(); ctx.arc(cx, cy - 4, 23, 0, Math.PI * 2); ctx.fill();
      text(ctx, '✓', cx + 16, cy - 24, 15, GREEN, 'center', true);
    }
    // HP bar + number under the figure.
    const bw = 44, bx = cx0 - bw / 2, by = cy0 + 27;
    ctx.fillStyle = 'rgba(10,10,14,0.75)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#58c96b' : frac > 0.25 ? '#e8b93c' : '#e04a3a';
    ctx.fillRect(bx, by, bw * frac, 6);
    text(ctx, String(u.hp), cx0 + bw / 2 + 11, by + 3, 12, INK, 'center', true);
    if (u.lord) text(ctx, '★', cx0 - bw / 2 - 9, by + 3, 13, GOLD, 'center', true);
    if (u.boss) text(ctx, 'BOSS', cx0, cy0 - 44, 12, RED, 'center', true);
  }
  // Projectiles, particles, floating combat text.
  for (const p of G.projectiles) {
    const x = p.x0 + (p.x1 - p.x0) * p.k;
    const y = p.y0 + (p.y1 - p.y0) * p.k - Math.sin(p.k * Math.PI) * p.arc;
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#dfe6ec';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(8, -3.5); ctx.lineTo(8, 3.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const grad = ctx.createRadialGradient(x, y, 1, x, y, 15);
      grad.addColorStop(0, 'rgba(255,230,160,0.95)');
      grad.addColorStop(0.5, 'rgba(255,140,50,0.8)');
      grad.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const p of G.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `800 ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(15,10,5,0.85)';
    ctx.strokeText(f.str, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.str, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// --------------------------------------------------------------------- UI
function button(ctx, G, id, x, y, w, h, label, enabled = true, accent = false) {
  G.buttons.push({ id, x, y, w, h, enabled });
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = !enabled ? 'rgba(60,55,70,0.7)' : accent ? '#8a5a1e' : 'rgba(52,44,66,0.95)';
  ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(255,215,106,0.65)' : 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, 15, enabled ? INK : DIM, 'center', true);
}

function drawTopBar(ctx, G) {
  panel(ctx, 8, 6, W - 16, 44, 'rgba(20,16,28,0.95)');
  text(ctx, '⚑ EMBER BANNER', 22, 28, 20, GOLD, 'left', true);
  text(ctx, G.map.name, 250, 28, 16, INK, 'left', true);
  const heroes = G.units.filter(u => u.team === 'player' && u.alive).length;
  const foes = G.units.filter(u => u.team === 'enemy' && u.alive).length;
  text(ctx, `Turn ${G.turn}`, 520, 28, 16, INK, 'center', true);
  const phaseLabel = G.mode !== 'play' ? '' : G.phase === 'player' ? '▶ YOUR PHASE' : '▶ ENEMY PHASE';
  text(ctx, phaseLabel, 650, 28, 16, G.phase === 'player' ? BLUE : RED, 'center', true);
  text(ctx, `Heroes ${heroes}  vs  Foes ${foes}`, 820, 28, 15, INK, 'center');
  button(ctx, G, 'endturn', 930, 13, 118, 30, 'End Turn (E)', G.mode === 'play' && G.phase === 'player' && !G.busy, true);
  button(ctx, G, 'sound', 1056, 13, 96, 30, isMuted() ? '♪ Off (M)' : '♪ On (M)');
  button(ctx, G, 'restart', 1160, 13, 104, 30, 'Restart (R)');
}

function unitCard(ctx, G, u, x, y, w) {
  const cls = CLASSES[u.cls];
  panel(ctx, x, y, w, 196);
  // Portrait: the same figure, drawn big on a class-colour disc.
  ctx.fillStyle = cls.color;
  ctx.beginPath(); ctx.arc(x + 52, y + 58, 40, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.team === 'player' ? BLUE : RED; ctx.lineWidth = 3; ctx.stroke();
  drawFigure(ctx, u, x + 52, y + 66, 1.15, G.t);
  text(ctx, u.name + (u.lord ? ' ★' : ''), x + 106, y + 26, 21, INK, 'left', true);
  text(ctx, `${cls.label} · ${u.team === 'player' ? 'Hero' : 'Enemy'}`, x + 106, y + 50, 14, u.team === 'player' ? BLUE : RED);
  text(ctx, `Weapon ${u.weapon} · Range ${u.range[0]}${u.range[1] > u.range[0] ? '–' + u.range[1] : ''} · Move ${u.move}`, x + 106, y + 72, 14, DIM);
  // HP bar.
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 106, y + 86, w - 126, 13);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58c96b' : frac > 0.25 ? '#e8b93c' : '#e04a3a';
  ctx.fillRect(x + 107, y + 87, (w - 128) * frac, 11);
  text(ctx, `HP ${u.hp}/${u.maxHp}`, x + 106 + (w - 126) / 2, y + 93, 12, INK, 'center', true);
  const stats = [['ATK', u.atk], ['DEF', u.def], ['SPD', u.spd], ['RES', u.res], ['CRIT', u.crit + '%']];
  stats.forEach(([label, val], i) => {
    const sx = x + 18 + i * ((w - 36) / 5);
    text(ctx, label, sx + 34, y + 120, 12, DIM, 'center', true);
    text(ctx, String(val), sx + 34, y + 140, 19, INK, 'center', true);
  });
  wrap(ctx, cls.skill, x + 16, y + 166, w - 32, 13, '#d8c9a0', 16);
  return y + 196;
}

function forecastPanel(ctx, G, x, y, w) {
  const fc = G.forecast;
  panel(ctx, x, y, w, 150, 'rgba(40,22,22,0.96)');
  const a = fc.attacker, d = fc.defender;
  text(ctx, '⚔ BATTLE FORECAST', x + w / 2, y + 20, 16, GOLD, 'center', true);
  const col = (u, cx, numbers, tag) => {
    text(ctx, u.name, cx, y + 46, 17, INK, 'center', true);
    text(ctx, `${CLASSES[u.cls].label} · HP ${u.hp}`, cx, y + 66, 12, DIM, 'center');
    if (numbers) {
      text(ctx, `${numbers.dmg} dmg`, cx, y + 90, 20, numbers.dmg >= u.hp ? RED : INK, 'center', true);
      text(ctx, `hit ${numbers.hit}% · crit ${numbers.crit}%`, cx, y + 112, 13, DIM, 'center');
      if (numbers.edge > 0) text(ctx, '▲ triangle advantage', cx, y + 132, 12, GREEN, 'center', true);
      if (numbers.edge < 0) text(ctx, '▼ triangle disadvantage', cx, y + 132, 12, RED, 'center', true);
    } else {
      text(ctx, tag, cx, y + 92, 15, DIM, 'center', true);
    }
  };
  col(a, x + w * 0.26, fc.atk);
  text(ctx, '→', x + w / 2, y + 66, 24, GOLD, 'center', true);
  if (fc.doubles) text(ctx, fc.doubles === 'attacker' ? 'strikes ×2' : 'counter ×2', x + w / 2, y + 96, 13, GOLD, 'center', true);
  col(d, x + w * 0.74, fc.counter, 'no counter');
  return y + 150;
}

function drawSidePanel(ctx, G) {
  const x = PANEL_X, w = W - PANEL_X - 12;
  let y = MAP_Y;
  const focus = G.forecast ? G.forecast.defender : (G.hoverUnit || G.selected);
  if (focus) y = unitCard(ctx, G, focus, x, y, w) + 8;
  else {
    panel(ctx, x, y, w, 92);
    text(ctx, 'Select a hero', x + 16, y + 26, 17, INK, 'left', true);
    wrap(ctx, 'Blue tiles are where they can move, red tiles what they can strike. Sword > axe > lance > sword.', x + 16, y + 50, w - 32, 13, DIM, 17);
    y += 100;
  }
  if (G.forecast) y = forecastPanel(ctx, G, x, y, w) + 8;
  // Terrain readout for the cursor tile.
  const ground = terrainAt(G.map.grid, G.cursor.x, G.cursor.y);
  panel(ctx, x, y, w, 58);
  text(ctx, `Terrain: ${ground.name}`, x + 16, y + 18, 15, GOLD, 'left', true);
  text(ctx, ground.blurb, x + 16, y + 40, 13, DIM);
  y += 66;
  // Battle log, newest last, clipped to the space left.
  const logH = Math.max(70, 624 - y);
  panel(ctx, x, y, w, logH);
  text(ctx, 'Battle log', x + 16, y + 18, 14, GOLD, 'left', true);
  const lines = G.log.slice(-Math.floor((logH - 34) / 18));
  lines.forEach((line, i) => text(ctx, line, x + 16, y + 42 + i * 18, 13, i === lines.length - 1 ? INK : DIM));
  if (logH > 150) {
    const fy = y + logH - 52;
    ctx.strokeStyle = 'rgba(255,215,106,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 16, fy - 14); ctx.lineTo(x + w - 16, fy - 14); ctx.stroke();
    text(ctx, 'Objective: rout every foe — or fell the Warlord. Rowan ★ must live.', x + 16, fy + 2, 13, '#d8c9a0');
    text(ctx, 'Sword > axe > lance > sword · forecast before you strike · Tab = next hero', x + 16, fy + 24, 13, DIM);
  }
}

function drawBottomBar(ctx, G) {
  const y = MAP_Y + ROWS * TILE + 8;
  panel(ctx, MAP_X - 6, y, COLS * TILE + 12, H - y - 8);
  if (G.menu && G.menu.length) {
    let bx = MAP_X + 6;
    for (const item of G.menu) {
      button(ctx, G, 'menu:' + item.id, bx, y + 10, 132, 38, item.label, true, item.id === 'attack' || item.id === 'heal');
      bx += 142;
    }
    text(ctx, G.message || '', bx + 8, y + 29, 14, DIM);
  } else {
    text(ctx, G.message || '', MAP_X + 8, y + 22, 15, INK, 'left', true);
    text(ctx, 'Click hero → blue move → red target · Arrows/WASD cursor · Enter confirm · Esc cancel · Tab next hero · E end turn · M sound · R restart',
      MAP_X + 8, y + 50, 13, DIM);
  }
  // Turn-order strip: who still has to act, heroes then foes.
  const stripY = 632;
  text(ctx, 'Order:', PANEL_X, stripY + 30, 13, DIM, 'left', true);
  let sx = PANEL_X + 52;
  for (const u of G.units.filter(u => u.alive)) {
    ctx.fillStyle = CLASSES[u.cls].color;
    ctx.globalAlpha = u.acted && u.team === 'player' ? 0.35 : 1;
    ctx.beginPath(); ctx.arc(sx + 11, stripY + 30, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.team === 'player' ? BLUE : RED; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, u.name[0], sx + 11, stripY + 30, 11, INK, 'center', true);
    ctx.globalAlpha = 1;
    sx += 26;
    if (sx > W - 40) break;
  }
}

function drawBanner(ctx, G) {
  if (!G.banner) return;
  const k = G.banner.k;
  const alpha = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const bw = 560, bx = MAP_X + (COLS * TILE - bw) / 2, by = 112;
  panel(ctx, bx, by, bw, 84, G.banner.enemy ? 'rgba(70,20,18,0.94)' : 'rgba(18,34,70,0.94)');
  text(ctx, G.banner.title, bx + bw / 2, by + 32, 32, INK, 'center', true);
  text(ctx, G.banner.sub, bx + bw / 2, by + 62, 15, DIM, 'center');
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, G) {
  // Dim the live map behind the title so screenshots still show the grid.
  ctx.fillStyle = 'rgba(12,10,20,0.78)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, '⚑ EMBER BANNER', W / 2, 92, 58, GOLD, 'center', true);
  text(ctx, 'A turn-based tactics campaign — 6 classes · 3 maps · weapon triangle · boss finale', W / 2, 138, 18, INK, 'center');
  text(ctx, 'Sword beats axe, axe beats lance, lance beats sword. Forests and keeps protect; rivers and peaks block.', W / 2, 166, 15, DIM, 'center');
  MAPS.forEach((map, i) => {
    const x = 150 + i * 340, y = 210, w = 300, h = 210;
    const unlocked = i <= G.unlocked;
    panel(ctx, x, y, w, h, unlocked ? 'rgba(30,26,44,0.97)' : 'rgba(22,20,28,0.9)');
    // Mini map preview from the real grid.
    const cell = 15, ox = x + (w - COLS * cell) / 2, oy = y + 52;
    const colors = { '.': '#5d8a4a', 'F': '#2e5c33', 'M': '#7d786c', 'W': '#2e6ea8', 'T': '#a89a7c' };
    for (let gy = 0; gy < ROWS; gy++) for (let gx = 0; gx < COLS; gx++) {
      ctx.fillStyle = colors[map.grid[gy][gx]];
      ctx.fillRect(ox + gx * cell, oy + gy * cell, cell - 1, cell - 1);
    }
    for (const [hx, hy] of map.heroes) { ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(ox + hx * cell + 7, oy + hy * cell + 7, 4.5, 0, Math.PI * 2); ctx.fill(); }
    for (const e of map.enemies) { ctx.fillStyle = e.cls === 'boss' ? '#ff7a3c' : RED; ctx.beginPath(); ctx.arc(ox + e.x * cell + 7, oy + e.y * cell + 7, e.cls === 'boss' ? 6 : 4.5, 0, Math.PI * 2); ctx.fill(); }
    text(ctx, map.name, x + w / 2, y + 28, 18, unlocked ? INK : DIM, 'center', true);
    text(ctx, unlocked ? `${map.enemies.length} foes · par ${map.par} turns` : '🔒 Win the previous map', x + w / 2, y + h - 18, 14, unlocked ? GOLD : DIM, 'center', true);
    if (unlocked) G.buttons.push({ id: 'map:' + i, x, y, w, h, enabled: true });
  });
  wrap(ctx, 'How to play: click a hero, click a blue tile to move, then Attack / Heal / Wait. Check the forecast before you commit — foes counterattack, and anyone 4+ SPD faster strikes twice. If Rowan ★ falls, the map is lost.',
    190, 462, 900, 15, INK, 21);
  text(ctx, 'Mouse, touch, or keyboard: arrows/WASD + Enter, Tab next hero, E end turn, M sound, R restart.  Press 1–3 or click a map.', W / 2, 540, 14, DIM, 'center');
  button(ctx, G, 'map:0', W / 2 - 150, 576, 300, 52, '▶  Begin Map 1', true, true);
}

function drawEnd(ctx, G) {
  ctx.fillStyle = 'rgba(12,10,20,0.72)';
  ctx.fillRect(0, 0, W, H);
  const win = G.mode === 'victory';
  panel(ctx, W / 2 - 330, 150, 660, 380, win ? 'rgba(24,36,24,0.97)' : 'rgba(44,20,20,0.97)');
  text(ctx, win ? '⚑ VICTORY' : '✕ DEFEAT', W / 2, 212, 52, win ? GOLD : RED, 'center', true);
  text(ctx, G.endLine || '', W / 2, 258, 17, INK, 'center');
  if (win) {
    text(ctx, G.rank, W / 2, 340, 96, GOLD, 'center', true);
    text(ctx, 'rank', W / 2, 402, 15, DIM, 'center');
  }
  const heroes = G.units.filter(u => u.team === 'player');
  const alive = heroes.filter(u => u.alive).length;
  text(ctx, `Turns ${G.turn} (par ${G.map.par}) · Heroes standing ${alive}/${heroes.length} · Foes routed ${G.kills}`, W / 2, 442, 16, INK, 'center');
  if (win && G.mapIndex < MAPS.length - 1) {
    button(ctx, G, 'nextmap', W / 2 - 320, 472, 300, 46, `▶ Next: ${MAPS[G.mapIndex + 1].name.split('·')[1].trim()}`, true, true);
    button(ctx, G, 'title', W / 2 + 20, 472, 300, 46, 'Map select');
  } else if (win) {
    text(ctx, 'The banner flies over the Ashen Keep. Campaign complete!', W / 2, 486, 16, GOLD, 'center', true);
    button(ctx, G, 'title', W / 2 - 150, 506, 300, 46, 'Map select', true, true);
  } else {
    button(ctx, G, 'retry', W / 2 - 320, 472, 300, 46, '↻ Retry map (R)', true, true);
    button(ctx, G, 'title', W / 2 + 20, 472, 300, 46, 'Map select');
  }
}

export function draw(ctx, G) {
  G.buttons = [];
  ctx.fillStyle = '#17141f';
  ctx.fillRect(0, 0, W, H);
  drawTerrain(ctx, G, G.t);
  drawOverlays(ctx, G, G.t);
  drawUnits(ctx, G, G.t);
  drawTopBar(ctx, G);
  drawSidePanel(ctx, G);
  drawBottomBar(ctx, G);
  drawBanner(ctx, G);
  if (G.mode === 'title') drawTitle(ctx, G);
  if (G.mode === 'victory' || G.mode === 'defeat') drawEnd(ctx, G);
}
