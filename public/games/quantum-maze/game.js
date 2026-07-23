// Initialize CoopSDK
const sdk = new CoopSDK();

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');

// Game State variables
let localId = null;
let players = [];
let isLeader = false;
let myRole = ''; // 'red' (Specter A), 'blue' (Specter B), or 'both' (solo debug)
let score = 1000;
let winner = false;
let startTime = Date.now();
let playerIndex = -1;

// 10x10 Maze Grid layout
// 0 = path, 1 = Common wall, 2 = Blue wall (visible to Red Specter), 3 = Red wall (visible to Blue Specter)
const grid = [
  [0, 0, 0, 1, 0, 0, 0, 2, 0, 0],
  [1, 1, 0, 1, 0, 3, 0, 2, 0, 1],
  [0, 0, 0, 0, 0, 3, 0, 0, 0, 1],
  [0, 1, 1, 1, 1, 1, 1, 1, 0, 1],
  [0, 0, 0, 2, 0, 0, 0, 1, 0, 0],
  [1, 1, 0, 2, 0, 3, 0, 1, 1, 0],
  [0, 0, 0, 0, 0, 3, 0, 0, 1, 0],
  [0, 1, 1, 1, 1, 1, 1, 0, 1, 0],
  [0, 2, 0, 0, 0, 3, 0, 0, 0, 0],
  [0, 2, 0, 1, 0, 3, 0, 1, 1, 0]
];

// Orb physics state
let orb = {
  x: 30,
  y: 30,
  vx: 0,
  vy: 0
};

// Target state for non-leader interpolation
let targetOrb = {
  x: 30,
  y: 30,
  vx: 0,
  vy: 0
};

// Key input aggregation
const inputs = {};

// Handle INIT_SESSION
sdk.init((payload) => {
  const data = payload || {};
  localId = data.local_id || '';
  players = data.players || [];
  isLeader = !!data.is_leader;

  console.log("Session Initialized:", { localId, players, isLeader });

  // Update lobby leader status text in UI
  const leaderStatusEl = document.getElementById('leader-status');
  if (leaderStatusEl) {
    leaderStatusEl.innerText = isLeader ? 'Да (Лидер)' : 'Нет';
  }

  // Determine Role based on localId index in players array
  // even index -> Specter A / Red (Sees Blue walls)
  // odd index -> Specter B / Blue (Sees Red walls)
  playerIndex = players.findIndex(p => p.id === localId);
  
  const roleEl = document.getElementById('status-role');
  const instructionsEl = document.getElementById('instructions');

  if (players.length <= 1 || playerIndex === -1) {
    // Single player / standalone mode
    myRole = 'red';
    if (roleEl) {
      roleEl.innerText = "Игрок A (Красный спектр - видит СИНИЕ стены)";
      roleEl.className = "role-red";
    }
    if (instructionsEl) {
      instructionsEl.innerText = "Проведите сферу до портала! Нажмите Пробел для смены спектра.";
    }
  } else if (playerIndex % 2 === 0) {
    myRole = 'red';
    if (roleEl) {
      roleEl.innerText = "Игрок A (Красный спектр - видит СИНИЕ стены)";
      roleEl.className = "role-red";
    }
    if (instructionsEl) {
      instructionsEl.innerText = "Вы видите СИНИЕ стены. Направляйте напарника голосом/чатом!";
    }
  } else {
    myRole = 'blue';
    if (roleEl) {
      roleEl.innerText = "Игрок B (Синий спектр - видит КРАСНЫЕ стены)";
      roleEl.className = "role-blue";
    }
    if (instructionsEl) {
      instructionsEl.innerText = "Вы видите КРАСНЫЕ стены. Направляйте напарника голосом/чатом!";
    }
  }

  // Initialize start time
  startTime = Date.now();
});

// Listen to PEER_ACTION
sdk.on('PEER_ACTION', (payload) => {
  if (!payload) return;
  const senderId = payload.sender_id;
  const actionType = payload.action_type || payload.action;
  const data = payload.data || payload;

  if (actionType === 'move' && data) {
    inputs[senderId] = { dx: data.dx, dy: data.dy };
  }
});

// Listen to NETWORK_STATE
sdk.on('NETWORK_STATE', (payload) => {
  if (isLeader) return; // Leader state is authoritative, no local corrections

  const state = payload.state || {};
  if (state.orb) {
    targetOrb.x = state.orb.x;
    targetOrb.y = state.orb.y;
    targetOrb.vx = state.orb.vx;
    targetOrb.vy = state.orb.vy;

    // Hard correction if too far out of sync
    const distChange = Math.hypot(orb.x - targetOrb.x, orb.y - targetOrb.y);
    if (distChange > 60) {
      orb.x = targetOrb.x;
      orb.y = targetOrb.y;
    }
  }

  if (state.score !== undefined) {
    score = state.score;
    if (scoreEl) scoreEl.innerText = score;
  }

  if (state.winner !== undefined) {
    winner = state.winner;
  }
});

// Keyboard Input Event Listeners
const keys = {};

window.addEventListener('keydown', (e) => {
  // Allow toggling view in solo / dev testing mode
  if (e.code === 'Space' && (players.length <= 1 || playerIndex === -1)) {
    e.preventDefault();
    if (myRole === 'red') myRole = 'blue';
    else if (myRole === 'blue') myRole = 'both';
    else myRole = 'red';

    const roleEl = document.getElementById('status-role');
    if (roleEl) {
      if (myRole === 'red') {
        roleEl.innerText = "Соло-тест: Красный спектр (Видит СИНИЕ стены)";
        roleEl.className = "role-red";
      } else if (myRole === 'blue') {
        roleEl.innerText = "Соло-тест: Синий спектр (Видит КРАСНЫЕ стены)";
        roleEl.className = "role-blue";
      } else {
        roleEl.innerText = "Соло-тест: Полный спектр (Видит ВСЕ стены)";
        roleEl.className = "role-loading";
      }
    }
    return;
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(e.code)) {
    e.preventDefault();
  }
  if (!keys[e.code]) {
    keys[e.code] = true;
    handleKeyChange();
  }
});

window.addEventListener('keyup', (e) => {
  if (keys[e.code]) {
    keys[e.code] = false;
    handleKeyChange();
  }
});

// Mobile D-Pad Touch Controls Setup
function setupMobileControls() {
  const btnUp = document.getElementById('btn-up');
  const btnDown = document.getElementById('btn-down');
  const btnLeft = document.getElementById('btn-left');
  const btnRight = document.getElementById('btn-right');

  if (!btnUp) return;

  const bindTouch = (btn, codeName) => {
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      keys[codeName] = true;
      handleKeyChange();
    });
    btn.addEventListener('touchend', (e) => {
      e.preventDefault();
      keys[codeName] = false;
      handleKeyChange();
    });
    btn.addEventListener('mousedown', () => {
      keys[codeName] = true;
      handleKeyChange();
    });
    btn.addEventListener('mouseup', () => {
      keys[codeName] = false;
      handleKeyChange();
    });
  };

  bindTouch(btnUp, 'ArrowUp');
  bindTouch(btnDown, 'ArrowDown');
  bindTouch(btnLeft, 'ArrowLeft');
  bindTouch(btnRight, 'ArrowRight');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupMobileControls);
} else {
  setupMobileControls();
}

let lastDx = 0;
let lastDy = 0;

function handleKeyChange() {
  let dx = 0;
  let dy = 0;

  if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

  if (dx !== lastDx || dy !== lastDy) {
    lastDx = dx;
    lastDy = dy;

    // Apply locally
    if (localId) {
      inputs[localId] = { dx, dy };
    } else {
      // Offline / standalone mode fallback
      inputs['local'] = { dx, dy };
    }

    // Broadcast to peer
    sdk.broadcast('move', { dx, dy });
  }
}

// Collision Check Function
function checkCollision(px, py, r) {
  const minCx = Math.floor((px - r) / 60);
  const maxCx = Math.floor((px + r) / 60);
  const minCy = Math.floor((py - r) / 60);
  const maxCy = Math.floor((py + r) / 60);

  for (let cy = minCy; cy <= maxCy; cy++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      // Grid boundary collision
      if (cx < 0 || cx >= 10 || cy < 0 || cy >= 10) {
        return true;
      }

      const cell = grid[cy][cx];
      if (cell !== 0) {
        // Find nearest point on the grid cell's rectangle
        const rectLeft = cx * 60;
        const rectRight = (cx + 1) * 60;
        const rectTop = cy * 60;
        const rectBottom = (cy + 1) * 60;

        const closestX = Math.max(rectLeft, Math.min(px, rectRight));
        const closestY = Math.max(rectTop, Math.min(py, rectBottom));

        const distChanceX = px - closestX;
        const distChanceY = py - closestY;
        const distSq = distChanceX * distChanceX + distChanceY * distChanceY;

        if (distSq < r * r) {
          return true;
        }
      }
    }
  }
  return false;
}

// Physics Loop
function updatePhysics() {
  if (winner) return;

  if (isLeader || !localId) {
    // Authority movement update
    let ax = 0;
    let ay = 0;

    for (const pid in inputs) {
      if (inputs[pid]) {
        ax += inputs[pid].dx || 0;
        ay += inputs[pid].dy || 0;
      }
    }

    // Normalize acceleration vector
    const len = Math.hypot(ax, ay);
    if (len > 0) {
      ax /= len;
      ay /= len;
    }

    const maxSpeed = 3.5;
    const accelRate = 0.25;
    const friction = 0.88;

    // Apply input acceleration
    orb.vx += ax * accelRate;
    orb.vy += ay * accelRate;

    // Apply friction/drag
    orb.vx *= friction;
    orb.vy *= friction;

    // Clamp speed
    const currentSpeed = Math.hypot(orb.vx, orb.vy);
    if (currentSpeed > maxSpeed) {
      orb.vx = (orb.vx / currentSpeed) * maxSpeed;
      orb.vy = (orb.vy / currentSpeed) * maxSpeed;
    }

    // Proposed position coordinates
    let nextX = orb.x + orb.vx;
    let nextY = orb.y + orb.vy;
    const radius = 10; // radius for physics

    // Check X collision
    if (checkCollision(nextX, orb.y, radius)) {
      orb.vx = 0;
    } else {
      orb.x = nextX;
    }

    // Check Y collision
    if (checkCollision(orb.x, nextY, radius)) {
      orb.vy = 0;
    } else {
      orb.y = nextY;
    }

    // Leader updates score and checks win
    const elapsed = Date.now() - startTime;
    score = Math.max(0, 1000 - Math.floor(elapsed / 1000));
    if (scoreEl) scoreEl.innerText = score;

    const currentCellX = Math.floor(orb.x / 60);
    const currentCellY = Math.floor(orb.y / 60);

    if (currentCellX === 9 && currentCellY === 9) {
      winner = true;
      sdk.endSession({ winner: true, score: score });
    }
  } else {
    // Non-leader interpolates locally towards authority target state
    orb.x += (targetOrb.x - orb.x) * 0.15;
    orb.y += (targetOrb.y - orb.y) * 0.15;
    orb.vx = targetOrb.vx;
    orb.vy = targetOrb.vy;

    const currentCellX = Math.floor(orb.x / 60);
    const currentCellY = Math.floor(orb.y / 60);
    if (currentCellX === 9 && currentCellY === 9) {
      winner = true;
    }
  }
}

// State Commit Loop (every 100ms for Leader)
setInterval(() => {
  if (isLeader && localId && !winner) {
    sdk.commitState({
      orb: { x: orb.x, y: orb.y, vx: orb.vx, vy: orb.vy },
      score: score,
      winner: winner
    });
  }
}, 100);

// Visual portal animation frame
let portalAngle = 0;

// Render Loop
function draw() {
  // Clear canvas
  ctx.fillStyle = '#0f111a';
  ctx.fillRect(0, 0, 600, 600);

  // Draw fine grid lines
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 60, 0);
    ctx.lineTo(i * 60, 600);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i * 60);
    ctx.lineTo(600, i * 60);
    ctx.stroke();
  }

  // Draw grid walls
  for (let cy = 0; cy < 10; cy++) {
    for (let cx = 0; cx < 10; cx++) {
      const cell = grid[cy][cx];
      if (cell === 1) {
        // Common Wall: always visible
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.fillRect(cx * 60 + 2, cy * 60 + 2, 56, 56);
        ctx.strokeRect(cx * 60 + 2, cy * 60 + 2, 56, 56);
      } else if (cell === 2) {
        // Blue Wall: visible to Player A (Red specter) or debug 'both'
        if (myRole === 'red' || myRole === 'both' || myRole === '') {
          ctx.fillStyle = '#1d4ed8'; // Darker blue inside
          ctx.strokeStyle = '#60a5fa'; // Bright cyan/blue border
          ctx.lineWidth = 2;
          ctx.fillRect(cx * 60 + 4, cy * 60 + 4, 52, 52);
          ctx.strokeRect(cx * 60 + 4, cy * 60 + 4, 52, 52);
          
          // Neon glow effect
          ctx.shadowColor = '#3b82f6';
          ctx.shadowBlur = 8;
          ctx.strokeRect(cx * 60 + 4, cy * 60 + 4, 52, 52);
          ctx.shadowBlur = 0; // reset
        }
      } else if (cell === 3) {
        // Red Wall: visible to Player B (Blue specter) or debug 'both'
        if (myRole === 'blue' || myRole === 'both' || myRole === '') {
          ctx.fillStyle = '#991b1b'; // Darker red inside
          ctx.strokeStyle = '#f87171'; // Bright red border
          ctx.lineWidth = 2;
          ctx.fillRect(cx * 60 + 4, cy * 60 + 4, 52, 52);
          ctx.strokeRect(cx * 60 + 4, cy * 60 + 4, 52, 52);

          // Neon glow effect
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 8;
          ctx.strokeRect(cx * 60 + 4, cy * 60 + 4, 52, 52);
          ctx.shadowBlur = 0; // reset
        }
      }
    }
  }

  // Draw Start Zone indicator (0,0)
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(2, 2, 56, 56);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.1)';
  ctx.fillRect(2, 2, 56, 56);
  ctx.font = '10px sans-serif';
  ctx.fillStyle = '#10b981';
  ctx.fillText('START', 12, 34);

  // Draw Finish Portal (9, 9)
  const portalX = 9 * 60 + 30;
  const portalY = 9 * 60 + 30;
  portalAngle += 0.05;

  ctx.save();
  ctx.translate(portalX, portalY);
  ctx.rotate(portalAngle);
  
  // Outer swirl
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#10b981';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 1.5);
  ctx.stroke();

  // Inner swirl
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 1.8, true);
  ctx.stroke();

  ctx.restore();
  ctx.shadowBlur = 0; // reset

  // Draw Finish text
  ctx.font = '10px sans-serif';
  ctx.fillStyle = '#10b981';
  ctx.fillText('PORTAL', 9 * 60 + 11, 9 * 60 + 55);

  // Draw Shared Orb
  ctx.save();
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, 10, 0, Math.PI * 2);
  
  // Radial gradient for purple/violet quantum feel
  const gradient = ctx.createRadialGradient(orb.x - 3, orb.y - 3, 2, orb.x, orb.y, 10);
  gradient.addColorStop(0, '#d8b4fe'); // Light purple core
  gradient.addColorStop(0.5, '#a855f7'); // Violet middle
  gradient.addColorStop(1, '#6b21a8'); // Dark purple edge
  
  ctx.fillStyle = gradient;
  ctx.shadowColor = '#a855f7';
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.restore();
  ctx.shadowBlur = 0; // reset

  // Winner Overlay screen
  if (winner) {
    ctx.fillStyle = 'rgba(15, 17, 26, 0.85)';
    ctx.fillRect(0, 0, 600, 600);

    ctx.textAlign = 'center';
    
    // Title
    ctx.font = 'bold 32px sans-serif';
    ctx.fillStyle = '#10b981';
    ctx.fillText('ПОРТАЛ СТАБИЛИЗИРОВАН!', 300, 260);

    // Subtitle
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Кооперативный лабиринт успешно пройден', 300, 310);

    // Score
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`Итоговый счет: ${score}`, 300, 365);
  }
}

// Loop Initialization
function mainLoop() {
  updatePhysics();
  draw();
  requestAnimationFrame(mainLoop);
}

// Start visual/physics engine loops
requestAnimationFrame(mainLoop);
