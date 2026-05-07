'use strict';

// ============================================================
// CONSTANTS
// ============================================================
const ROWS       = 6;
const COLS       = 7;
const WIN_LENGTH = 4;

// Win-check direction vectors (each paired with its opposite)
const DIRECTIONS = [
  { dr: 0,  dc: 1  },  // horizontal →
  { dr: 1,  dc: 0  },  // vertical   ↓
  { dr: 1,  dc: 1  },  // diagonal   ↘
  { dr: 1,  dc: -1 },  // diagonal   ↙
];

// ============================================================
// STATE
// ============================================================
let board;           // board[row][col]: 0=empty, 1=P1(red), 2=P2(yellow)
let currentPlayer;   // 1 or 2
let gameOver;
let scores;          // [p1, p2] — persists across restarts within a tab session
let moveCount;       // 0–42
let winningCells;    // [{row, col}, ...] — the four (or more) winning cells

// ============================================================
// DOM HELPERS
// ============================================================

/** Returns the .disc element inside a given cell */
function getDiscEl(row, col) {
  return document.querySelector(
    `.column[data-col="${col}"] .cell[data-row="${row}"] .disc`
  );
}

/** Returns the .cell element for a given position */
function getCellEl(row, col) {
  return document.querySelector(
    `.column[data-col="${col}"] .cell[data-row="${row}"]`
  );
}

/** Returns the .column element for a given column index */
function getColumnEl(col) {
  return document.querySelector(`.column[data-col="${col}"]`);
}

// ============================================================
// INITIALIZATION
// ============================================================

/**
 * Start (or restart) the game.
 * @param {boolean} preserveScores  Keep existing scores if true (restart button).
 */
function initGame(preserveScores = false) {
  board         = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  currentPlayer = 1;
  gameOver      = false;
  moveCount     = 0;
  winningCells  = [];

  if (!preserveScores) {
    scores = [0, 0];
  }

  renderBoard();
  updateScoreDisplay();
  updateStatus();
}

// ============================================================
// RENDERING
// ============================================================

/** Build (or rebuild) the entire board DOM and re-attach events. */
function renderBoard() {
  const boardEl = document.getElementById('board');
  boardEl.innerHTML = '';

  for (let col = 0; col < COLS; col++) {
    const colEl = document.createElement('div');
    colEl.className = 'column';
    colEl.dataset.col = col;

    for (let row = 0; row < ROWS; row++) {
      const cellEl = document.createElement('div');
      cellEl.className = 'cell';
      cellEl.dataset.row = row;
      cellEl.dataset.col = col;

      const discEl = document.createElement('div');
      discEl.className = 'disc';
      cellEl.appendChild(discEl);
      colEl.appendChild(cellEl);
    }

    // Events
    colEl.addEventListener('click',      () => handleColumnClick(col));
    colEl.addEventListener('mouseenter', () => handleColumnHover(col, true));
    colEl.addEventListener('mouseleave', () => handleColumnHover(col, false));

    boardEl.appendChild(colEl);
  }
}

/** Update the score numbers shown in the score panel. */
function updateScoreDisplay() {
  document.getElementById('p1-score').textContent = scores[0];
  document.getElementById('p2-score').textContent = scores[1];
}

/**
 * Update the status bar and the active-player indicator in the score panel.
 * @param {string|null} message  Override message (for win/draw). If null, shows turn info.
 */
function updateStatus(message = null) {
  const discEl   = document.getElementById('status-disc');
  const textEl   = document.getElementById('status-text');
  const scoreP1  = document.getElementById('score-p1');
  const scoreP2  = document.getElementById('score-p2');

  scoreP1.classList.toggle('active', currentPlayer === 1 && !gameOver);
  scoreP2.classList.toggle('active', currentPlayer === 2 && !gameOver);

  if (message) {
    // Win or draw — clear the disc indicator, show only the message
    discEl.style.background = 'transparent';
    discEl.style.boxShadow  = 'none';
    textEl.textContent = message;
    return;
  }

  // Normal turn indicator
  const color = currentPlayer === 1 ? 'var(--disc-red)' : 'var(--disc-yellow)';
  discEl.style.background = color;
  discEl.style.boxShadow  = `0 0 8px ${color}`;
  textEl.textContent = `Player ${currentPlayer}'s turn`;
}

// ============================================================
// GAME LOGIC
// ============================================================

/**
 * Handle a click on a column.
 * Entry point for all player input.
 */
function handleColumnClick(col) {
  if (gameOver) return;

  const row = getLowestEmptyRow(col);

  if (row === -1) {
    // Column is full — shake it as feedback
    shakeColumn(col);
    return;
  }

  placeDisc(row, col);

  const win = checkWin(row, col);
  if (win) {
    handleWin(win);
    return;
  }

  if (checkDraw()) {
    handleDraw();
    return;
  }

  switchPlayer();
}

/**
 * Find the lowest empty row in a column (gravity).
 * @returns {number}  Row index, or -1 if the column is full.
 */
function getLowestEmptyRow(col) {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (board[row][col] === 0) return row;
  }
  return -1;
}

/**
 * Place a disc at (row, col): update state and animate the DOM.
 */
function placeDisc(row, col) {
  board[row][col] = currentPlayer;
  moveCount++;

  const discEl    = getDiscEl(row, col);
  const colorClass = currentPlayer === 1 ? 'red' : 'yellow';

  // Add the color class first (disc is still off-screen via translateY)
  discEl.classList.add(colorClass);

  // Force a reflow so the browser registers the starting transform,
  // then add .dropped in the next frame to trigger the CSS transition.
  discEl.getBoundingClientRect();
  requestAnimationFrame(() => {
    discEl.classList.add('dropped');
  });
}

/**
 * Check for a win starting from the last placed disc.
 * @returns {Array|null}  Array of {row, col} for winning cells, or null.
 */
function checkWin(row, col) {
  const player = board[row][col];

  for (const { dr, dc } of DIRECTIONS) {
    const line = [{ row, col }];

    // Walk in the positive direction
    for (let step = 1; step < WIN_LENGTH * 2; step++) {
      const r = row + dr * step;
      const c = col + dc * step;
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) break;
      if (board[r][c] !== player) break;
      line.push({ row: r, col: c });
    }

    // Walk in the negative direction
    for (let step = 1; step < WIN_LENGTH * 2; step++) {
      const r = row - dr * step;
      const c = col - dc * step;
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) break;
      if (board[r][c] !== player) break;
      line.push({ row: r, col: c });
    }

    if (line.length >= WIN_LENGTH) return line;
  }

  return null;
}

/** Returns true if the board is completely full (draw). */
function checkDraw() {
  return moveCount >= ROWS * COLS;
}

/** Handle a winning move. */
function handleWin(cells) {
  gameOver     = true;
  winningCells = cells;

  scores[currentPlayer - 1]++;
  updateScoreDisplay();

  // Highlight winning cells
  cells.forEach(({ row, col }) => {
    getCellEl(row, col).classList.add('winning');
  });

  // Small delay before showing the win message so the animation starts first
  setTimeout(() => {
    updateStatus(`Player ${currentPlayer} wins! 🎉`);
  }, 120);
}

/** Handle a draw. */
function handleDraw() {
  gameOver = true;
  updateStatus("It's a draw! 🤝");
}

/** Switch the current player and update the UI. */
function switchPlayer() {
  currentPlayer = currentPlayer === 1 ? 2 : 1;
  updateStatus();
}

// ============================================================
// HOVER & SHAKE
// ============================================================

function handleColumnHover(col, isEntering) {
  if (gameOver) return;
  const colEl = getColumnEl(col);
  colEl.classList.toggle('hovered', isEntering);
}

function shakeColumn(col) {
  const colEl = getColumnEl(col);
  colEl.classList.add('shake');
  colEl.addEventListener('animationend', () => {
    colEl.classList.remove('shake');
  }, { once: true });
}

// ============================================================
// BOOTSTRAP
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  scores = [0, 0];  // initialise here so initGame(preserveScores=true) can safely reuse it

  document.getElementById('restart-btn').addEventListener('click', () => {
    initGame(true);  // preserve scores on manual restart
  });

  initGame(false);   // fresh start on page load
});
