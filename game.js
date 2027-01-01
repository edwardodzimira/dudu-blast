"use strict";
/* Dudu Blast — Block Blast espacial (8x8, 3 peças, limpa linhas/colunas) */

const SIZE = 8;
const boardEl = document.getElementById("board");
const trayEl = document.getElementById("tray");
const fxEl = document.getElementById("fx");
const toastEl = document.getElementById("toast");
const dragLayer = document.getElementById("dragLayer");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const comboEl = document.getElementById("combo");
const comboCard = document.getElementById("comboCard");
const rankEl = document.getElementById("rank");
const hintEl = document.getElementById("hint");

const PALETTE = ["#22d3ee", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#f97316"];

/* Peças: matrizes de 0/1, com peso de sorteio */
const SHAPES = [
  { w: 3, m: [[1]] },
  { w: 5, m: [[1, 1]] },
  { w: 5, m: [[1], [1]] },
  { w: 5, m: [[1, 1, 1]] },
  { w: 5, m: [[1], [1], [1]] },
  { w: 4, m: [[1, 1, 1, 1]] },
  { w: 4, m: [[1], [1], [1], [1]] },
  { w: 2, m: [[1, 1, 1, 1, 1]] },
  { w: 2, m: [[1], [1], [1], [1], [1]] },
  { w: 6, m: [[1, 1], [1, 1]] },
  { w: 3, m: [[1, 1, 1], [1, 1, 1], [1, 1, 1]] },
  { w: 4, m: [[1, 0], [1, 1]] },
  { w: 4, m: [[0, 1], [1, 1]] },
  { w: 4, m: [[1, 1], [1, 0]] },
  { w: 4, m: [[1, 1], [0, 1]] },
  { w: 4, m: [[1, 0, 0], [1, 0, 0], [1, 1, 1]] },
  { w: 4, m: [[0, 0, 1], [0, 0, 1], [1, 1, 1]] },
  { w: 4, m: [[1, 1, 1], [1, 0, 0], [1, 0, 0]] },
  { w: 4, m: [[1, 1, 1], [0, 0, 1], [0, 0, 1]] },
  { w: 4, m: [[1, 1, 1], [0, 1, 0]] },
  { w: 4, m: [[0, 1, 0], [1, 1, 1]] },
  { w: 4, m: [[1, 0], [1, 1], [1, 0]] },
  { w: 4, m: [[0, 1], [1, 1], [0, 1]] },
  { w: 3, m: [[1, 1, 0], [0, 1, 1]] },
  { w: 3, m: [[0, 1, 1], [1, 1, 0]] },
  { w: 3, m: [[1, 0], [1, 1], [0, 1]] },
  { w: 3, m: [[0, 1], [1, 1], [1, 0]] },
  { w: 3, m: [[1, 1, 1], [1, 0, 0]] },
  { w: 3, m: [[1, 1, 1], [0, 0, 1]] },
  { w: 3, m: [[1, 0, 0], [1, 1, 1]] },
  { w: 3, m: [[0, 0, 1], [1, 1, 1]] },
  { w: 2, m: [[1, 1, 1], [1, 1, 1]] },
  { w: 2, m: [[1, 1], [1, 1], [1, 1]] },
  { w: 2, m: [[0, 1, 0], [1, 1, 1], [0, 1, 0]] },
];

let board, tray, score, best, streak, gameOver, busy;
best = Number(localStorage.getItem("dudu-blast-best") || localStorage.getItem("nebula-blast-best") || 0);
let soundOn = (localStorage.getItem("dudu-blast-sound") || localStorage.getItem("nebula-blast-sound")) !== "off";

/* ---------------- áudio (WebAudio, sem arquivos) ---------------- */
let audioCtx = null;
function beep(freq, dur = 0.09, type = "sine", vol = 0.12, when = 0) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (e) { /* sem som, sem problema */ }
}
const sfx = {
  pick: () => beep(520, 0.06, "sine", 0.06),
  place: () => { beep(340, 0.08, "triangle", 0.14); beep(510, 0.1, "triangle", 0.1, 0.05); },
  invalid: () => beep(150, 0.12, "sawtooth", 0.05),
  clear: (lines) => [523, 659, 784, 1047, 1319].slice(0, 2 + lines).forEach((f, i) => beep(f, 0.16, "triangle", 0.14, i * 0.07)),
  over: () => [392, 330, 262, 196].forEach((f, i) => beep(f, 0.28, "triangle", 0.13, i * 0.18)),
};
function buzz(ms) { if (navigator.vibrate) navigator.vibrate(ms); }

/* ---------------- estado / peças ---------------- */
function randomPiece() {
  const total = SHAPES.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * total;
  let shape = SHAPES[0];
  for (const s of SHAPES) { r -= s.w; if (r <= 0) { shape = s; break; } }
  const cells = [];
  shape.m.forEach((row, y) => row.forEach((v, x) => { if (v) cells.push([x, y]); }));
  return {
    cells,
    w: shape.m[0].length,
    h: shape.m.length,
    color: Math.floor(Math.random() * PALETTE.length),
    used: false,
  };
}

function newGame() {
  board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  score = 0; streak = 0; gameOver = false; busy = false;
  tray = [randomPiece(), randomPiece(), randomPiece()];
  document.getElementById("gameOver").classList.add("hidden");
  hintEl.textContent = "Arraste uma peça pro tabuleiro 👆 Complete linhas ou colunas pra explodir!";
  renderAll(true);
}

function canPlace(piece, gx, gy, grid = board) {
  return piece.cells.every(([x, y]) => {
    const bx = gx + x, by = gy + y;
    return bx >= 0 && bx < SIZE && by >= 0 && by < SIZE && grid[by][bx] === null;
  });
}
function fitsAnywhere(piece) {
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      if (canPlace(piece, x, y)) return true;
  return false;
}
function linesIfPlaced(piece, gx, gy) {
  const grid = board.map((row) => row.slice());
  piece.cells.forEach(([x, y]) => { grid[gy + y][gx + x] = piece.color; });
  const rows = [], cols = [];
  for (let i = 0; i < SIZE; i++) {
    if (grid[i].every((c) => c !== null)) rows.push(i);
    if (grid.every((row) => row[i] !== null)) cols.push(i);
  }
  return { rows, cols };
}

/* ---------------- render ---------------- */
const cellEls = [];
function buildBoard() {
  boardEl.innerHTML = ""; cellEls.length = 0;
  for (let y = 0; y < SIZE; y++) {
    cellEls.push([]);
    for (let x = 0; x < SIZE; x++) {
      const d = document.createElement("div");
      d.className = "cell"; d.setAttribute("role", "gridcell");
      boardEl.appendChild(d); cellEls[y].push(d);
    }
  }
}
function paintCell(x, y) {
  const el = cellEls[y][x], v = board[y][x];
  el.className = "cell" + (v === null ? "" : ` filled c${v}`);
}
function renderBoard() { for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) paintCell(x, y); }

function pieceEl(piece, cellPx, gapPx) {
  const el = document.createElement("div");
  el.style.gridTemplateColumns = `repeat(${piece.w}, ${cellPx}px)`;
  el.style.gap = gapPx + "px";
  const set = new Set(piece.cells.map(([x, y]) => x + "," + y));
  for (let y = 0; y < piece.h; y++)
    for (let x = 0; x < piece.w; x++) {
      const b = document.createElement("div");
      if (set.has(x + "," + y)) {
        b.className = `block c${piece.color}`;
        b.style.width = b.style.height = cellPx + "px";
      } else {
        b.className = "empty";
        b.style.width = b.style.height = cellPx + "px";
      }
      el.appendChild(b);
    }
  return el;
}

function renderTray(spawn = false) {
  trayEl.innerHTML = "";
  tray.forEach((piece, i) => {
    const slot = document.createElement("div");
    slot.className = "piece-slot";
    if (!piece.used) {
      const el = pieceEl(piece, 21, 3);
      el.classList.add("piece");
      if (spawn) el.classList.add("spawn");
      if (!gameOver && !fitsAnywhere(piece)) el.classList.add("dead");
      el.dataset.index = i;
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", "Peça " + (i + 1) + " — arraste para o tabuleiro");
      el.addEventListener("pointerdown", (e) => startDrag(e, i, el));
      slot.appendChild(el);
    }
    trayEl.appendChild(slot);
  });
}

function rankFor(s) {
  if (s >= 2500) return "👑 Lenda Galáctica";
  if (s >= 1500) return "🌌 Comandante da Frota";
  if (s >= 900) return "🛸 Capitão Estelar";
  if (s >= 450) return "🚀 Piloto Orbital";
  if (s >= 150) return "☄️ Explorador";
  return "Cadete Espacial";
}
function renderScore(pop = false) {
  scoreEl.textContent = score.toLocaleString("pt-BR");
  bestEl.textContent = Math.max(best, score).toLocaleString("pt-BR");
  comboEl.textContent = "x" + streak;
  comboCard.classList.toggle("hot", streak >= 2);
  rankEl.textContent = rankFor(score);
  if (pop) { scoreEl.classList.remove("score-pop"); void scoreEl.offsetWidth; scoreEl.classList.add("score-pop"); }
}
function renderAll(spawn = false) { renderBoard(); renderTray(spawn); renderScore(); }

/* ---------------- arrastar e soltar ---------------- */
let drag = null;

function boardMetrics() {
  const rect = boardEl.getBoundingClientRect();
  const pad = 10, gap = 5;
  const cell = (rect.width - pad * 2 - gap * (SIZE - 1)) / SIZE;
  return { rect, pad, gap, cell, step: cell + gap };
}

function startDrag(e, index, srcEl) {
  if (gameOver || busy || drag) return;
  e.preventDefault();
  const piece = tray[index];
  const { cell, gap } = boardMetrics();
  const el = pieceEl(piece, cell, gap);
  el.classList.add("drag-piece");
  dragLayer.appendChild(el);
  srcEl.classList.add("dragging-src");
  drag = { index, piece, el, srcEl, gx: null, gy: null, valid: false, pointerId: e.pointerId };
  sfx.pick(); buzz(8);
  moveDrag(e);
  window.addEventListener("pointermove", moveDrag, { passive: false });
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
}

function moveDrag(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  e.preventDefault();
  const { rect, pad, cell, step } = boardMetrics();
  const lift = e.pointerType === "touch" ? cell * 1.6 : cell * 0.4;
  const w = drag.piece.w * step - (step - cell);
  const h = drag.piece.h * step - (step - cell);
  const left = e.clientX - w / 2;
  const top = e.clientY - h / 2 - lift;
  drag.el.style.left = left + "px";
  drag.el.style.top = top + "px";

  const gx = Math.round((left - rect.left - pad) / step);
  const gy = Math.round((top - rect.top - pad) / step);
  drag.gx = gx; drag.gy = gy;
  drag.valid = canPlace(drag.piece, gx, gy);
  drag.el.classList.toggle("invalid", !drag.valid);
  paintGhost();
}

function paintGhost() {
  renderBoard();
  if (!drag || !drag.valid) return;
  const { piece, gx, gy } = drag;
  const { rows, cols } = linesIfPlaced(piece, gx, gy);
  const clearing = new Set();
  rows.forEach((y) => { for (let x = 0; x < SIZE; x++) clearing.add(x + "," + y); });
  cols.forEach((x) => { for (let y = 0; y < SIZE; y++) clearing.add(x + "," + y); });
  clearing.forEach((key) => {
    const [x, y] = key.split(",").map(Number);
    if (board[y][x] !== null) cellEls[y][x].classList.add("will-clear");
  });
  piece.cells.forEach(([x, y]) => {
    const el = cellEls[gy + y][gx + x];
    el.className = `cell filled ghost c${piece.color}` + (clearing.has((gx + x) + "," + (gy + y)) ? " will-clear" : "");
  });
}

function endDrag(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  window.removeEventListener("pointermove", moveDrag);
  window.removeEventListener("pointerup", endDrag);
  window.removeEventListener("pointercancel", endDrag);
  const { piece, index, gx, gy, valid, el, srcEl } = drag;
  drag = null;
  el.remove();
  srcEl.classList.remove("dragging-src");
  if (valid) placePiece(piece, index, gx, gy);
  else { renderBoard(); if (e.type === "pointerup") sfx.invalid(); }
}

/* ---------------- jogar a peça ---------------- */
const PRAISE = ["BOA! ✨", "EXPLODIU! 💥", "SUPERNOVA! 🌟", "GALÁCTICO! 🌌", "ABSURDO! ☄️", "LENDÁRIO! 👑"];
let toastTimer = null;
function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 950);
}

function burst(x, y, color) {
  const { rect, pad, cell, step } = boardMetrics();
  const wrapRect = fxEl.getBoundingClientRect();
  const cx = rect.left - wrapRect.left + pad + x * step + cell / 2;
  const cy = rect.top - wrapRect.top + pad + y * step + cell / 2;
  for (let i = 0; i < 7; i++) {
    const p = document.createElement("div");
    p.className = "particle";
    const size = 4 + Math.random() * 6;
    p.style.cssText = `left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;background:${color};box-shadow:0 0 10px ${color}`;
    fxEl.appendChild(p);
    const ang = Math.random() * Math.PI * 2, dist = 34 + Math.random() * 62;
    p.animate(
      [{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
       { transform: `translate(${Math.cos(ang) * dist - size / 2}px, ${Math.sin(ang) * dist - size / 2}px) scale(0)`, opacity: 0 }],
      { duration: 520 + Math.random() * 320, easing: "cubic-bezier(.1,.8,.3,1)" }
    ).onfinish = () => p.remove();
  }
}

function floatScore(points, gx, gy) {
  const { rect, pad, cell, step } = boardMetrics();
  const wrapRect = fxEl.getBoundingClientRect();
  const el = document.createElement("div");
  el.className = "score-float";
  el.textContent = "+" + points;
  el.style.left = (rect.left - wrapRect.left + pad + gx * step + cell / 2) + "px";
  el.style.top = (rect.top - wrapRect.top + pad + gy * step) + "px";
  fxEl.appendChild(el);
  setTimeout(() => el.remove(), 1050);
}

function placePiece(piece, index, gx, gy) {
  busy = true;
  piece.used = true;
  piece.cells.forEach(([x, y]) => { board[gy + y][gx + x] = piece.color; });
  renderBoard();
  piece.cells.forEach(([x, y]) => cellEls[gy + y][gx + x].classList.add("just-placed"));
  renderTray();
  sfx.place(); buzz(18);

  const { rows, cols } = linesIfPlacedOnBoard();
  const lines = rows.length + cols.length;
  let points = piece.cells.length;

  if (lines > 0) {
    streak += 1;
    const linePoints = lines * 10 + (lines - 1) * 20;
    points += linePoints + (streak - 1) * 10;
    score += points;
    renderScore(true);
    floatScore(points, gx + piece.w / 2 - 0.5, gy);
    showToast(lines >= 3 ? PRAISE[5] : lines === 2 ? PRAISE[2] : streak >= 3 ? PRAISE[3] : PRAISE[Math.floor(Math.random() * 2)]);
    sfx.clear(lines); buzz([30, 40, 60]);

    const toClear = new Set();
    rows.forEach((y) => { for (let x = 0; x < SIZE; x++) toClear.add(x + "," + y); });
    cols.forEach((x) => { for (let y = 0; y < SIZE; y++) toClear.add(x + "," + y); });
    toClear.forEach((key) => {
      const [x, y] = key.split(",").map(Number);
      cellEls[y][x].classList.add("clearing");
      burst(x, y, PALETTE[board[y][x]]);
    });
    setTimeout(() => {
      toClear.forEach((key) => { const [x, y] = key.split(",").map(Number); board[y][x] = null; });
      renderBoard();
      afterMove();
    }, 390);
  } else {
    streak = 0;
    score += points;
    renderScore(true);
    afterMove();
  }
}

function linesIfPlacedOnBoard() {
  const rows = [], cols = [];
  for (let i = 0; i < SIZE; i++) {
    if (board[i].every((c) => c !== null)) rows.push(i);
    if (board.every((row) => row[i] !== null)) cols.push(i);
  }
  return { rows, cols };
}

function afterMove() {
  if (tray.every((p) => p.used)) {
    tray = [randomPiece(), randomPiece(), randomPiece()];
    renderTray(true);
  } else {
    renderTray();
  }
  renderScore();
  busy = false;

  const alive = tray.some((p) => !p.used && fitsAnywhere(p));
  if (!alive) {
    gameOver = true;
    const isRecord = score > best;
    if (isRecord) { best = score; localStorage.setItem("dudu-blast-best", String(best)); }
    renderScore(); renderTray();
    sfx.over(); buzz([80, 60, 120]);
    document.getElementById("finalScore").textContent = score.toLocaleString("pt-BR");
    document.getElementById("finalBest").textContent = best.toLocaleString("pt-BR");
    document.getElementById("newRecord").classList.toggle("hidden", !isRecord);
    setTimeout(() => document.getElementById("gameOver").classList.remove("hidden"), 650);
  }
}

/* ---------------- controles ---------------- */
const soundBtn = document.getElementById("soundBtn");
function paintSound() { soundBtn.textContent = soundOn ? "🔊" : "🔇"; }
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  localStorage.setItem("dudu-blast-sound", soundOn ? "on" : "off");
  paintSound(); if (soundOn) sfx.pick();
});
document.getElementById("restartBtn").addEventListener("click", () => { sfx.pick(); newGame(); });
document.getElementById("againBtn").addEventListener("click", () => { sfx.pick(); newGame(); });
window.addEventListener("resize", () => { if (!drag) renderBoard(); });

/* ---------------- estrelas ---------------- */
(function stars() {
  const canvas = document.getElementById("stars");
  const ctx = canvas.getContext("2d");
  let starsArr = [], shooting = null;
  function resize() {
    canvas.width = innerWidth; canvas.height = innerHeight;
    starsArr = Array.from({ length: Math.min(220, innerWidth / 5) }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: Math.random() * 1.6 + 0.3, p: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.4,
    }));
  }
  resize(); addEventListener("resize", resize);
  (function tick(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const st of starsArr) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 * st.s + st.p));
      ctx.globalAlpha = a; ctx.fillStyle = "#e0e7ff";
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!shooting && Math.random() < 0.003) {
      shooting = { x: Math.random() * canvas.width * 0.7 + canvas.width * 0.2, y: Math.random() * canvas.height * 0.3, life: 1 };
    }
    if (shooting) {
      const grad = ctx.createLinearGradient(shooting.x, shooting.y, shooting.x - 110, shooting.y + 55);
      grad.addColorStop(0, "rgba(255,255,255,.95)"); grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = grad; ctx.lineWidth = 2.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(shooting.x, shooting.y); ctx.lineTo(shooting.x - 110, shooting.y + 55); ctx.stroke();
      shooting.x += 11; shooting.y += 5.5; shooting.life -= 0.02;
      if (shooting.life <= 0) shooting = null;
    }
    requestAnimationFrame(tick);
  })(0);
})();

buildBoard();
paintSound();
newGame();
