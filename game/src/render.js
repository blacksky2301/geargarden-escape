// Geargarden Escape — canvas rendering. Sunlit brass-and-topiary garden:
// sandy paths, rounded hedges with flowers, brass gear-gates that visibly
// rotate on the step beat, a filling minimap and an always-readable HUD.
import { CONFIG } from './config.js';
import { gateOpen, stepsToNextTurn, gardenScore, totalScore, makeRng } from './logic.js';

export const VIEW = { w: 1280, h: 720, mazeX: 28, mazeY: 108, cell: 40, panelX: 816, panelW: 436 };
const C = {
  sky: '#fdf3d8', panel: '#fff8e7', ink: '#2e2a1e', soft: '#6b6248',
  sand: '#f3dfae', sandAlt: '#eed49c', hedge: '#3e7d44', hedgeDark: '#2c5c33',
  hedgeLight: '#57a05e', brass: '#c98f1b', brassLight: '#f2c14e', brassDark: '#8a5f0e',
  red: '#d64541', teal: '#17877b', cream: '#fffdf4',
};

export function drawScene(ctx, run, view) {
  ctx.fillStyle = C.sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawHeader(ctx, run, view);
  drawMaze(ctx, run, view);
  drawPanel(ctx, run, view);
  if (run.phase === 'menu') drawMenu(ctx, run, view);
  if (run.phase === 'paused') drawOverlayCard(ctx, 'Paused', 'Press P or click Resume to keep gardening.', view);
  if (run.phase === 'won' || run.phase === 'escaped') drawEndCard(ctx, run, true, view);
  if (run.phase === 'lost') drawEndCard(ctx, run, false, view);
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
function pill(ctx, x, y, w, h, fill) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill; ctx.fill();
}
function text(ctx, str, x, y, size, color = C.ink, weight = 700, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawHeader(ctx, run, view) {
  text(ctx, 'GEARGARDEN ESCAPE', 28, 36, 34, C.ink, 900);
  pill(ctx, 28, 58, 756, 34, C.teal);
  text(ctx, 'Goal: collect 3 brass gears, unlock the exit arch, escape before the clock runs out.',
    44, 76, 17, '#ffffff', 700);
  if (run.garden) text(ctx, run.garden.name, 1252, 36, 20, C.soft, 800, 'right');
  const turnIn = stepsToNextTurn(run.steps);
  pill(ctx, 816, 58, 436, 34, turnIn === 1 ? C.red : C.brassDark);
  text(ctx, 'Gates turn in ' + turnIn + ' step' + (turnIn === 1 ? '' : 's') +
    '  ·  they rotate 90° every ' + CONFIG.gateBeatSteps + ' steps',
    1034, 76, 16, '#ffffff', 800, 'center');
}

function cellCenter(x, y) {
  return [VIEW.mazeX + x * VIEW.cell + VIEW.cell / 2, VIEW.mazeY + y * VIEW.cell + VIEW.cell / 2];
}

function drawMaze(ctx, run, view) {
  const g = run.garden;
  if (!g) return;
  const { mazeX, mazeY, cell } = VIEW;
  roundRect(ctx, mazeX - 10, mazeY - 10, g.cols * cell + 20, g.rows * cell + 20, 18);
  ctx.fillStyle = '#e7cf92'; ctx.fill();
  ctx.strokeStyle = C.brassDark; ctx.lineWidth = 3; ctx.stroke();
  // Sandy path cells, checker-tinted; explored cells glow a little warmer.
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    const explored = run.explored.has(x + ',' + y);
    ctx.fillStyle = explored ? '#f8e7bb' : ((x + y) % 2 ? C.sand : C.sandAlt);
    ctx.fillRect(mazeX + x * cell, mazeY + y * cell, cell, cell);
  }
  drawExit(ctx, run, view);
  g.gears.forEach((gear, i) => { if (!run.gearsHeld.has(i)) drawGear(ctx, ...cellCenter(gear.x, gear.y), 15, view.time / 900 + i, true); });
  drawHedges(ctx, run);
  drawGates(ctx, run, view);
  drawPlayer(ctx, run, view);
  // Objective arrow toward the nearest uncollected gear, or the exit.
  if (run.phase === 'playing') drawGuideArrow(ctx, run);
}

function drawHedges(ctx, run) {
  const g = run.garden;
  const { mazeX, mazeY, cell } = VIEW;
  const rng = makeRng(g.seed * 31 + g.gardenIndex);
  const flowerAt = new Map();
  for (let i = 0; i < 90; i++) flowerAt.set(Math.floor(rng() * g.cols) + ',' + Math.floor(rng() * g.rows), rng());
  ctx.lineCap = 'round';
  const hedge = (x1, y1, x2, y2, seedKey) => {
    ctx.strokeStyle = C.hedgeDark; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = C.hedge; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = C.hedgeLight; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x1, y1 - 2); ctx.lineTo(x2, y2 - 2); ctx.stroke();
    const f = flowerAt.get(seedKey);
    if (f !== undefined && f > 0.45) {
      ctx.fillStyle = f > 0.8 ? '#ff8fab' : '#ffd166';
      ctx.beginPath(); ctx.arc((x1 + x2) / 2, (y1 + y2) / 2 - 4, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  };
  // Outer border.
  hedge(mazeX, mazeY, mazeX + g.cols * cell, mazeY, 'top');
  hedge(mazeX, mazeY + g.rows * cell, mazeX + g.cols * cell, mazeY + g.rows * cell, 'bottom');
  hedge(mazeX, mazeY, mazeX, mazeY + g.rows * cell, 'left');
  hedge(mazeX + g.cols * cell, mazeY, mazeX + g.cols * cell, mazeY + g.rows * cell, 'right');
  const gateEdges = new Set(g.gates.map((gt) => edgeId(gt)));
  for (const wall of g.walls) {
    if (gateEdges.has(wall)) continue; // a gate draws its own edge
    const [a, b] = wall.split('|');
    const [ax, ay] = a.split(',').map(Number);
    const [bx, by] = b.split(',').map(Number);
    if (ax === bx) hedge(mazeX + ax * cell, mazeY + Math.max(ay, by) * cell, mazeX + (ax + 1) * cell, mazeY + Math.max(ay, by) * cell, ax + ',' + ay);
    else hedge(mazeX + Math.max(ax, bx) * cell, mazeY + ay * cell, mazeX + Math.max(ax, bx) * cell, mazeY + (ay + 1) * cell, ax + ',' + ay);
  }
}
function edgeId(gt) {
  const a = gt.ax + ',' + gt.ay, b = gt.bx + ',' + gt.by;
  return gt.ax < gt.bx || (gt.ax === gt.bx && gt.ay < gt.by) ? a + '|' + b : b + '|' + a;
}

function drawGates(ctx, run, view) {
  const g = run.garden;
  const { mazeX, mazeY, cell } = VIEW;
  const turnIn = stepsToNextTurn(run.steps);
  for (const gate of g.gates) {
    const open = gateOpen(gate, run.steps);
    const vertical = gate.ax === gate.bx; // edge runs horizontally across a row boundary
    const ex = vertical ? mazeX + gate.ax * cell + cell / 2 : mazeX + Math.max(gate.ax, gate.bx) * cell;
    const ey = vertical ? mazeY + Math.max(gate.ay, gate.by) * cell : mazeY + gate.ay * cell + cell / 2;
    // Hedge stub behind a shut shortcut gate so it reads as part of the wall.
    if (!open && gate.kind === 'shortcut') {
      ctx.strokeStyle = C.hedge; ctx.lineWidth = 11; ctx.lineCap = 'round';
      ctx.beginPath();
      if (vertical) { ctx.moveTo(ex - cell / 2, ey); ctx.lineTo(ex + cell / 2, ey); }
      else { ctx.moveTo(ex, ey - cell / 2); ctx.lineTo(ex, ey + cell / 2); }
      ctx.stroke();
    }
    // Ghost preview of the next position when the turn is one step away.
    if (turnIn === 1 && run.phase === 'playing') {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = C.red; ctx.lineWidth = 4;
      ctx.beginPath();
      if (open === vertical) { ctx.moveTo(ex - cell / 2 + 3, ey); ctx.lineTo(ex + cell / 2 - 3, ey); }
      else { ctx.moveTo(ex, ey - cell / 2 + 3); ctx.lineTo(ex, ey + cell / 2 - 3); }
      ctx.stroke();
      ctx.restore();
    }
    // The brass bar: across the passage when shut, swung aside when open.
    const swing = view.gateSwing; // 0..1 animation after a turn
    const angle = gateBarAngle(gate, open, swing);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = open ? C.brassLight : C.brass;
    roundRect(ctx, -cell / 2 + 2, -5, cell - 4, 10, 5); ctx.fill();
    ctx.strokeStyle = C.brassDark; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    drawGear(ctx, ex, ey, 9, view.time / 1400 + gate.ax, false);
  }
}
function gateBarAngle(gate, open, swing) {
  // Bar lies along the edge when shut, perpendicular (swung into the hedge) when open.
  const shut = gate.ax === gate.bx ? 0 : Math.PI / 2;
  const openAngle = shut + Math.PI / 2;
  const from = open ? shut : openAngle;
  const to = open ? openAngle : shut;
  const t = Math.min(1, swing);
  const ease = 1 - Math.pow(1 - t, 3);
  return from + (to - from) * ease;
}

export function drawGear(ctx, cx, cy, r, spin, glow) {
  ctx.save();
  ctx.translate(cx, cy);
  if (glow) {
    ctx.fillStyle = 'rgba(242,193,78,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, r + 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.rotate(spin);
  ctx.fillStyle = C.brass;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    roundRect(ctx, -r * 0.22, -r * 1.25, r * 0.44, r * 0.55, 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = C.brassLight; ctx.fill();
  ctx.strokeStyle = C.brassDark; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = C.cream; ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawExit(ctx, run, view) {
  const g = run.garden;
  const [cx, cy] = cellCenter(g.exit.x, g.exit.y);
  const unlocked = run.gearsHeld.size >= CONFIG.gearsNeeded;
  ctx.fillStyle = unlocked ? 'rgba(23,135,123,0.30)' : 'rgba(214,69,65,0.20)';
  ctx.fillRect(VIEW.mazeX + g.exit.x * VIEW.cell + 2, VIEW.mazeY + g.exit.y * VIEW.cell + 2, VIEW.cell - 4, VIEW.cell - 4);
  // Stone arch with a flag.
  ctx.strokeStyle = unlocked ? C.teal : '#8d8570';
  ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 16);
  ctx.lineTo(cx - 14, cy - 4);
  ctx.arc(cx, cy - 4, 14, Math.PI, 0);
  ctx.lineTo(cx + 14, cy + 16);
  ctx.stroke();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx, cy - 18); ctx.lineTo(cx, cy - 30); ctx.stroke();
  ctx.fillStyle = unlocked ? C.teal : C.red;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx + 15, cy - 25 + Math.sin(view.time / 300) * 1.5); ctx.lineTo(cx, cy - 20);
  ctx.closePath(); ctx.fill();
  text(ctx, 'EXIT', cx, cy + 26, 11, unlocked ? C.teal : C.red, 900, 'center');
  if (!unlocked) {
    ctx.strokeStyle = '#5a5340'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 13, cy + 2); ctx.lineTo(cx + 13, cy + 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 2); ctx.lineTo(cx - 13, cy + 12); ctx.stroke();
    drawGear(ctx, cx, cy + 7, 7, 0.4, false);
  }
}

function drawPlayer(ctx, run, view) {
  const [tx, ty] = cellCenter(run.player.x, run.player.y);
  const x = view.playerPx.x, y = view.playerPx.y + Math.sin(view.time / 260) * 1.6;
  void tx; void ty;
  ctx.fillStyle = 'rgba(46,42,30,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 17, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Round gardener-bot: teal body, brass dome, leaf sprout, big eyes.
  ctx.fillStyle = C.teal;
  ctx.beginPath(); ctx.arc(x, y + 4, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0f5f56'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = C.brassLight;
  ctx.beginPath(); ctx.arc(x, y - 8, 11, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = C.hedgeDark; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.quadraticCurveTo(x + 2, y - 26, x + 9, y - 27); ctx.stroke();
  ctx.fillStyle = C.hedgeLight;
  ctx.beginPath(); ctx.ellipse(x + 11, y - 27, 6, 3.4, -0.5, 0, Math.PI * 2); ctx.fill();
  const look = view.facing;
  for (const side of [-6, 6]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + side, y + 1, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.arc(x + side + look.x * 1.8, y + 1 + look.y * 1.8, 2.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y + 7, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Gears carried ride on the bot's back tray.
  for (let i = 0; i < run.gearsHeld.size; i++)
    drawGear(ctx, x - 12 + i * 12, y + 19, 6, view.time / 800 + i, false);
}

function drawGuideArrow(ctx, run) {
  const targets = run.garden.gears.filter((g, i) => !run.gearsHeld.has(i));
  const target = targets.length
    ? targets.reduce((a, b) => (Math.abs(a.x - run.player.x) + Math.abs(a.y - run.player.y)) <=
        (Math.abs(b.x - run.player.x) + Math.abs(b.y - run.player.y)) ? a : b)
    : run.garden.exit;
  const [px, py] = cellCenter(run.player.x, run.player.y);
  const angle = Math.atan2(target.y - run.player.y, target.x - run.player.x);
  const ax = px + Math.cos(angle) * 27, ay = py + Math.sin(angle) * 27;
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(angle);
  ctx.fillStyle = targets.length ? C.brassDark : C.teal;
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPanel(ctx, run, view) {
  const x = VIEW.panelX, w = VIEW.panelW;
  roundRect(ctx, x, 108, w, 520, 18);
  ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = '#e2d3a8'; ctx.lineWidth = 2; ctx.stroke();
  const seconds = Math.max(0, Math.ceil(run.secondsLeft));
  const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  // Clock + steps + score row.
  statBox(ctx, x + 16, 124, 128, 'TIME', clock, seconds <= 20 && run.phase === 'playing' ? C.red : C.ink);
  statBox(ctx, x + 154, 124, 128, 'STEPS', String(run.steps), C.ink);
  statBox(ctx, x + 292, 124, 128, '★ SCORE', String(totalScore(run)), C.brassDark);
  // Gear tray.
  text(ctx, 'BRASS GEARS', x + 16, 216, 14, C.soft, 900);
  for (let i = 0; i < CONFIG.gearsNeeded; i++) {
    const cx = x + 48 + i * 64, cy = 252;
    ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2);
    ctx.fillStyle = run.gearsHeld.has(i) ? '#fbeec4' : '#efe8d2'; ctx.fill();
    ctx.strokeStyle = '#e2d3a8'; ctx.lineWidth = 2; ctx.stroke();
    if (run.gearsHeld.has(i)) drawGear(ctx, cx, cy, 17, view.time / 1200 + i, false);
    else text(ctx, '?', cx, cy, 22, '#c9bb90', 900, 'center');
  }
  const unlocked = run.gearsHeld.size >= CONFIG.gearsNeeded;
  pill(ctx, x + 228, 232, 192, 40, unlocked ? C.teal : '#efe8d2');
  text(ctx, unlocked ? 'EXIT OPEN — GO!' : 'EXIT NEEDS ' + (CONFIG.gearsNeeded - run.gearsHeld.size) + ' GEAR(S)',
    x + 324, 253, 15, unlocked ? '#ffffff' : C.soft, 900, 'center');
  drawMinimap(ctx, run, x + 16, 292);
  // Event log + score formula + keys.
  pill(ctx, x + 16, 512, w - 32, 34, '#f3ead0');
  text(ctx, run.lastEvent, x + 28, 530, 14.5, C.ink, 700);
  const s = CONFIG.score;
  text(ctx, 'Score = ' + s.perGear + '×gears + ' + s.perExploredCell + '×explored − steps + ' + s.perSecondLeft + '×sec left',
    x + 16, 564, 13.5, C.soft, 700);
  text(ctx, 'WASD / arrows move · click a neighbour cell · Space wait for gates',
    x + 16, 588, 13.5, C.soft, 700);
  text(ctx, 'P pause · R restart garden · M ' + (view.muted ? 'unmute' : 'mute'),
    x + 16, 610, 13.5, C.soft, 700);
}

function statBox(ctx, x, y, w, label, value, color) {
  roundRect(ctx, x, y, w, 68, 12);
  ctx.fillStyle = '#fffdf4'; ctx.fill();
  ctx.strokeStyle = '#e2d3a8'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, x + w / 2, y + 18, 13, C.soft, 900, 'center');
  text(ctx, value, x + w / 2, y + 46, 30, color, 900, 'center');
}

function drawMinimap(ctx, run, x, y) {
  const g = run.garden;
  text(ctx, 'GARDEN MAP — fills as you explore  (' + run.explored.size + '/' + (g.cols * g.rows) + ' cells)',
    x, y - 8, 14, C.soft, 900);
  const cw = 404 / g.cols, ch = 188 / g.rows;
  roundRect(ctx, x - 4, y + 4, 412, 196, 10);
  ctx.fillStyle = '#e9dfc2'; ctx.fill();
  for (let cy = 0; cy < g.rows; cy++) for (let cx = 0; cx < g.cols; cx++) {
    const explored = run.explored.has(cx + ',' + cy);
    ctx.fillStyle = explored ? '#8fce96' : '#d8cba4';
    ctx.fillRect(x + cx * cw + 0.5, y + 8 + cy * ch + 0.5, cw - 1, ch - 1);
  }
  // Exit + uncollected gears are marked; the player is a teal dot.
  ctx.fillStyle = C.red;
  ctx.fillRect(x + g.exit.x * cw + 2, y + 8 + g.exit.y * ch + 2, cw - 4, ch - 4);
  text(ctx, 'EXIT', x + g.exit.x * cw + cw / 2, y + 8 + g.exit.y * ch + ch / 2, 9, '#ffffff', 900, 'center');
  g.gears.forEach((gear, i) => {
    if (run.gearsHeld.has(i)) return;
    drawGear(ctx, x + gear.x * cw + cw / 2, y + 8 + gear.y * ch + ch / 2, 6, 0.3, false);
  });
  const px = x + run.player.x * cw + cw / 2, py = y + 8 + run.player.y * ch + ch / 2;
  ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2);
  ctx.fillStyle = C.teal; ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
}

function drawMenu(ctx, run, view) {
  // Gameplay-first cover: a banner over the top of the live garden — the
  // maze, gates, gears, exit and hero all stay visible behind it.
  ctx.fillStyle = 'rgba(46,42,30,0.14)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  roundRect(ctx, 56, 128, 676, 156, 24);
  ctx.fillStyle = 'rgba(255,248,231,0.97)'; ctx.fill();
  ctx.strokeStyle = C.brassDark; ctx.lineWidth = 3; ctx.stroke();
  drawGear(ctx, 112, 206, 30, 0.4, true);
  text(ctx, 'GEARGARDEN ESCAPE', 164, 174, 33, C.ink, 900);
  text(ctx, 'Every 4 steps the brass gates rotate 90°.', 164, 212, 17, C.soft, 700);
  text(ctx, 'Grab 3 gears, escape before the clock runs out!', 164, 238, 17, C.soft, 700);
  view.playButton = { x: 548, y: 176, w: 156, h: 60 };
  pill(ctx, view.playButton.x, view.playButton.y, view.playButton.w, view.playButton.h, C.teal);
  text(ctx, '▶ PLAY', 626, 207, 26, '#ffffff', 900, 'center');
  void run;
}

function drawOverlayCard(ctx, title, body, view) {
  ctx.fillStyle = 'rgba(46,42,30,0.35)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  roundRect(ctx, 390, 260, 500, 200, 20);
  ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = C.brassDark; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, title, 640, 320, 40, C.ink, 900, 'center');
  text(ctx, body, 640, 372, 17, C.soft, 700, 'center');
  view.resumeButton = { x: 530, y: 398, w: 220, h: 48 };
  pill(ctx, view.resumeButton.x, view.resumeButton.y, view.resumeButton.w, view.resumeButton.h, C.teal);
  text(ctx, '▶ RESUME', 640, 423, 20, '#ffffff', 900, 'center');
}

function drawEndCard(ctx, run, won, view) {
  ctx.fillStyle = 'rgba(46,42,30,0.35)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  roundRect(ctx, 330, 140, 620, 440, 24);
  ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = won ? C.teal : C.red; ctx.lineWidth = 4; ctx.stroke();
  const title = run.phase === 'escaped' ? 'YOU ESCAPED THE GEARGARDEN!'
    : won ? 'GARDEN ESCAPED!' : 'THE CLOCK RAN OUT';
  text(ctx, title, 640, 196, 34, C.ink, 900, 'center');
  text(ctx, run.garden.name, 640, 234, 18, C.soft, 800, 'center');
  const s = CONFIG.score;
  const secondsLeft = Math.max(0, Math.floor(run.secondsLeft));
  const rows = [
    ['Gears  ' + run.gearsHeld.size + ' × ' + s.perGear, s.perGear * run.gearsHeld.size],
    ['Explored  ' + run.explored.size + ' cells × ' + s.perExploredCell, s.perExploredCell * run.explored.size],
    ['Steps  ' + run.steps + ' × ' + s.perStep, s.perStep * run.steps],
    ['Time bonus  ' + (won ? secondsLeft + 's × ' + s.perSecondLeft : 'no escape, no bonus'),
      won ? s.perSecondLeft * secondsLeft : 0],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 420, 286 + i * 40, 19, C.ink, 700);
    text(ctx, (value > 0 ? '+' : '') + value, 860, 286 + i * 40, 19, value < 0 ? C.red : C.teal, 900, 'right');
  });
  ctx.strokeStyle = '#e2d3a8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(420, 446); ctx.lineTo(860, 446); ctx.stroke();
  text(ctx, 'Garden score', 420, 472, 20, C.ink, 900);
  text(ctx, String(gardenScore(run, won)), 860, 472, 24, C.brassDark, 900, 'right');
  text(ctx, 'Total score', 420, 504, 20, C.ink, 900);
  text(ctx, String(totalScore(run)), 860, 504, 24, C.brassDark, 900, 'right');
  view.nextButton = { x: 500, y: 528, w: 280, h: 56 };
  pill(ctx, view.nextButton.x, view.nextButton.y, view.nextButton.w, view.nextButton.h, C.teal);
  const label = run.phase === 'escaped' ? '▶ PLAY AGAIN'
    : won ? '▶ NEXT GARDEN' : 'TRY AGAIN';
  text(ctx, label, 640, 557, 22, '#ffffff', 900, 'center');
}
