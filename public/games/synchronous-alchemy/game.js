// Initialize CoopSDK
const sdk = new CoopSDK();

// Ingredients Config
const INGREDIENTS = {
  fire: { name: "Огонь", emoji: "🔥", color: "bg-red-600 hover:bg-red-500 border-red-800 text-white" },
  earth: { name: "Земля", emoji: "🪨", color: "bg-amber-800 hover:bg-amber-700 border-amber-950 text-amber-100" },
  water: { name: "Вода", emoji: "💧", color: "bg-blue-600 hover:bg-blue-500 border-blue-800 text-white" },
  air: { name: "Воздух", emoji: "💨", color: "bg-sky-500 hover:bg-sky-400 border-sky-700 text-sky-950" }
};

// Recipes Definition
const RECIPES = [
  { target: "Философский Камень", ingredients: ["fire", "water"], emoji: "💎" },
  { target: "Гроза", ingredients: ["fire", "air"], emoji: "⚡" },
  { target: "Глина", ingredients: ["earth", "water"], emoji: "🏺" },
  { target: "Пыль", ingredients: ["earth", "air"], emoji: "🌪️" }
];

// Local Client State
let score = 0;
let streak = 0;
let lastResult = null;
let currentRecipeTarget = null;
let currentRecipe = [];
let localUserId = "";
let players = [];
let isLeader = false;
let isSpectator = false;

// Active ingredients assigned to this player
let assignedIngredients = [];
let selectedIngredient = null;

// Leader arbitration state
let activeDrops = {}; // Maps player_id to { ingredient, timestamp, timeoutId }

// Audio setup
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'success') {
      osc.type = 'triangle';
      const now = audioCtx.currentTime;
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
      osc.frequency.setValueAtTime(1046.50, now + 0.24); // C6
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'fail') {
      osc.type = 'sawtooth';
      const now = audioCtx.currentTime;
      osc.frequency.setValueAtTime(130, now);
      osc.frequency.linearRampToValueAtTime(65, now + 0.35);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'drop') {
      osc.type = 'sine';
      const now = audioCtx.currentTime;
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  } catch (e) {
    console.warn("Audio context error:", e);
  }
}

// UI element references
const elScoreVal = document.getElementById("score-val");
const elStreakVal = document.getElementById("streak-val");
const elRecipeLoading = document.getElementById("recipe-loading");
const elRecipeContent = document.getElementById("recipe-content");
const elRecipeTargetName = document.getElementById("recipe-target-name");
const elRecipeIng1 = document.getElementById("recipe-ing1");
const elRecipeIng2 = document.getElementById("recipe-ing2");
const elRoleBadge = document.getElementById("role-badge");
const elTimingStatus = document.getElementById("timing-status");
const elTimingMarker = document.getElementById("timing-marker");
const elTimingLabel = document.getElementById("timing-label");
const elIngredientsContainer = document.getElementById("ingredient-selection");
const elBtnDrop = document.getElementById("btn-drop");
const elSpectatorMsg = document.getElementById("spectator-msg");
const elSlotP1Visual = document.getElementById("slot-p1-visual");
const elSlotP2Visual = document.getElementById("slot-p2-visual");
const elSlotP1Label = document.getElementById("slot-p1-label");
const elSlotP2Label = document.getElementById("slot-p2-label");
const elCauldronSvg = document.getElementById("cauldron-svg");
const elCauldronLiquid = document.getElementById("cauldron-liquid");
const elCauldronBubbles = document.getElementById("cauldron-bubbles");
const elFxLayer = document.getElementById("fx-layer");
const elGameOverModal = document.getElementById("game-over-modal");
const elFinalScore = document.getElementById("final-score");
const elGameMain = document.getElementById("game-main");

// Helper translation mapping for ingredient names to show in slots
function getIngredientDisplay(ingKey) {
  if (!ingKey) return { name: "Пусто", emoji: "🪹" };
  return INGREDIENTS[ingKey] || { name: ingKey, emoji: "🔮" };
}

// Initialize session handler
sdk.init((payload) => {
  console.log("CoopSDK INIT_SESSION payload:", payload);
  if (!payload) return;

  players = payload.players || [];
  localUserId = payload.local_id || "";
  isLeader = !!payload.is_leader;

  // Identify player names and sort deterministically
  const sortedPlayers = players.slice().sort((a, b) => a.id.localeCompare(b.id));
  
  // Find self index
  const selfIndex = sortedPlayers.findIndex(p => p.id === localUserId);

  if (selfIndex === -1 && players.length > 0) {
    // Spectator mode if player not in list
    isSpectator = true;
    assignedIngredients = [];
    elRoleBadge.textContent = "Наблюдатель 👁️";
    elRoleBadge.className = "px-2.5 py-1 rounded text-xs font-bold border bg-slate-800 border-amber-600 text-amber-400";
    elSpectatorMsg.classList.remove("hidden");
  } else if (players.length <= 1) {
    // Solo / testing mode
    isSpectator = false;
    assignedIngredients = ["fire", "earth", "water", "air"];
    elRoleBadge.textContent = "Соло Алхимик 🧙♂️";
    elRoleBadge.className = "px-2.5 py-1 rounded text-xs font-bold border bg-amber-500/20 border-amber-500 text-amber-300";
  } else {
    // Co-op mode: Player 1 gets Fire/Earth, Player 2 gets Water/Air
    isSpectator = false;
    if (selfIndex === 0) {
      assignedIngredients = ["fire", "earth"];
      elRoleBadge.textContent = "Алхимик 🔥🪨 (Огонь/Земля)";
      elRoleBadge.className = "px-2.5 py-1 rounded text-xs font-bold border border-red-500 bg-red-950/20 text-red-400";
    } else {
      assignedIngredients = ["water", "air"];
      elRoleBadge.textContent = "Алхимик 💧💨 (Вода/Воздух)";
      elRoleBadge.className = "px-2.5 py-1 rounded text-xs font-bold border border-sky-400 bg-sky-950/20 text-sky-400";
    }
  }

  // Set slot labels
  if (sortedPlayers[0]) {
    elSlotP1Label.textContent = sortedPlayers[0].username + (sortedPlayers[0].id === localUserId ? " (Вы)" : "");
  }
  if (sortedPlayers[1]) {
    elSlotP2Label.textContent = sortedPlayers[1].username + (sortedPlayers[1].id === localUserId ? " (Вы)" : "");
  } else {
    elSlotP2Label.textContent = "Слот 2";
  }

  // Generate local player ingredient selector UI
  renderIngredientSelector();

  // If leader, choose the initial recipe and commit it
  if (isLeader) {
    score = 0;
    streak = 0;
    lastResult = null;
    selectNewRecipeTarget();
    commitCurrentState();
  }
});

// Select ingredient helper
function selectIngredient(ingKey) {
  if (isSpectator || !assignedIngredients.includes(ingKey)) return;
  selectedIngredient = ingKey;
  playSound('drop');
  
  assignedIngredients.forEach(k => {
    const c = document.getElementById(`ing-card-${k}`);
    if (c) {
      if (k === selectedIngredient) {
        c.classList.remove('opacity-80', 'border-slate-800');
        c.classList.add('ring-4', 'ring-offset-2', 'ring-purple-500', 'scale-105');
      } else {
        c.classList.remove('ring-4', 'ring-offset-2', 'ring-purple-500', 'scale-105');
        c.classList.add('opacity-80', 'border-slate-800');
      }
    }
  });

  elBtnDrop.disabled = false;
}

// Create ingredient cards/buttons
function renderIngredientSelector() {
  elIngredientsContainer.innerHTML = "";
  if (isSpectator) {
    elIngredientsContainer.innerHTML = `<div class="text-center w-full py-2 text-slate-500 text-sm">Вы наблюдаете за игрой</div>`;
    elBtnDrop.style.display = "none";
    return;
  }

  assignedIngredients.forEach(ingKey => {
    const ing = INGREDIENTS[ingKey];
    if (!ing) return;

    const card = document.createElement("button");
    card.type = "button";
    card.id = `ing-card-${ingKey}`;
    card.className = `flex-1 py-1.5 sm:py-3.5 px-2 sm:px-3 rounded-lg sm:rounded-xl border-2 flex flex-col items-center justify-center transition-all duration-150 ${ing.color} ${selectedIngredient === ingKey ? 'ring-2 sm:ring-4 ring-purple-500 scale-105' : 'border-slate-800 opacity-80'}`;
    card.innerHTML = `
      <span class="text-lg sm:text-3xl mb-0.5 sm:mb-1">${ing.emoji}</span>
      <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wider">${ing.name}</span>
    `;

    card.addEventListener("click", () => {
      selectIngredient(ingKey);
    });

    elIngredientsContainer.appendChild(card);
  });
}

// Perform drop ingredient action
function handleDropAction() {
  if (!selectedIngredient || isSpectator) return;

  const timestamp = Date.now();
  
  sdk.broadcast('drop_ingredient', { 
    action: 'drop_ingredient', 
    ingredient: selectedIngredient, 
    timestamp: timestamp 
  });

  // Visually animate local slot drop immediately
  const sortedPlayers = players.slice().sort((a, b) => a.id.localeCompare(b.id));
  const selfIndex = sortedPlayers.findIndex(p => p.id === localUserId);
  const slotIdx = (players.length <= 1) ? 1 : (selfIndex === 0 ? 1 : 2);
  visualizeDropSlot(slotIdx, selectedIngredient);

  // If leader, process drop directly
  if (isLeader) {
    processDropForLeader(localUserId || 'leader_local', selectedIngredient, timestamp);
  }
}

// Click on Drop Ingredient Button
elBtnDrop.addEventListener("click", () => {
  handleDropAction();
});

// Keyboard Controls for rapid timing arcade gameplay
window.addEventListener("keydown", (e) => {
  if (isSpectator) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (e.key === '1' && assignedIngredients[0]) {
    selectIngredient(assignedIngredients[0]);
    handleDropAction();
  } else if (e.key === '2' && assignedIngredients[1]) {
    selectIngredient(assignedIngredients[1]);
    handleDropAction();
  } else if (e.key === '3' && assignedIngredients[2]) {
    selectIngredient(assignedIngredients[2]);
    handleDropAction();
  } else if (e.key === '4' && assignedIngredients[3]) {
    selectIngredient(assignedIngredients[3]);
    handleDropAction();
  } else if ((e.key === ' ' || e.key === 'Enter') && selectedIngredient) {
    e.preventDefault();
    handleDropAction();
  }
});

// Visualize drop action in slots
function visualizeDropSlot(playerNum, ingredient) {
  const slotVisual = playerNum === 1 ? elSlotP1Visual : elSlotP2Visual;
  const ingInfo = INGREDIENTS[ingredient] || { name: ingredient, emoji: "🔮" };
  
  slotVisual.innerHTML = `
    <span class="text-xl sm:text-3xl animate-bounce">${ingInfo.emoji}</span>
    <span class="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-300 mt-0.5 sm:mt-1">${ingInfo.name}</span>
    <div class="absolute inset-0 bg-purple-500/20 border-2 border-purple-500 rounded-xl sm:rounded-2xl animate-ping opacity-60"></div>
  `;
  slotVisual.className = "w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl border-2 border-purple-500 bg-slate-900 flex flex-col items-center justify-center relative overflow-hidden transition-all duration-300";
}

// Clear drop slots back to empty state
function clearDropSlots() {
  [elSlotP1Visual, elSlotP2Visual].forEach(slot => {
    slot.innerHTML = `<span class="text-xl sm:text-3xl filter grayscale opacity-40">🪹</span>`;
    slot.className = "w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl border-2 border-dashed border-slate-700 bg-slate-900/40 flex flex-col items-center justify-center transition-all duration-300 relative overflow-hidden group";
  });
}

// Leader State Management
function selectNewRecipeTarget() {
  const randIndex = Math.floor(Math.random() * RECIPES.length);
  currentRecipeTarget = RECIPES[randIndex];
  currentRecipe = currentRecipeTarget.ingredients;
}

function commitCurrentState() {
  sdk.commitState({
    score: score,
    streak: streak,
    currentRecipeTarget: currentRecipeTarget,
    lastResult: lastResult
  });
}

// Leader arbitration algorithm (<300ms timing window)
function processDropForLeader(playerId, ingredient, timestamp) {
  // Check for other player's pending drop, or same player drop in solo mode
  let targetPlayerId = Object.keys(activeDrops).find(id => id !== playerId);
  if (players.length <= 1 && activeDrops[playerId]) {
    targetPlayerId = playerId;
  }

  if (targetPlayerId && activeDrops[targetPlayerId]) {
    const pendingDrop = activeDrops[targetPlayerId];
    const timeDiff = Math.abs(timestamp - pendingDrop.timestamp);

    if (timeDiff <= 300) {
      clearTimeout(pendingDrop.timeoutId);

      const ing1 = pendingDrop.ingredient;
      const ing2 = ingredient;

      // Check if drop pair matches recipe requirements
      const matched = (currentRecipe.includes(ing1) && currentRecipe.includes(ing2) && ing1 !== ing2);

      if (matched) {
        // SUCCESS
        score += 100;
        streak += 1;
        lastResult = {
          success: true,
          element: currentRecipeTarget.target,
          emoji: currentRecipeTarget.emoji,
          ing1: ing1,
          ing2: ing2,
          timeDiff: timeDiff,
          timestamp: Date.now()
        };
        selectNewRecipeTarget();
      } else {
        // FAIL (incorrect ingredient combination)
        streak = 0;
        lastResult = {
          success: false,
          reason: 'wrong_ingredients',
          ing1: ing1,
          ing2: ing2,
          timeDiff: timeDiff,
          timestamp: Date.now()
        };
      }

      delete activeDrops[targetPlayerId];
      if (activeDrops[playerId]) {
        delete activeDrops[playerId];
      }

      commitCurrentState();
      triggerVisualResult(lastResult);
      updateUI();

      if (score >= 500) {
        sdk.endSession({ score: score, victory: true });
      }
      return;
    }
  }

  // Set 300ms window timeout for current drop
  if (activeDrops[playerId]) {
    clearTimeout(activeDrops[playerId].timeoutId);
  }

  const timeoutId = setTimeout(() => {
    if (activeDrops[playerId] && activeDrops[playerId].timestamp === timestamp) {
      streak = 0;
      lastResult = {
        success: false,
        reason: 'timeout',
        ing1: ingredient,
        timeDiff: null,
        timestamp: Date.now()
      };
      delete activeDrops[playerId];
      commitCurrentState();
      triggerVisualResult(lastResult);
      updateUI();
    }
  }, 300);

  activeDrops[playerId] = {
    ingredient: ingredient,
    timestamp: timestamp,
    timeoutId: timeoutId
  };
}

// Receive broadcasts (PEER_ACTION)
sdk.on('PEER_ACTION', (payload) => {
  console.log("PEER_ACTION parsed:", payload);
  if (!payload) return;

  let action = null;
  let ingredient = null;
  let timestamp = null;
  const senderId = payload.sender_id;

  if (payload.action_type && typeof payload.action_type === 'object') {
    action = payload.action_type.action;
    ingredient = payload.action_type.ingredient;
    timestamp = payload.action_type.timestamp;
  } else if (payload.action_type === 'drop_ingredient') {
    action = payload.action_type;
    if (payload.data) {
      ingredient = payload.data.ingredient;
      timestamp = payload.data.timestamp;
    }
  } else if (payload.action === 'drop_ingredient') {
    action = payload.action;
    ingredient = payload.ingredient || (payload.data ? payload.data.ingredient : null);
    timestamp = payload.timestamp || (payload.data ? payload.data.timestamp : null);
  } else if (payload.data && payload.data.action === 'drop_ingredient') {
    action = payload.data.action;
    ingredient = payload.data.ingredient;
    timestamp = payload.data.timestamp;
  }

  if (action === 'drop_ingredient' && ingredient) {
    const sortedPlayers = players.slice().sort((a, b) => a.id.localeCompare(b.id));
    const senderIdx = sortedPlayers.findIndex(p => p.id === senderId);
    const slotIdx = (players.length <= 1) ? 1 : (senderIdx === 0 ? 1 : 2);

    if (senderId !== localUserId) {
      visualizeDropSlot(slotIdx, ingredient);
      playSound('drop');
    }

    if (isLeader && senderId !== localUserId) {
      processDropForLeader(senderId, ingredient, timestamp || Date.now());
    }
  }
});

// Receive networked state (NETWORK_STATE)
sdk.on('NETWORK_STATE', (payload) => {
  console.log("NETWORK_STATE update received:", payload);
  if (!payload || !payload.state) return;

  const state = payload.state;
  
  score = state.score !== undefined ? state.score : score;
  streak = state.streak !== undefined ? state.streak : streak;
  
  if (state.currentRecipeTarget) {
    currentRecipeTarget = state.currentRecipeTarget;
    currentRecipe = currentRecipeTarget.ingredients;
  }

  if (state.lastResult && (!lastResult || state.lastResult.timestamp !== lastResult.timestamp)) {
    triggerVisualResult(state.lastResult);
  }
  
  lastResult = state.lastResult;
  updateUI();
});

// Render UI based on latest state variables
function updateUI() {
  elScoreVal.textContent = score;
  elStreakVal.textContent = streak;

  if (currentRecipeTarget) {
    elRecipeLoading.classList.add("hidden");
    elRecipeContent.classList.remove("hidden");
    elRecipeTargetName.textContent = currentRecipeTarget.target;
    
    const ing1Data = getIngredientDisplay(currentRecipe[0]);
    const ing2Data = getIngredientDisplay(currentRecipe[1]);
    
    elRecipeIng1.textContent = `${ing1Data.emoji} ${ing1Data.name}`;
    elRecipeIng2.textContent = `${ing2Data.emoji} ${ing2Data.name}`;
  }

  if (score >= 500) {
    elGameOverModal.classList.remove("hidden");
    elFinalScore.textContent = score;
  }
}

// Trigger animations & effects on success/fail state updates
function triggerVisualResult(result) {
  if (!result) return;

  if (result.success) {
    playSound('success');

    const floatEl = document.createElement("div");
    floatEl.className = "floating-crafted text-center flex flex-col items-center justify-center";
    floatEl.innerHTML = `
      <span class="text-6xl filter drop-shadow-[0_0_15px_rgba(251,191,36,0.8)]">${result.emoji}</span>
      <span class="text-sm font-bold text-amber-300 mt-2 bg-slate-900/80 px-2 py-0.5 rounded border border-amber-500/30">${result.element}</span>
      <span class="text-xs font-bold text-emerald-400">+100 очков</span>
    `;
    elFxLayer.appendChild(floatEl);

    elCauldronLiquid.style.fill = "#fbbf24";
    elCauldronSvg.classList.add("scale-110");
    elCauldronSvg.style.filter = "drop-shadow(0 0 35px rgba(251, 191, 36, 0.9))";

    elTimingMarker.style.left = "50%";
    elTimingMarker.style.opacity = "1";
    elTimingMarker.className = "absolute top-0 bottom-0 w-1.5 bg-emerald-400 shadow-[0_0_12px_#34d399] left-1/2 -translate-x-1/2 transition-all duration-300";
    elTimingLabel.textContent = `УСПЕХ! Разница: ${result.timeDiff}мс`;
    elTimingLabel.className = "absolute inset-0 flex items-center justify-center text-xs font-bold text-emerald-400 pointer-events-none";
    elTimingStatus.textContent = `Отличный тайминг: <300мс`;
    elTimingStatus.className = "font-semibold text-emerald-400";

    spawnCauldronBubbles("#fbbf24", 15);

    setTimeout(() => {
      elCauldronLiquid.style.fill = "#a855f7";
      elCauldronSvg.classList.remove("scale-110");
      elCauldronSvg.style.filter = "";
      floatEl.remove();
      clearDropSlots();
    }, 1800);

  } else {
    playSound('fail');

    const smokeEl = document.createElement("div");
    smokeEl.className = "smoke-cloud";
    elFxLayer.appendChild(smokeEl);

    elGameMain.classList.add("shake");

    elCauldronLiquid.style.fill = "#64748b";
    elCauldronSvg.style.filter = "drop-shadow(0 0 20px rgba(100, 116, 139, 0.6))";

    if (result.reason === 'timeout') {
      elTimingMarker.style.opacity = "0";
      elTimingLabel.textContent = "ПРОМАХ! Тайм-аут (>300мс)";
      elTimingLabel.className = "absolute inset-0 flex items-center justify-center text-xs font-semibold text-rose-500 pointer-events-none";
      elTimingStatus.textContent = "Превышено окно ожидания";
      elTimingStatus.className = "font-semibold text-rose-500";
    } else {
      const distPct = Math.min(95, 50 + (result.timeDiff > 300 ? 40 : 15));
      elTimingMarker.style.left = `${distPct}%`;
      elTimingMarker.style.opacity = "1";
      elTimingMarker.className = "absolute top-0 bottom-0 w-1 bg-rose-500 shadow-[0_0_10px_#ef4444] -translate-x-1/2 transition-all duration-300";
      
      const details = result.reason === 'wrong_ingredients' ? "Не те стихии" : `Не синхронно (${result.timeDiff}мс)`;
      elTimingLabel.textContent = `ПРОМАХ! ${details}`;
      elTimingLabel.className = "absolute inset-0 flex items-center justify-center text-xs font-semibold text-rose-500 pointer-events-none";
      elTimingStatus.textContent = result.reason === 'wrong_ingredients' ? "Неверный рецепт" : `Опоздание: >300мс`;
      elTimingStatus.className = "font-semibold text-rose-500";
    }

    setTimeout(() => {
      elCauldronLiquid.style.fill = "#a855f7";
      elCauldronSvg.style.filter = "";
      elGameMain.classList.remove("shake");
      smokeEl.remove();
      clearDropSlots();
    }, 1500);
  }
}

// Generate floating bubble effect
function spawnCauldronBubbles(colorHex, count) {
  elCauldronBubbles.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const bubble = document.createElement("div");
    bubble.className = "cauldron-bubble";
    bubble.style.color = colorHex;
    bubble.style.left = `${20 + Math.random() * 60}%`;
    bubble.style.width = `${4 + Math.random() * 8}px`;
    bubble.style.height = bubble.style.width;
    bubble.style.animationDelay = `${Math.random() * 0.5}s`;
    bubble.style.animationDuration = `${1 + Math.random() * 1.5}s`;
    elCauldronBubbles.appendChild(bubble);
  }
}
