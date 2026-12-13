# Ember Banner — 6 classes, 3 maps, 12x9 grids, 5 terrains, weapon triangle, counterattacks, boss finale
[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/t8pgfjkrvb-pixel/makefun-tactics-game-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/t8pgfjkrvb-pixel/makefun-tactics-game-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

The Ashen Company has seized the ford, the pass and the keep. You command
six heroes under one ember banner: a mounted Banner Knight, a Swordmaster,
a Lancer, an Archer, an Ember Mage and a Cleric. Move on the blue tiles,
strike what the red tiles reach, read the battle forecast before you
commit — and never leave your healer where the raiders can reach her.
If Rowan the Banner Knight falls, the map is lost.

## How to play

| Action | Input |
| --- | --- |
| Select hero / move / pick target | Mouse click or touch tap |
| Move cursor, confirm, cancel | Arrows / WASD, Enter, Esc |
| Next hero still to act | Tab |
| Wait (end this hero) | Space or the Wait button |
| End turn | E or the End Turn button |
| Sound on/off, restart map | M, R |
| Choose map on the title screen | Click a map card, or keys 1–3 |

## The campaign

- **6 hero classes**, each with its own figure, weapon and signature rule:
  Banner Knight (move 7, +1 DEF aura), Swordmaster (+15 crit when faster),
  Lancer (extra guard in forest/keep), Archer (range 2–3, high-ground hit),
  Ember Mage (strikes RES, splash damage), Cleric (heals 12 instead of
  attacking).
- **3 hand-built 12x9 maps** — Ember Ford (6 foes), Thornwood Pass
  (8 foes, a Brute in the chokepoint), The Ashen Keep (10 foes and the
  boss Varg the Ashen, 52 HP, regenerates 3 HP a turn). Winning unlocks
  the next map; par turns and surviving heroes set an S/A/B/C rank.
- **5 terrains** that change the math: plain, forest (DEF +1, dodge +20%,
  costs 2 to enter), peak and river (impassable — shoot across them),
  keep (DEF +2, dodge +15%, heals 4 HP a turn).
- **Weapon triangle**: sword beats axe, axe beats lance, lance beats
  sword — ±2 damage and ±15 hit, shown in the forecast before you strike.
- **Full combat exchange**: forecast panel with damage/hit/crit for both
  sides, counterattacks when the defender's range covers you, follow-up
  strikes for anyone 4+ SPD faster, crits, misses, projectiles, lunges,
  damage numbers and a scrolling battle log.
- **Enemy AI** that pathfinds over terrain costs, secures kills, hunts
  your Cleric and lord, avoids bad counters, prefers cover, and marches
  on the nearest hero when nothing is in reach — acting one unit at a
  time with animation during the enemy phase.
- **Turn order strip**, hero/foe counts, unit cards with stats and skill
  text, terrain readout, phase banners, and 8 synthesized WebAudio cues
  (no audio files). Progress and mute persist in localStorage.

## Run it

Static files, no build step, no network requests. Either open
`game/index.html` through any static server, or from this directory:

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Deterministic screenshot scenes: `?shot=cover`, `?shot=combat`,
`?shot=enemy`, `?shot=victory` (see `shots.json`). Rules logic in
`game/src/logic.js` is DOM-free and covered by a Node test suite
(movement flood-fill, ranges, triangle, forecast, AI target choice,
win/lose, rank).

## License

MIT — see `LICENSE`. All art is drawn in code on canvas; all sound is
synthesized with WebAudio. Original names, maps and figures throughout.
