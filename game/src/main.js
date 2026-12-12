// Geargarden Escape — browser shell: input, animation, clock, screenshot
// staging and the internal verification hook. All rules live in logic.js.
import { CONFIG } from './config.js';
import {
  createRun, startGarden, applyMove, tickClock, snapshot, DIR_BY_NAME,
} from './logic.js';
import { drawScene, VIEW } from './render.js';
import { GardenAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const run = createRun(seed);
const audio = new GardenAudio();
const view = {
  time: 0, gateSwing: 1, muted: false,
  playerPx: { x: 0, y: 0 }, facing: { x: 1, y: 0 },
  playButton: null, resumeButton: null, nextButton: null,
};
let animFrom = null;
let animStart = 0;
let gateTurnAt = -1e9;
let lastFrame = performance.now();
let moveQueue = [];
let lastMoveAt = 0;

function cellPx(x, y) {
  return { x: VIEW.mazeX + x * VIEW.cell + VIEW.cell / 2, y: VIEW.mazeY + y * VIEW.cell + VIEW.cell / 2 };
}
function syncPlayerPx() {
  if (run.player) view.playerPx = cellPx(run.player.x, run.player.y);
}

function beginRun() {
  run.bankedScore = 0;
  run.totalSteps = 0;
  startGarden(run, 0);
  syncPlayerPx();
  audio.unlock();
  audio.startBed();
}
function nextGarden() {
  if (run.phase === 'escaped') { run.seed += 1; beginRun(); return; }
  if (run.phase === 'won') { startGarden(run, run.gardenIndex + 1); syncPlayerPx(); return; }
  if (run.phase === 'lost') { startGarden(run, run.gardenIndex); syncPlayerPx(); }
}

function doMove(move) {
  if (run.phase !== 'playing') return { type: 'ignored' };
  const before = { ...run.player };
  const event = applyMove(run, move);
  if (DIR_BY_NAME[move]) view.facing = { x: DIR_BY_NAME[move].dx, y: DIR_BY_NAME[move].dy };
  if (event.type === 'move' || event.type === 'gear' || event.type === 'won' || event.type === 'exit-locked') {
    animFrom = cellPx(before.x, before.y);
    animStart = performance.now();
    audio.step();
  }
  if (event.type === 'blocked') audio.bump();
  if (event.type === 'gear') {
    audio.gear(event.gearsHeld);
    if (event.gearsHeld >= CONFIG.gearsNeeded) audio.unlockExit();
  }
  if (event.type === 'exit-locked') audio.locked();
  if (event.gatesTurned) { gateTurnAt = performance.now(); audio.gateTurn(); }
  if (event.type === 'won') { audio.win(); }
  return event;
}

const KEY_MOVES = {
  ArrowUp: 'up', KeyW: 'up', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
  Space: 'wait',
};
const held = new Set();
window.addEventListener('keydown', (e) => {
  if (KEY_MOVES[e.code]) {
    e.preventDefault();
    if (!held.has(e.code)) { held.add(e.code); moveQueue.push(KEY_MOVES[e.code]); }
    return;
  }
  if (e.code === 'Enter') {
    if (run.phase === 'menu') beginRun();
    else if (run.phase === 'won' || run.phase === 'lost' || run.phase === 'escaped') nextGarden();
  }
  if (e.code === 'KeyP') {
    if (run.phase === 'playing') run.phase = 'paused';
    else if (run.phase === 'paused') run.phase = 'playing';
  }
  if (e.code === 'KeyR' && run.garden && run.phase !== 'menu') {
    startGarden(run, run.gardenIndex); syncPlayerPx();
  }
  if (e.code === 'KeyM') {
    view.muted = !view.muted;
    audio.unlock(); audio.setMuted(view.muted);
  }
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => { held.clear(); moveQueue = []; });

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (VIEW.w / rect.width);
  const y = (e.clientY - rect.top) * (VIEW.h / rect.height);
  const hit = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  if (run.phase === 'menu' && hit(view.playButton)) { beginRun(); return; }
  if (run.phase === 'paused' && hit(view.resumeButton)) { run.phase = 'playing'; return; }
  if ((run.phase === 'won' || run.phase === 'lost' || run.phase === 'escaped') && hit(view.nextButton)) { nextGarden(); return; }
  if (run.phase !== 'playing') return;
  // Click a neighbouring cell (or your own cell to wait) to move.
  const cx = Math.floor((x - VIEW.mazeX) / VIEW.cell);
  const cy = Math.floor((y - VIEW.mazeY) / VIEW.cell);
  const dx = cx - run.player.x, dy = cy - run.player.y;
  if (dx === 0 && dy === 0) moveQueue.push('wait');
  else if (Math.abs(dx) + Math.abs(dy) === 1)
    moveQueue.push(dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up');
});

function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  view.time = now;
  // Held keys repeat at a readable pace; queued taps are never dropped.
  if (run.phase === 'playing' && now - lastMoveAt > 150) {
    if (!moveQueue.length && held.size) {
      const code = [...held].pop();
      if (KEY_MOVES[code]) moveQueue.push(KEY_MOVES[code]);
    }
    if (moveQueue.length) {
      doMove(moveQueue.shift());
      lastMoveAt = now;
    }
  }
  if (run.phase === 'playing') {
    const event = tickClock(run, dt);
    if (event && event.type === 'lost') audio.lose();
  }
  // Player glide + gate swing animation.
  if (run.player) {
    const target = cellPx(run.player.x, run.player.y);
    if (animFrom) {
      const t = Math.min(1, (now - animStart) / CONFIG.moveAnimMs);
      view.playerPx = {
        x: animFrom.x + (target.x - animFrom.x) * t,
        y: animFrom.y + (target.y - animFrom.y) * t,
      };
      if (t >= 1) animFrom = null;
    } else view.playerPx = target;
  }
  view.gateSwing = Math.min(1, (now - gateTurnAt) / CONFIG.gateAnimMs);
  drawScene(ctx, run, view);
  requestAnimationFrame(frame);
}

// Deterministic screenshot staging: play the solver's own route so every
// number on screen is a real game state, never a mock-up.
function stageShot(shot) {
  beginRun();
  const route = [...run.solution];
  const playSteps = (n, secondsPerStep) => {
    for (let i = 0; i < n && i < route.length; i++) {
      tickClock(run, secondsPerStep);
      doMove(route[i]);
    }
    syncPlayerPx();
    view.gateSwing = 1;
  };
  if (shot === 'cover') {
    playSteps(14, 0.4);
    run.phase = 'menu';
    run.lastEvent = 'Find 3 brass gears, then reach the exit arch.';
  } else if (shot === 'play') {
    // Advance until the first gear is in hand, then a few steps more.
    let n = 0;
    while (n < route.length && run.gearsHeld.size < 1) { tickClock(run, 0.45); doMove(route[n]); n++; }
    playStepsFrom(route, n, 6, 0.45);
  } else if (shot === 'climax') {
    let n = 0;
    while (n < route.length && run.gearsHeld.size < CONFIG.gearsNeeded) { tickClock(run, 0.5); doMove(route[n]); n++; }
    playStepsFrom(route, n, 5, 0.5);
  } else if (shot === 'end') {
    playSteps(route.length, 0.5);
  }
  syncPlayerPx();
  view.gateSwing = 1;
}
function playStepsFrom(route, from, count, secondsPerStep) {
  for (let i = from; i < Math.min(route.length, from + count); i++) {
    tickClock(run, secondsPerStep);
    doMove(route[i]);
  }
  syncPlayerPx();
  view.gateSwing = 1;
}

startGarden(run, 0);
run.phase = 'menu';
syncPlayerPx();
const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);

// Internal verification hook for automated playtests (not used by the game).
window.__geargarden = {
  state: () => snapshot(run),
  start: () => { beginRun(); return snapshot(run); },
  move: (m) => { const e = doMove(m); syncPlayerPx(); return { event: e.type, ...snapshot(run) }; },
  solution: () => [...run.solution],
  tick: (seconds) => { tickClock(run, seconds); return snapshot(run); },
  selfTests: () => {
    const checks = [];
    const s = snapshot(run);
    checks.push(['player inside maze', !!run.player && run.player.x >= 0 && run.player.y >= 0 &&
      run.player.x < run.garden.cols && run.player.y < run.garden.rows]);
    checks.push(['explored at least start cell', run.explored.size >= 1]);
    checks.push(['gears held within needed', run.gearsHeld.size <= CONFIG.gearsNeeded]);
    checks.push(['score is finite', Number.isFinite(s.score)]);
    checks.push(['solution exists', Array.isArray(run.solution) && run.solution.length > 0]);
    return checks.map(([name, ok]) => ({ name, ok }));
  },
};
