# Geargarden Escape

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/blacksky2301/geargarden-escape/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/blacksky2301/geargarden-escape/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A clockwork hedge-maze game built for the [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)
"best maze game" bounty. Every 4 steps, all the brass gear-gates in the garden
rotate 90 degrees — some shortcuts swing open, some doors slam shut — and a
dashed red ghost always previews the next turn. Collect 3 brass gears to
unchain the exit arch and escape before the garden clock runs out.

## How to play

- **Move:** WASD or arrow keys, or click a neighbouring cell.
- **Wait:** Space (or click your own cell) — sometimes the smart move is to
  let a gate turn.
- **Pause:** P · **Restart garden:** R · **Mute:** M
- The minimap fills in as you explore; the arrow points to the nearest gear,
  then to the exit. Three gardens, rising gate counts, one cumulative score.

**Score** = 300 × gears + 2 × explored cells − steps + 5 × seconds left on escape.

## Run it

Static files, no build step, no network requests. Serve `game/` with any
static server, or use the bundled one:

```sh
node serve.ts        # http://localhost:8080
```

Hand-in (copies `game/` + the screenshots named in `shots.json` and writes
`dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

All art is drawn in canvas code and all sound is synthesized with WebAudio —
there are no external assets. Game logic (`game/src/logic.js`) is pure and
deterministic: the same seed always grows the same garden, and a BFS solver
over (position, gate phase, gears held) proves each garden is escapable.
