// Initialize CoopSDK
const sdk = new CoopSDK();

// Game State Definition
let gameState = {
  stationHealth: 100,
  reactorPower: 100,
  incomingThreats: [],
  status: 'waiting', // waiting, playing, victory, defeat
  timeRemaining: 60,
  powerGrid: {
    shields: 50,
    engines: 50
  },
  thrusterAngle: null,
  activeDrones: {
    alpha: false,
    beta: false
  },
  sectHealth: {
    alpha: 100,
    beta: 100,
    gamma: 100,
    delta: 100
  },
  logs: []
};

// Player Info
let localId = null;
let isLeader = false;
let players = [];
let assignedRoles = []; // Role list assigned to local player
let updateInterval = null;

// Audio context or sound effect generator (using browser synthesiser Web Audio API)
// Excellent for satisfying gameplay without relying on assets!
let audioCtx = null;
function playSound(type) {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.1);
    } else if (type === 'damage') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, audioCtx.currentTime);
      osc.frequency.linearRampToValueAtTime(60, audioCtx.currentTime + 0.4);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.4);
    } else if (type === 'shield') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(200, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(900, audioCtx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.3);
    } else if (type === 'recharge') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(600, audioCtx.currentTime + 0.5);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.5);
    } else if (type === 'evade') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(450, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(900, audioCtx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    } else if (type === 'victory') {
      // Small arpeggio
      const notes = [261.63, 329.63, 392.00, 523.25];
      notes.forEach((f, idx) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.connect(g);
        g.connect(audioCtx.destination);
        o.frequency.setValueAtTime(f, audioCtx.currentTime + idx * 0.15);
        g.gain.setValueAtTime(0.15, audioCtx.currentTime + idx * 0.15);
        g.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + idx * 0.15 + 0.3);
        o.start(audioCtx.currentTime + idx * 0.15);
        o.stop(audioCtx.currentTime + idx * 0.15 + 0.3);
      });
    } else if (type === 'defeat') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, audioCtx.currentTime);
      osc.frequency.linearRampToValueAtTime(50, audioCtx.currentTime + 0.8);
      gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.8);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.8);
    }
  } catch (e) {
    console.error('Audio synth error', e);
  }
}

// Write to the console log
function addLog(text, type = 'info') {
  const logBox = document.getElementById('log-box');
  if (!logBox) return;

  const timestamp = new Date().toLocaleTimeString();
  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
  entry.innerHTML = `[${timestamp}] ${text}`;
  
  logBox.appendChild(entry);
  logBox.scrollTop = logBox.scrollHeight;

  // Keep logs list in gameState up to 10 entries for history synchronization
  if (isLeader) {
    gameState.logs.push({ text, type, time: timestamp });
    if (gameState.logs.length > 8) {
      gameState.logs.shift();
    }
  }
}

// Setup Roles based on player count
function initializeSession(payload) {
  players = payload.players || [];
  localId = payload.local_id || 'debugger';
  isLeader = payload.is_leader || false;

  addLog(`Сессия инициализирована. Игрок: ${localId}. Лидер: ${isLeader}`, 'info');

  const sortedPlayers = [...players].sort((a, b) => a.id.localeCompare(b.id));
  const localIndex = sortedPlayers.findIndex(p => p.id === localId);

  // Assign roles deterministically
  if (sortedPlayers.length === 1) {
    // Single player: gets all roles so they can play alone
    assignedRoles = ['navigator', 'engineer', 'operator'];
    addLog('Запуск в одиночном режиме. Все панели управления разблокированы.', 'success');
  } else if (sortedPlayers.length === 2) {
    // Two players: Player 0 is Navigator, Player 1 is Engineer + Drone Operator fallback
    if (localIndex === 0) {
      assignedRoles = ['navigator'];
      addLog('Вам назначена роль: Навигатор (управление маневрами и радар).', 'info');
    } else {
      assignedRoles = ['engineer', 'operator'];
      addLog('Вам назначены роли: Инженер Реактора и Оператор Дронов.', 'info');
    }
  } else {
    // Three or more players:
    if (localIndex === 0) {
      assignedRoles = ['navigator'];
      addLog('Вам назначена роль: Навигатор.', 'info');
    } else if (localIndex === 1) {
      assignedRoles = ['engineer'];
      addLog('Вам назначена роль: Инженер Реактора.', 'info');
    } else {
      assignedRoles = ['operator'];
      addLog('Вам назначена роль: Оператор Ремонтных Дронов.', 'info');
    }
  }

  // Update UI display for roles
  updateRolePanelsUI();

  // If leader, initialize game state and start loop on READY
  if (isLeader) {
    gameState.status = 'playing';
    gameState.timeRemaining = 60;
    gameState.stationHealth = 100;
    gameState.reactorPower = 100;
    gameState.powerGrid = { shields: 50, engines: 50 };
    gameState.sectHealth = { alpha: 100, beta: 100, gamma: 100, delta: 100 };
    gameState.incomingThreats = [];
    gameState.logs = [];
    
    addLog('Системы станции запущены. Отражайте угрозы!', 'success');
    
    // Start loop
    startLeadershipLoop();
  }

  // Hide Intro Screen
  document.getElementById('intro-screen').style.display = 'none';
}

// Show/Hide divs based on assigned roles
function updateRolePanelsUI() {
  const badge = document.getElementById('player-role-badge');
  const items = [];
  
  // Hide all panels
  document.getElementById('panel-navigator').classList.remove('active');
  document.getElementById('panel-engineer').classList.remove('active');
  document.getElementById('panel-operator').classList.remove('active');

  assignedRoles.forEach(role => {
    if (role === 'navigator') {
      document.getElementById('panel-navigator').classList.add('active');
      items.push('Навигатор');
    }
    if (role === 'engineer') {
      document.getElementById('panel-engineer').classList.add('active');
      items.push('Инженер');
    }
    if (role === 'operator') {
      document.getElementById('panel-operator').classList.add('active');
      items.push('Оператор Дронов');
    }
  });

  badge.textContent = `РОЛЬ: ${items.join(' + ')}`;
  badge.style.backgroundColor = isLeader ? 'rgba(0, 210, 255, 0.25)' : 'rgba(34, 49, 71, 0.8)';
  document.getElementById('role-extra-info').textContent = isLeader ? 'Координатор (Лидер)' : 'Член экипажа';
}

// Local UI Update from gameState
function renderState() {
  // Update Health Bar
  const hBar = document.getElementById('health-bar');
  const hVal = document.getElementById('health-value');
  hBar.style.width = `${gameState.stationHealth}%`;
  hVal.textContent = `${Math.round(gameState.stationHealth)}%`;
  
  if (gameState.stationHealth < 40) {
    hBar.style.backgroundColor = 'var(--accent-red)';
  } else if (gameState.stationHealth < 75) {
    hBar.style.backgroundColor = 'var(--accent-yellow)';
  } else {
    hBar.style.backgroundColor = 'var(--accent-green)';
  }

  // Update Reactor Power Bar
  const pBar = document.getElementById('power-bar');
  const pVal = document.getElementById('power-value');
  pBar.style.width = `${gameState.reactorPower}%`;
  pVal.textContent = `${Math.round(gameState.reactorPower)}%`;

  if (gameState.reactorPower < 30) {
    pBar.style.backgroundColor = 'var(--accent-red)';
  } else {
    pBar.style.backgroundColor = 'var(--accent-blue)';
  }

  // Update Timer
  document.getElementById('timer').textContent = `T-MINUS: ${gameState.timeRemaining}s`;

  // Draw RADAR Elements (Only if Navigator panel active)
  if (assignedRoles.includes('navigator')) {
    renderRadarSVG();
  }

  // Draw Core Distribution Sliders (Only if Engineer panel active)
  if (assignedRoles.includes('engineer')) {
    const slider = document.getElementById('shields-slider');
    // Save cursor focus/movement by only setting value if not active element
    if (document.activeElement !== slider) {
      slider.value = gameState.powerGrid.shields;
    }
    document.getElementById('val-shields').textContent = gameState.powerGrid.shields;
    document.getElementById('val-engines').textContent = gameState.powerGrid.engines;
  }

  // Draw Drone Sector Integrity meters
  if (assignedRoles.includes('operator')) {
    document.getElementById('s-alpha').textContent = `${Math.round(gameState.sectHealth.alpha)}%`;
    document.getElementById('s-beta').textContent = `${Math.round(gameState.sectHealth.beta)}%`;
    document.getElementById('s-gamma').textContent = `${Math.round(gameState.sectHealth.gamma)}%`;
    document.getElementById('s-delta').textContent = `${Math.round(gameState.sectHealth.delta)}%`;

    const d1Btn = document.getElementById('drone-1-btn');
    const d2Btn = document.getElementById('drone-2-btn');
    
    if (gameState.activeDrones.alpha) {
      d1Btn.classList.add('active');
      d1Btn.textContent = 'Дрон АЛЬФА [ВКЛ]';
    } else {
      d1Btn.classList.remove('active');
      d1Btn.textContent = 'Дрон АЛЬФА [ВЫКЛ]';
    }

    if (gameState.activeDrones.beta) {
      d2Btn.classList.add('active');
      d2Btn.textContent = 'Дрон БЕТА [ВКЛ]';
    } else {
      d2Btn.classList.remove('active');
      d2Btn.textContent = 'Дрон БЕТА [ВЫКЛ]';
    }
  }

  // Sync logs if state carries fresher logs
  if (gameState.logs && gameState.logs.length > 0 && !isLeader) {
    const logBox = document.getElementById('log-box');
    // Quick diff replacement to avoid reset scroll on every tick
    const currentLinesCount = logBox.querySelectorAll('.log-entry').length;
    if (currentLinesCount <= 1 || gameState.logs.length > currentLinesCount - 1) {
      // Fully rebuild client logs from committed state history
      logBox.innerHTML = '';
      gameState.logs.forEach(log => {
        const entry = document.createElement('div');
        entry.className = `log-entry ${log.type}`;
        entry.innerHTML = `[${log.time}] ${log.text}`;
        logBox.appendChild(entry);
      });
      logBox.scrollTop = logBox.scrollHeight;
    }
  }

  // Handle game termination screen overlays
  if (gameState.status === 'victory' || gameState.status === 'defeat') {
    const endScreen = document.getElementById('end-screen');
    const endTitle = document.getElementById('end-title');
    const endMsg = document.getElementById('end-message');
    const endScoreVal = document.getElementById('end-score');
    
    endScreen.style.display = 'flex';
    if (gameState.status === 'victory') {
      endTitle.textContent = 'СИСТЕМА ЗАЩИЩЕНА';
      endTitle.style.color = 'var(--accent-green)';
      endTitle.style.textShadow = '0 0 15px var(--accent-green)';
      endMsg.textContent = 'Отличная работа экипажа! Станция успешно выдержала астероидную бурю.';
      endScoreVal.textContent = `Итоговый индекс надежности: ${Math.round(gameState.stationHealth * 15 + gameState.reactorPower * 5)}`;
    } else {
      endTitle.textContent = 'СТАНЦИЯ УНИЧТОЖЕНА';
      endTitle.style.color = 'var(--accent-red)';
      endTitle.style.textShadow = '0 0 15px var(--accent-red)';
      endMsg.textContent = 'Корпус разрушен под ударами астероидов. Эвакуация провалена.';
      endScoreVal.textContent = `Время выживания: ${60 - gameState.timeRemaining} сек.`;
    }
  }
}

// Render dynamic elements inside Radar SVG
function renderRadarSVG() {
  const group = document.getElementById('threats-group');
  const shieldArc = document.getElementById('shield-arc');
  const thrusherNozzle = document.getElementById('thruster-nozzle');

  if (!group || !shieldArc || !thrusherNozzle) return;

  // Clear existing threats
  group.innerHTML = '';

  // Draw thruster direction indicator
  if (gameState.thrusterAngle !== null) {
    const angleRad = (gameState.thrusterAngle * Math.PI) / 180;
    // Draw fire line pointing outwards from center
    const x2 = 125 + 25 * Math.sin(angleRad);
    const y2 = 125 - 25 * Math.cos(angleRad);
    thrusherNozzle.setAttribute('x1', '125');
    thrusherNozzle.setAttribute('y1', '125');
    thrusherNozzle.setAttribute('x2', x2.toString());
    thrusherNozzle.setAttribute('y2', y2.toString());
    
    // Draw flame particles
    const flame = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    flame.setAttribute('cx', x2.toString());
    flame.setAttribute('cy', y2.toString());
    flame.setAttribute('r', '4');
    flame.setAttribute('fill', 'var(--accent-red)');
    group.appendChild(flame);
  }

  // Draw shield visual ring segment if shields are active (shields > 50%)
  if (gameState.powerGrid.shields >= 50) {
    // Draw full outer defense ring
    shieldArc.setAttribute('d', 'M 125,75 A 50,50 0 1,1 124.9,75 Z');
    shieldArc.setAttribute('stroke', `rgba(0, 210, 255, ${gameState.powerGrid.shields / 150})`);
  } else {
    shieldArc.setAttribute('d', ''); // Inactive
  }

  // Drawing Threats
  gameState.incomingThreats.forEach(threat => {
    const angleRad = (threat.angle * Math.PI) / 180;
    const distanceScale = 1.1; // scale 100 distance units to fit 115 px radius
    const x = 125 + (threat.distance * distanceScale) * Math.sin(angleRad);
    const y = 125 - (threat.distance * distanceScale) * Math.cos(angleRad);

    // Threat triangle shape pointing to center
    const tri = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    
    // Calculations for triangle vertices pointing to center (125, 125)
    const sz = 8 + threat.size * 2;
    const p1x = x + sz * Math.sin(angleRad - 2.5);
    const p1y = y - sz * Math.cos(angleRad - 2.5);
    const p2x = x + sz * Math.sin(angleRad + 2.5);
    const p2y = y - sz * Math.cos(angleRad + 2.5);
    const p3x = x - sz * 0.7 * Math.sin(angleRad);
    const p3y = y + sz * 0.7 * Math.cos(angleRad);

    tri.setAttribute('points', `${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}`);
    tri.setAttribute('fill', 'var(--accent-red)');
    tri.setAttribute('stroke', '#fff');
    tri.setAttribute('stroke-width', '1');
    
    // Add pulsing glow to threats near station
    if (threat.distance < 40) {
      tri.setAttribute('fill', '#ff3838');
      const glow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      glow.setAttribute('cx', x.toString());
      glow.setAttribute('cy', y.toString());
      glow.setAttribute('r', (sz * 1.5).toString());
      glow.setAttribute('fill', 'none');
      glow.setAttribute('stroke', 'rgba(255, 56, 56, 0.4)');
      glow.setAttribute('stroke-width', '1');
      group.appendChild(glow);
    }
    
    group.appendChild(tri);

    // Info Label for navigator
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', (x + 10).toString());
    label.setAttribute('y', (y + 4).toString());
    label.setAttribute('fill', '#fff');
    label.setAttribute('font-size', '8px');
    label.textContent = `${Math.round(threat.distance)}м.`;
    group.appendChild(label);
  });
}

// Dispatch actions from Local UI
function fireLocalAction(key, value) {
  playSound('click');

  // Broadcast to other peers
  sdk.broadcast('panel_click', {
    role: assignedRoles[0] || 'navigator', // fallback
    key: key,
    value: value
  });

  // If leader, apply immediately
  if (isLeader) {
    applyPlayerAction(localId, {
      role: assignedRoles[0] || 'navigator',
      key: key,
      value: value
    });
  }
}

// Mutates game state based on inputs (Runs only on Leader)
function applyPlayerAction(senderId, payloadData) {
  if (!isLeader) return;

  const { role, key, value } = payloadData;
  let changed = false;

  if (role === 'navigator') {
    if (key === 'thrust') {
      gameState.thrusterAngle = value;
      changed = true;
      
      // Evasion Logic:
      // If of engines power is high, we can blow away / deflect threats in the thruster sector!
      if (gameState.powerGrid.engines >= 30) {
        const matchingIndex = gameState.incomingThreats.findIndex(t => 
          Math.abs(t.angle - value) === 0 && t.distance > 10 && t.distance < 80
        );
        if (matchingIndex !== -1) {
          const matchingThreat = gameState.incomingThreats[matchingIndex];
          const sizeWords = ['малый', 'средний', 'крупный'];
          const threatWord = sizeWords[matchingThreat.size - 1] || 'неизвестный';
          gameState.incomingThreats.splice(matchingIndex, 1);
          changed = true;
          playSound('evade');
          addLog(`Навигатор активировал маневровые дюзы (${value}°). Угроза [${threatWord} астероид] успешно отклонена!`, 'success');
        } else {
          addLog(`Навигатор выдал импульс тяги: сектор ${value}°. Торможение встречного потока.`, 'info');
        }
      } else {
        addLog(`Тяга слабая! Увеличьте питание двигателей (требуется >= 30% мощности реактора).`, 'warn');
      }
    }
  } 
  
  else if (role === 'engineer') {
    if (key === 'shields_distribution') {
      gameState.powerGrid.shields = value;
      gameState.powerGrid.engines = 100 - value;
      changed = true;
    } else if (key === 'recharge') {
      if (gameState.reactorPower < 100) {
        gameState.reactorPower = Math.min(100, gameState.reactorPower + 25);
        changed = true;
        playSound('recharge');
        addLog(`Инженер перезагрузил обмотки ядра реактора. Мощность ядра повышена!`, 'success');
      }
    }
  } 
  
  else if (role === 'operator') {
    if (key === 'toggle_drone') {
      if (value === 'alpha') {
        gameState.activeDrones.alpha = !gameState.activeDrones.alpha;
        changed = true;
        addLog(`Оператор ${gameState.activeDrones.alpha ? 'запустил' : 'вернул на базу'} Дрона АЛЬФА`, 'info');
      } else if (value === 'beta') {
        gameState.activeDrones.beta = !gameState.activeDrones.beta;
        changed = true;
        addLog(`Оператор ${gameState.activeDrones.beta ? 'запустил' : 'вернул на базу'} Дрона БЕТА`, 'info');
      }
    }
  }

  if (changed) {
    commitGameState();
  }
}

// Leader State Commitment
function commitGameState() {
  if (!isLeader) return;
  sdk.commitState(gameState);
  renderState();
}

// State Machine logic tick loop (runs every 1000ms on leader)
function startLeadershipLoop() {
  if (updateInterval) clearInterval(updateInterval);

  updateInterval = setInterval(() => {
    if (gameState.status !== 'playing') {
      clearInterval(updateInterval);
      return;
    }

    // 1. Update Timer
    gameState.timeRemaining--;

    // 2. Drone repairs vs reactor consumption
    let activeDronesCount = 0;
    if (gameState.activeDrones.alpha && gameState.reactorPower > 0) activeDronesCount++;
    if (gameState.activeDrones.beta && gameState.reactorPower > 0) activeDronesCount++;

    // Reactor decays
    const baselineDecay = 0.5;
    const droneDrain = activeDronesCount * 1.5;
    gameState.reactorPower = Math.max(0, gameState.reactorPower - (baselineDecay + droneDrain));

    // Force turn off drones if power is empty
    if (gameState.reactorPower <= 0 && activeDronesCount > 0) {
      gameState.activeDrones.alpha = false;
      gameState.activeDrones.beta = false;
      activeDronesCount = 0;
      addLog(`Полный разряд реактора! Ремонтные дроны аварийно отключены!`, 'danger');
      playSound('damage');
    }

    // Repairs
    if (activeDronesCount > 0 && gameState.stationHealth < 100) {
      const repairAmount = activeDronesCount * 2;
      gameState.stationHealth = Math.min(100, gameState.stationHealth + repairAmount);
      
      // Heal random damaged sectors
      const sectors = ['alpha', 'beta', 'gamma', 'delta'];
      sectors.forEach(s => {
        if (gameState.sectHealth[s] < 100) {
          gameState.sectHealth[s] = Math.min(100, gameState.sectHealth[s] + 4);
        }
      });
    }
    // 3. Update Threats
    for (let i = gameState.incomingThreats.length - 1; i >= 0; i--) {
      const threat = gameState.incomingThreats[i];
      threat.distance -= threat.speed;

      // Strike Check
      if (threat.distance <= 0) {
        
        // Damage calculations
        if (gameState.powerGrid.shields < 50) {
          // Failure: damage station
          const damage = 25;
          gameState.stationHealth = Math.max(0, gameState.stationHealth - damage);
          
          // Damage targeted sector
          let hitSector = 'alpha';
          if (threat.angle === 90) hitSector = 'beta';
          else if (threat.angle === 180) hitSector = 'gamma';
          else if (threat.angle === 270) hitSector = 'delta';

          gameState.sectHealth[hitSector] = Math.max(0, gameState.sectHealth[hitSector] - 35);
          
          addLog(`УДАР МЕТЕОРИТА в сектор ${hitSector.toUpperCase()}! Станция повреждена на 25%.`, 'danger');
          playSound('damage');
        } else {
          // Success: shield absorbs
          // Reactor drains power
          gameState.reactorPower = Math.max(0, gameState.reactorPower - 15);
          addLog(`Щитовое поле успешно поглотило удар метеорита! (Расход энергии: 15%)`, 'success');
          playSound('shield');
        }

        // Remove threat
        gameState.incomingThreats.splice(i, 1);
      }
    }

    // 4. Threat Generation
    // 25% chance per tick to generate an asteroid if size is small
    if (gameState.incomingThreats.length < 3 && Math.random() < 0.25) {
      const angles = [0, 90, 180, 270];
      const threatAngle = angles[Math.floor(Math.random() * angles.length)];
      const threatSpeed = 6 + Math.random() * 8;
      const threatSize = Math.floor(Math.random() * 3) + 1; // 1-3

      const sizeWords = ['малый', 'средний', 'крупный'];
      const directionNames = {0: 'Сверху (0°)', 90: 'Справа (90°)', 180: 'Снизу (180°)', 270: 'Слева (270°)'};
      
      gameState.incomingThreats.push({
        id: Math.random().toString(36).substr(2, 5),
        angle: threatAngle,
        distance: 100,
        speed: threatSpeed,
        size: threatSize
      });

      addLog(`Обнаружен ${sizeWords[threatSize-1]} астероид! Направление: ${directionNames[threatAngle]}`, 'warn');
    }

    // 5. Check Defeat or Victory Game Over
    if (gameState.stationHealth <= 0) {
      gameState.status = 'defeat';
      addLog(`Критическое разрушение корпуса! Станция уничтожена.`, 'danger');
      playSound('defeat');
      commitGameState();
      
      // Call endSession
      sdk.endSession({ victory: false });
      clearInterval(updateInterval);
      return;
    }

    if (gameState.timeRemaining <= 0) {
      gameState.status = 'victory';
      addLog(`Угроза миновала! Все системы функционируют в штатном режиме.`, 'success');
      playSound('victory');
      commitGameState();
      
      // Call endSession
      sdk.endSession({ victory: true });
      clearInterval(updateInterval);
      return;
    }

    // Commit changes
    commitGameState();
  }, 1000);
}

// Button Events setup for player interface
function setupButtonListeners() {
  // Navigator actions
  document.getElementById('thrust-up').addEventListener('click', () => fireLocalAction('thrust', 0));
  document.getElementById('thrust-right').addEventListener('click', () => fireLocalAction('thrust', 90));
  document.getElementById('thrust-down').addEventListener('click', () => fireLocalAction('thrust', 180));
  document.getElementById('thrust-left').addEventListener('click', () => fireLocalAction('thrust', 270));

  // Reactor actions
  const slider = document.getElementById('shields-slider');
  slider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    document.getElementById('val-shields').textContent = val;
    document.getElementById('val-engines').textContent = 100 - val;
  });
  slider.addEventListener('change', (e) => {
    fireLocalAction('shields_distribution', parseInt(e.target.value));
  });

  document.getElementById('recharge-btn').addEventListener('click', () => {
    fireLocalAction('recharge', true);
  });

  // Operator Drone actions
  document.getElementById('drone-1-btn').addEventListener('click', () => {
    fireLocalAction('toggle_drone', 'alpha');
  });
  document.getElementById('drone-2-btn').addEventListener('click', () => {
    fireLocalAction('toggle_drone', 'beta');
  });

  // Start Ready Button
  document.getElementById('start-ready-btn').addEventListener('click', () => {
    playSound('click');
    document.getElementById('start-ready-btn').textContent = 'ОЖИДАНИЕ ИГРОКОВ...';
    // Send Ready to Play (this triggers INIT_SESSION in platform)
    sdk.sendReady();
  });

  // Setup debug buttons at bottom (Offline Play support)
  const debugButtons = document.querySelectorAll('.debug-role-btn');
  debugButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      playSound('click');
      debugButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const role = btn.dataset.role;
      if (role === 'all') {
        assignedRoles = ['navigator', 'engineer', 'operator'];
      } else {
        assignedRoles = [role];
      }
      updateRolePanelsUI();
    });
  });
}

// Standalone Setup checker
const isStandalone = window.self === window.top;

// 1. Initialize SDK Callbacks
sdk.init((payload) => {
  initializeSession(payload);
});

// Sync state payload from leader to follower
sdk.on('NETWORK_STATE', (payload) => {
  // payload: { state, timestamp }
  if (gameState.status === 'waiting') {
    // If client wasn't initialized fully
    document.getElementById('intro-screen').style.display = 'none';
  }
  
  if (!isLeader) {
    gameState = payload.state || gameState;
    
    // Play sounds from events matching state triggers if appropriate
    if (gameState.status === 'victory' && updateInterval) {
      playSound('victory');
      clearInterval(updateInterval);
    } else if (gameState.status === 'defeat' && updateInterval) {
      playSound('defeat');
      clearInterval(updateInterval);
    }
    
    renderState();
  }
});

// Listening to actions of other players
sdk.on('PEER_ACTION', (payload) => {
  // payload can be: { sender_id, action_type, data } or { sender_id, action_type: { action, role, key, value } }
  if (!isLeader) return; // Only leader resolves actions

  let role, key, value;
  
  // Standard two arguments broadcast parsing
  if (payload.action_type === 'panel_click' && payload.data) {
    role = payload.data.role;
    key = payload.data.key;
    value = payload.data.value;
  } 
  // High-level single argument object broadcast parsing fallback
  else if (payload.action_type && typeof payload.action_type === 'object') {
    const obj = payload.action_type;
    if (obj.action === 'panel_click') {
      role = obj.role;
      key = obj.key;
      value = obj.value;
    }
  }

  if (role !== undefined) {
    applyPlayerAction(payload.sender_id, { role, key, value });
  }
});

// Setup Page Elements
window.addEventListener('DOMContentLoaded', () => {
  setupButtonListeners();

  if (isStandalone) {
    // Show debug roles select menu
    document.getElementById('debug-role-selector').style.display = 'flex';
    document.querySelector('.debug-role-btn[data-role="all"]').classList.add('active');
    
    // Simulate CoopSDK setup handshake locally for solo testing
    setTimeout(() => {
      if (gameState.status === 'waiting') {
        const mockPayload = {
          players: [
            { id: 'usr-debug-1', username: 'Debugger Solo', color: '#00d2ff' }
          ],
          local_id: 'usr-debug-1',
          is_leader: true
        };
        initializeSession(mockPayload);
      }
    }, 1500);
  }
});
