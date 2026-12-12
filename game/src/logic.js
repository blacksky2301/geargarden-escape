// Geargarden Escape — pure deterministic game logic, no rendering, no clock,
// no Math.random. The same seed always grows the same garden, and the solver
// below proves every shipped garden can be escaped.
import { CONFIG } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const DIRS = [
  { name: 'up', dx: 0, dy: -1 },
  { name: 'right', dx: 1, dy: 0 },
  { name: 'down', dx: 0, dy: 1 },
  { name: 'left', dx: -1, dy: 0 },
];
export const DIR_BY_NAME = Object.fromEntries(DIRS.map((d) => [d.name, d]));
const key = (x, y) => x + ',' + y;
const edgeKey = (ax, ay, bx, by) =>
  ax < bx || (ax === bx && ay < by) ? ax + ',' + ay + '|' + bx + ',' + by
                                   : bx + ',' + by + '|' + ax + ',' + ay;

// Grow a perfect maze with an iterative backtracker, then hang brass gear-gates
// on chosen edges: shortcut gates sit in walls (sometimes open), door gates sit
// in open passages (sometimes shut). All gates rotate together every beat.
export function growGarden(seed, gardenIndex) {
  const { cols, rows } = CONFIG;
  const spec = CONFIG.gardens[gardenIndex];
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = makeRng(seed * 7919 + gardenIndex * 104729 + attempt * 1299709);
    const walls = new Set();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (x + 1 < cols) walls.add(edgeKey(x, y, x + 1, y));
      if (y + 1 < rows) walls.add(edgeKey(x, y, x, y + 1));
    }
    const seen = new Set([key(0, rows - 1)]);
    const stack = [[0, rows - 1]];
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const options = DIRS
        .map((d) => [cx + d.dx, cy + d.dy])
        .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen.has(key(nx, ny)));
      if (!options.length) { stack.pop(); continue; }
      const [nx, ny] = options[Math.floor(rng() * options.length)];
      walls.delete(edgeKey(cx, cy, nx, ny));
      seen.add(key(nx, ny));
      stack.push([nx, ny]);
    }
    const start = { x: 0, y: rows - 1 };
    const exit = { x: cols - 1, y: 0 };
    const dist = bfsDistances(walls, cols, rows, start);
    // Gears hide in far dead ends, spread apart.
    const deadEnds = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      const open = DIRS.filter((d) => {
        const nx = x + d.dx, ny = y + d.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !walls.has(edgeKey(x, y, nx, ny));
      }).length;
      if (open === 1 && dist.get(key(x, y)) >= 10) deadEnds.push({ x, y, d: dist.get(key(x, y)) });
    }
    deadEnds.sort((a, b) => b.d - a.d);
    const gears = [];
    for (const cell of deadEnds) {
      if (gears.length >= CONFIG.gearsNeeded) break;
      if (gears.every((g) => Math.abs(g.x - cell.x) + Math.abs(g.y - cell.y) >= 7)) gears.push({ x: cell.x, y: cell.y });
    }
    if (gears.length < CONFIG.gearsNeeded) continue;
    // Choose gate edges away from start/exit cells.
    const wallEdges = [...walls].map(parseEdge).filter((e) => !touches(e, start) && !touches(e, exit));
    const openEdges = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (const d of [DIRS[1], DIRS[2]]) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx >= cols || ny >= rows) continue;
      const e = { ax: x, ay: y, bx: nx, by: ny };
      if (!walls.has(edgeKey(x, y, nx, ny)) && !touches(e, start) && !touches(e, exit)) openEdges.push(e);
    }
    shuffle(wallEdges, rng); shuffle(openEdges, rng);
    const gates = [];
    for (const e of wallEdges.slice(0, spec.shortcutGates))
      gates.push({ ...e, kind: 'shortcut', phase: gates.length % 2 });
    for (const e of openEdges.slice(0, spec.doorGates))
      gates.push({ ...e, kind: 'door', phase: gates.length % 2 });
    const garden = { seed, gardenIndex, cols, rows, walls, gates, start, exit, gears, seconds: spec.seconds, name: spec.name };
    const solution = solveGarden(garden);
    if (solution && solution.length <= spec.seconds * 2) return { garden, solution };
  }
  throw new Error('no solvable garden for seed ' + seed);
}

function parseEdge(s) {
  const [a, b] = s.split('|');
  const [ax, ay] = a.split(',').map(Number);
  const [bx, by] = b.split(',').map(Number);
  return { ax, ay, bx, by };
}
function touches(e, c) {
  return (e.ax === c.x && e.ay === c.y) || (e.bx === c.x && e.by === c.y);
}
function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}
function bfsDistances(walls, cols, rows, start) {
  const dist = new Map([[key(start.x, start.y), 0]]);
  const queue = [start];
  while (queue.length) {
    const c = queue.shift();
    for (const d of DIRS) {
      const nx = c.x + d.dx, ny = c.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (walls.has(edgeKey(c.x, c.y, nx, ny)) || dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), dist.get(key(c.x, c.y)) + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// A gate is open when its own phase matches the current beat parity.
export function gateOpen(gate, steps) {
  const beat = Math.floor(steps / CONFIG.gateBeatSteps);
  return (beat + gate.phase) % 2 === 0;
}
export function stepsToNextTurn(steps) {
  return CONFIG.gateBeatSteps - (steps % CONFIG.gateBeatSteps);
}

export function canCross(garden, x, y, dirName, steps) {
  const d = DIR_BY_NAME[dirName];
  const nx = x + d.dx, ny = y + d.dy;
  if (nx < 0 || ny < 0 || nx >= garden.cols || ny >= garden.rows)
    return { ok: false, reason: 'edge', nx, ny };
  const ek = edgeKey(x, y, nx, ny);
  const gate = garden.gates.find((g) => edgeKey(g.ax, g.ay, g.bx, g.by) === ek);
  if (gate) return gateOpen(gate, steps)
    ? { ok: true, nx, ny, gate }
    : { ok: false, reason: 'gate-shut', nx, ny, gate };
  if (garden.walls.has(ek)) return { ok: false, reason: 'hedge', nx, ny };
  return { ok: true, nx, ny };
}

// BFS over (x, y, step phase, gear mask); waiting is a legal move, so a shut
// door is a timing problem, never a dead end. Returns move names or null.
export function solveGarden(garden) {
  const period = CONFIG.gateBeatSteps * 2;
  const gearAt = new Map(garden.gears.map((g, i) => [key(g.x, g.y), i]));
  const startMask = gearAt.has(key(garden.start.x, garden.start.y))
    ? 1 << gearAt.get(key(garden.start.x, garden.start.y)) : 0;
  const seen = new Set([garden.start.x + ',' + garden.start.y + ',0,' + startMask]);
  const queue = [{ x: garden.start.x, y: garden.start.y, steps: 0, mask: startMask, path: [] }];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === garden.exit.x && cur.y === garden.exit.y && cur.mask === 0b111) return cur.path;
    if (cur.path.length > 600) continue;
    for (const move of ['up', 'right', 'down', 'left', 'wait']) {
      let nx = cur.x, ny = cur.y;
      if (move !== 'wait') {
        const cross = canCross(garden, cur.x, cur.y, move, cur.steps);
        if (!cross.ok) continue;
        nx = cross.nx; ny = cross.ny;
      }
      const steps = cur.steps + 1;
      let mask = cur.mask;
      if (gearAt.has(key(nx, ny))) mask |= 1 << gearAt.get(key(nx, ny));
      const id = nx + ',' + ny + ',' + (steps % period) + ',' + mask;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push({ x: nx, y: ny, steps, mask, path: [...cur.path, move] });
    }
  }
  return null;
}

export function createRun(seed) {
  return {
    seed, gardenIndex: 0, phase: 'menu', // menu | playing | paused | won | lost | escaped
    bankedScore: 0, totalSteps: 0, log: [],
    garden: null, solution: null,
    player: null, steps: 0, secondsLeft: 0, explored: new Set(), gearsHeld: new Set(),
    lastEvent: '',
  };
}

export function startGarden(run, gardenIndex) {
  const { garden, solution } = growGarden(run.seed, gardenIndex);
  run.gardenIndex = gardenIndex;
  run.garden = garden;
  run.solution = solution;
  run.player = { ...garden.start };
  run.steps = 0;
  run.secondsLeft = garden.seconds;
  run.explored = new Set([key(garden.start.x, garden.start.y)]);
  run.gearsHeld = new Set();
  run.phase = 'playing';
  run.lastEvent = 'Find 3 brass gears, then reach the exit arch.';
  return run;
}

export function gardenScore(run, won) {
  const s = CONFIG.score;
  return s.perGear * run.gearsHeld.size
    + s.perExploredCell * run.explored.size
    + s.perStep * run.steps
    + (won ? s.perSecondLeft * Math.max(0, Math.floor(run.secondsLeft)) : 0);
}
export function totalScore(run) {
  // A won garden is already banked; only a garden in play adds live points.
  if (run.phase === 'won' || run.phase === 'escaped') return run.bankedScore;
  return run.bankedScore + (run.garden ? gardenScore(run, false) : 0);
}

// One player action. Returns an event object the renderer turns into feedback;
// blocked moves still count as a step only when the player chose to wait —
// bumping a hedge is free but logged, so the beat stays readable.
export function applyMove(run, move) {
  if (run.phase !== 'playing') return { type: 'ignored' };
  const before = Math.floor(run.steps / CONFIG.gateBeatSteps);
  if (move === 'wait') {
    run.steps++; run.totalSteps++;
    return finishStep(run, before, { type: 'wait' });
  }
  const cross = canCross(run.garden, run.player.x, run.player.y, move, run.steps);
  if (!cross.ok) {
    run.lastEvent = cross.reason === 'gate-shut'
      ? 'That gear-gate is shut — it turns in ' + stepsToNextTurn(run.steps) + ' step(s).'
      : 'Hedge. No way through there.';
    return { type: 'blocked', reason: cross.reason };
  }
  run.player = { x: cross.nx, y: cross.ny };
  run.steps++; run.totalSteps++;
  run.explored.add(key(cross.nx, cross.ny));
  const event = { type: 'move', gate: cross.gate || null };
  const gearIndex = run.garden.gears.findIndex((g) => g.x === cross.nx && g.y === cross.ny);
  if (gearIndex >= 0 && !run.gearsHeld.has(gearIndex)) {
    run.gearsHeld.add(gearIndex);
    event.type = 'gear';
    event.gearsHeld = run.gearsHeld.size;
    run.lastEvent = run.gearsHeld.size >= CONFIG.gearsNeeded
      ? 'Third gear! The exit arch is unlocked — go!'
      : 'Gear ' + run.gearsHeld.size + ' of 3 collected.';
  }
  if (cross.nx === run.garden.exit.x && cross.ny === run.garden.exit.y) {
    if (run.gearsHeld.size >= CONFIG.gearsNeeded) {
      event.type = 'won';
      run.bankedScore += gardenScore(run, true);
      run.phase = run.gardenIndex >= CONFIG.gardens.length - 1 ? 'escaped' : 'won';
      run.lastEvent = 'Escaped ' + run.garden.name + '!';
      return event;
    }
    run.lastEvent = 'The exit is chained. It needs ' + (CONFIG.gearsNeeded - run.gearsHeld.size) + ' more gear(s).';
    event.type = 'exit-locked';
  }
  return finishStep(run, before, event);
}

function finishStep(run, beatBefore, event) {
  const beatAfter = Math.floor(run.steps / CONFIG.gateBeatSteps);
  if (beatAfter !== beatBefore) {
    event.gatesTurned = true;
    if (event.type === 'move' || event.type === 'wait')
      run.lastEvent = 'Clunk — every gear-gate just turned 90 degrees.';
  }
  return event;
}

export function tickClock(run, dtSeconds) {
  if (run.phase !== 'playing') return null;
  run.secondsLeft -= dtSeconds;
  if (run.secondsLeft <= 0) {
    run.secondsLeft = 0;
    run.phase = 'lost';
    run.lastEvent = 'The garden clock ran out.';
    return { type: 'lost' };
  }
  return null;
}

export function snapshot(run) {
  return {
    phase: run.phase,
    garden: run.garden ? run.garden.name : null,
    gardenIndex: run.gardenIndex,
    player: run.player ? { ...run.player } : null,
    exit: run.garden ? { ...run.garden.exit } : null,
    steps: run.steps,
    totalSteps: run.totalSteps,
    secondsLeft: Math.round(run.secondsLeft * 10) / 10,
    gearsHeld: run.gearsHeld.size,
    gearsNeeded: CONFIG.gearsNeeded,
    explored: run.explored.size,
    exploredTotal: run.garden ? run.garden.cols * run.garden.rows : 0,
    score: totalScore(run),
    bankedScore: run.bankedScore,
    gatesTurnIn: stepsToNextTurn(run.steps),
    solutionLength: run.solution ? run.solution.length : null,
    lastEvent: run.lastEvent,
  };
}
