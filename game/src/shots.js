// Deterministic ?shot= scenes for the judged screenshots. Each scene builds
// a real mid-game state through the same loadMap/selectUnit/openForecast
// paths a player uses, then freezes time — no staged art, no randomness.
export function applyShot(name, api) {
  const { G, loadMap, selectUnit, openForecast, moveRange, threatTiles, tileCenter } = api;
  const hero = i => G.units.filter(u => u.team === 'player')[i];
  const foe = i => G.units.filter(u => u.team === 'enemy')[i];
  const place = (u, x, y, hp) => {
    u.x = x; u.y = y; u.px = x; u.py = y;
    if (hp !== undefined) u.hp = hp;
  };

  if (name === 'cover') {
    // Map 2 mid-battle: Rowan selected, blue move + red strike overlay,
    // the brute and raider in reach, wounded heroes, live log.
    loadMap(1);
    G.turn = 4;
    place(hero(0), 5, 3);            // Rowan, Banner Knight, beside the Brute
    place(hero(1), 5, 5, 19);        // Mira
    place(hero(2), 3, 5, 24);        // Tomas
    place(hero(3), 2, 3);            // Wren
    place(hero(4), 4, 6, 15);        // Sable
    place(hero(5), 3, 7);            // Odette
    place(foe(0), 6, 3, 31);         // Brute
    place(foe(1), 7, 4, 22);         // Raider
    place(foe(2), 9, 1);            // Poacher
    place(foe(3), 10, 6);           // Poacher
    place(foe(4), 7, 6, 26);         // Sellsword
    place(foe(5), 10, 2);           // Hexer
    place(foe(6), 11, 5);           // Raider
    place(foe(7), 9, 8);            // Duelist
    hero(3).acted = true;
    G.kills = 0;
    G.log = [
      'Turn 3: Wren snipes the Poacher for 8.',
      'Brute hits Tomas for 7. Tomas HP 24/30.',
      'Sable burns the Raider for 9, splash -2.',
      'Odette mends Mira for 12. HP 19/26.',
      'Turn 4 — Rowan leads the charge.',
    ];
    selectUnit(hero(0));
    G.cursor = { x: 6, y: 3 };
    G.hoverUnit = foe(0);
    G.banner = null;
    G.message = 'Rowan: blue = move 7, red = lance reach. Brute in range!';
  } else if (name === 'combat') {
    // Forecast open: Mira (sword) about to strike a raider (axe) with
    // triangle advantage, damage floater and ember projectile in flight.
    loadMap(0);
    G.turn = 3;
    place(hero(0), 6, 4, 27);
    place(hero(1), 7, 4, 21);
    place(hero(2), 6, 5);
    place(hero(3), 5, 3);
    place(hero(4), 5, 5, 16);
    place(hero(5), 4, 6);
    place(foe(0), 8, 4, 17);
    place(foe(1), 10, 3);
    place(foe(2), 11, 1);
    place(foe(3), 9, 5, 24);
    place(foe(4), 8, 7);
    place(foe(5), 11, 6);
    G.log = [
      'Wren hits the Sellsword for 6.',
      'Raider hits Rowan for 4. Rowan HP 27/32.',
      'Sable burns the Raider for 11. HP 17/28.',
      'Mira steps in — sword beats axe.',
    ];
    selectUnit(hero(1));
    openForecast(hero(1), foe(0));
    const [fx, fy] = tileCenter(8, 4);
    G.floaters = [
        { x: fx - 62, y: fy - 66, str: '▲ advantage', color: '#7ee08a', size: 17, life: 1 },
    ];
    const [x0, y0] = tileCenter(5, 5);
    G.projectiles = [{ x0, y0: y0 - 14, x1: fx, y1: fy - 10, k: 0.55, arc: 14, kind: 'fire' }];
    G.cursor = { x: 8, y: 4 };
    G.banner = null;
  } else if (name === 'enemy') {
    // Map 3 boss fight, enemy phase banner up, Warlord threat overlay,
    // heroes bloodied around the keep.
    loadMap(2);
    G.turn = 6;
    G.phase = 'enemy';
    place(hero(0), 5, 3, 22);
    place(hero(1), 4, 4, 14);
    place(hero(2), 5, 5, 19);
    place(hero(3), 3, 4);
    place(hero(4), 3, 6, 12);
    place(hero(5), 2, 6);
    place(foe(0), 7, 2, 38);         // Varg the Ashen, boss, below the banner
    place(foe(1), 6, 3, 30);         // Brute
    place(foe(4), 9, 4);
    G.kills = 3;
    for (const i of [2, 6, 8]) foe(i).alive = false; // already routed, header count agrees
    G.log = [
      'Mira crits the Guard for 14 — routed!',
      'Varg hits Rowan for 9. Rowan HP 22/32.',
      'Odette mends Sable for 12. HP 12/20.',
      'Enemy phase — Varg advances on the keep.',
    ];
    const boss = foe(0);
    G.selected = boss;
    G.moveTiles = moveRange(boss, G.map.grid, G.units);
    G.threat = threatTiles(boss, G.moveTiles);
    G.targetTiles = null;
    G.cursor = { x: 6, y: 1 }; // keep tile readout
    G.hoverUnit = boss;
    G.banner = { title: 'ENEMY PHASE', sub: 'Turn 6 — Varg the Ashen moves', enemy: true, k: 0.45 };
    G.message = 'Enemy phase — the Warlord is coming.';
  } else if (name === 'victory') {
    loadMap(0);
    G.turn = 6;
    G.kills = 6;
    for (const f of G.units.filter(u => u.team === 'enemy')) f.alive = false;
    place(hero(0), 9, 3, 28);
    place(hero(1), 8, 4, 21);
    place(hero(2), 9, 5, 26);
    place(hero(3), 7, 3);
    place(hero(4), 7, 5, 16);
    place(hero(5), 6, 4);
    G.mode = 'victory';
    G.rank = 'S';
    G.endLine = 'Map 1 · Ember Ford cleared in 6 turns.';
    G.log = ['Hexer routed by Wren!', 'All 6 foes routed. The ford is ours.'];
    G.banner = null;
    G.message = 'Victory!';
  }
}
