"use strict";

/**
 * Harbor Manager — 2D Port Simulation
 * Level 1: Calm Bay (Tutorial) — 4 ships, 2 cranes, 90s timer, no hazards
 * Level 2: Busy Port (Challenge) — 7 ships, 2 cranes, 105s timer, reef/buoy hazards
 */

const CONFIG = {
  WIDTH: 960,
  HEIGHT: 560,
  PIER_X: 740,
  SHIP_RADIUS: 22,
  CARGO_COLORS: [
    { id: "blue", label: "BLUE", fill: "#38bdf8", stroke: "#bae6fd" },
    { id: "orange", label: "ORANGE", fill: "#fb923c", stroke: "#fed7aa" },
    { id: "green", label: "GREEN", fill: "#34d399", stroke: "#a7f3d0" },
  ],
};

const LEVELS = [
  {
    id: 1,
    name: "Calm Bay",
    difficulty: "Tutorial",
    timeLimit: 90,
    totalShips: 4,
    spawnInterval: 6.0,
    shipSpeed: 68,
    cargoDuration: 3.2,
    craneCount: 2,
    hazards: [],
  },
  {
    id: 2,
    name: "Busy Port",
    difficulty: "Challenge",
    timeLimit: 105,
    totalShips: 7,
    spawnInterval: 4.5,
    shipSpeed: 84,
    cargoDuration: 3.8,
    craneCount: 2,
    hazards: [
      { id: "hz-1", x: 360, y: 185, radius: 22, label: "REEF" },
      { id: "hz-2", x: 460, y: 385, radius: 22, label: "BUOY" },
    ],
  },
];

const hasDOM = typeof document !== "undefined";
const canvas = hasDOM ? document.getElementById("gameCanvas") : null;
const ctx = canvas ? canvas.getContext("2d") : null;

const ui = hasDOM
  ? {
      levelBadge: document.getElementById("levelBadge"),
      levelSubtitle: document.getElementById("levelSubtitle"),
      hudScore: document.getElementById("hudScore"),
      hudTimer: document.getElementById("hudTimer"),
      hudShips: document.getElementById("hudShips"),
      hudCranes: document.getElementById("hudCranes"),
      hudCombo: document.getElementById("hudCombo"),
      pauseBtn: document.getElementById("pauseBtn"),
      levelsBtn: document.getElementById("levelsBtn"),
      restartBtn: document.getElementById("restartBtn"),
      menuOverlay: document.getElementById("menuOverlay"),
      playBtn: document.getElementById("playBtn"),
      pauseOverlay: document.getElementById("pauseOverlay"),
      resumeBtn: document.getElementById("resumeBtn"),
      pauseRestartBtn: document.getElementById("pauseRestartBtn"),
      pauseMenuBtn: document.getElementById("pauseMenuBtn"),
      levelSelectOverlay: document.getElementById("levelSelectOverlay"),
      selectLvl1Btn: document.getElementById("selectLvl1Btn"),
      selectLvl2Btn: document.getElementById("selectLvl2Btn"),
      closeLevelsBtn: document.getElementById("closeLevelsBtn"),
      resultOverlay: document.getElementById("resultOverlay"),
      resultCard: document.getElementById("resultCard"),
      resultTitle: document.getElementById("resultTitle"),
      resultBody: document.getElementById("resultBody"),
      nextLevelBtn: document.getElementById("nextLevelBtn"),
      retryBtn: document.getElementById("retryBtn"),
    }
  : null;

let state = null;
let lastTime = 0;

function createBerths() {
  return [
    { id: "berth-0", x: 755, y: 70, w: 175, h: 110, colorId: "blue", occupiedBy: null },
    { id: "berth-1", x: 755, y: 225, w: 175, h: 110, colorId: "orange", occupiedBy: null },
    { id: "berth-2", x: 755, y: 380, w: 175, h: 110, colorId: "green", occupiedBy: null },
  ];
}

function createCranes(count) {
  const cranes = [];
  for (let i = 0; i < count; i++) {
    cranes.push({
      id: `crane-${i}`,
      x: 880,
      y: 145 + i * 240,
      assignedShipId: null,
      armAngle: Math.PI,
    });
  }
  return cranes;
}

function createLevelState(levelIndex) {
  const idx = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
  const spec = LEVELS[idx];
  return {
    levelIndex: idx,
    levelId: spec.id,
    levelName: spec.name,
    difficulty: spec.difficulty,
    timeLeft: spec.timeLimit,
    score: 0,
    combo: 1,
    totalShips: spec.totalShips,
    spawnedCount: 0,
    completedCount: 0,
    spawnTimer: 0.6,
    animTime: 0,
    outcome: "playing", // "playing" | "won" | "lost"
    paused: false,
    selectedShipId: null,
    berths: createBerths(),
    cranes: createCranes(spec.craneCount),
    hazards: spec.hazards.map((h) => ({ ...h })),
    ships: [],
    nextShipSeq: 1,
  };
}

function hideAllOverlays() {
  if (!hasDOM) return;
  ui.menuOverlay.classList.add("hidden");
  ui.pauseOverlay.classList.add("hidden");
  ui.levelSelectOverlay.classList.add("hidden");
  ui.resultOverlay.classList.add("hidden");
}

function startLevel(levelIndex) {
  state = createLevelState(levelIndex);
  hideAllOverlays();
  updateHUD();
}

function pauseGame() {
  if (!state || state.outcome !== "playing") return;
  state.paused = true;
  if (hasDOM) ui.pauseOverlay.classList.remove("hidden");
  updateHUD();
}

function resumeGame() {
  if (!state) return;
  state.paused = false;
  if (hasDOM) ui.pauseOverlay.classList.add("hidden");
  updateHUD();
}

function togglePause() {
  if (!state || state.outcome !== "playing") return;
  if (state.paused) resumeGame();
  else pauseGame();
}

function showMainMenu() {
  if (state) state.paused = true;
  hideAllOverlays();
  if (hasDOM) ui.menuOverlay.classList.remove("hidden");
  updateHUD();
}

function restartLevel() {
  const idx = state ? state.levelIndex : 0;
  startLevel(idx);
}

function spawnShip() {
  const spec = LEVELS[state.levelIndex];
  const colorSpec = CONFIG.CARGO_COLORS[state.spawnedCount % CONFIG.CARGO_COLORS.length];
  const laneY = 100 + ((state.spawnedCount * 137) % 360);
  state.spawnedCount += 1;
  state.ships.push({
    id: `ship-${state.nextShipSeq++}`,
    x: 42,
    y: laneY,
    targetX: 185,
    targetY: laneY,
    angle: 0,
    radius: CONFIG.SHIP_RADIUS,
    speed: spec.shipSpeed,
    colorId: colorSpec.id,
    fill: colorSpec.fill,
    stroke: colorSpec.stroke,
    status: "sailing", // "sailing" | "docked" | "loading" | "departing"
    berthId: null,
    cargoProgress: 0,
    cargoDuration: spec.cargoDuration,
  });
}

function assignShipToBerth(ship, berth) {
  if (!ship || !berth || berth.occupiedBy || ship.colorId !== berth.colorId) return false;
  if (ship.berthId) {
    const prev = state.berths.find((b) => b.id === ship.berthId);
    if (prev) prev.occupiedBy = null;
  }
  ship.berthId = berth.id;
  berth.occupiedBy = ship.id;
  ship.targetX = berth.x + berth.w * 0.44;
  ship.targetY = berth.y + berth.h * 0.5;
  return true;
}

function assignCraneToShip(ship) {
  if (!ship || ship.status !== "docked") return false;
  const freeCrane = state.cranes.find((c) => !c.assignedShipId);
  if (!freeCrane) return false;
  freeCrane.assignedShipId = ship.id;
  ship.status = "loading";
  return true;
}

function triggerEnd(won, reason) {
  if (!state || state.outcome !== "playing") return;
  state.outcome = won ? "won" : "lost";
  if (!hasDOM) return;
  ui.resultOverlay.classList.remove("hidden");
  ui.resultCard.classList.toggle("lose", !won);
  if (won) {
    const hasNext = state.levelIndex < LEVELS.length - 1;
    ui.resultTitle.textContent = hasNext ? `LEVEL ${state.levelId} CLEARED!` : "HARBOR MASTER!";
    ui.resultBody.textContent = `${reason} Final Score: ${state.score}`;
    ui.nextLevelBtn.classList.toggle("hidden", !hasNext);
  } else {
    ui.resultTitle.textContent = "HARBOR INCIDENT";
    ui.resultBody.textContent = reason;
    ui.nextLevelBtn.classList.add("hidden");
  }
}

function update(dt) {
  if (!state || state.paused || state.outcome !== "playing") return;
  const spec = LEVELS[state.levelIndex];
  state.animTime += dt;
  state.timeLeft = Math.max(0, state.timeLeft - dt);

  if (state.timeLeft <= 0) {
    triggerEnd(false, "Time ran out before all cargo operations finished.");
    return;
  }

  // Spawn incoming ships
  if (state.spawnedCount < state.totalShips) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnShip();
      state.spawnTimer = spec.spawnInterval;
    }
  }

  // Update ships
  for (let i = state.ships.length - 1; i >= 0; i--) {
    const s = state.ships[i];
    if (s.status === "sailing" || s.status === "departing") {
      const dx = s.targetX - s.x;
      const dy = s.targetY - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 3) {
        const step = Math.min(dist, s.speed * dt);
        s.x += (dx / dist) * step;
        s.y += (dy / dist) * step;
        s.angle = Math.atan2(dy, dx);
      } else if (s.status === "sailing" && s.berthId) {
        s.status = "docked";
        s.angle = 0;
      } else if (s.status === "departing") {
        state.ships.splice(i, 1);
        state.completedCount += 1;
        state.score += 200 * state.combo;
        state.combo = Math.min(5, state.combo + 1);
        if (state.completedCount >= state.totalShips) {
          state.score += Math.round(state.timeLeft * 5);
          triggerEnd(true, "All ships loaded and departed safely!");
          return;
        }
      }
    } else if (s.status === "loading") {
      s.cargoProgress += dt / s.cargoDuration;
      if (s.cargoProgress >= 1) {
        s.cargoProgress = 1;
        s.status = "departing";
        s.targetX = -50;
        s.targetY = s.y;
        const berth = state.berths.find((b) => b.id === s.berthId);
        if (berth) berth.occupiedBy = null;
        s.berthId = null;
        const crane = state.cranes.find((c) => c.assignedShipId === s.id);
        if (crane) crane.assignedShipId = null;
        state.score += 100;
      }
    }
  }

  // Ship-to-ship & ship-to-hazard collision detection
  for (let i = 0; i < state.ships.length; i++) {
    const a = state.ships[i];
    for (let j = i + 1; j < state.ships.length; j++) {
      const b = state.ships[j];
      if (a.status === "docked" && b.status === "docked") continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < a.radius + b.radius - 4) {
        triggerEnd(false, "Two ships collided in the harbor!");
        return;
      }
    }
    for (const hz of state.hazards) {
      const d = Math.hypot(a.x - hz.x, a.y - hz.y);
      if (d < a.radius + hz.radius - 2) {
        triggerEnd(false, "A ship struck a harbor hazard!");
        return;
      }
    }
  }

  // Update crane arm animation
  for (const c of state.cranes) {
    if (c.assignedShipId) {
      const targetShip = state.ships.find((s) => s.id === c.assignedShipId);
      if (targetShip) {
        c.armAngle = Math.atan2(targetShip.y - c.y, targetShip.x - c.x);
      }
    } else {
      c.armAngle = Math.PI;
    }
  }
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function updateHUD() {
  if (!hasDOM || !state) return;
  ui.levelBadge.textContent = `LVL ${state.levelId} / ${LEVELS.length}`;
  ui.levelSubtitle.textContent = `${state.levelName} (${state.difficulty})`;
  ui.hudScore.textContent = `${state.score}`;
  ui.hudTimer.textContent = formatTime(state.timeLeft);
  ui.hudShips.textContent = `${state.completedCount} / ${state.totalShips}`;
  const freeCranes = state.cranes.filter((c) => !c.assignedShipId).length;
  ui.hudCranes.textContent = `${freeCranes} FREE`;
  ui.hudCombo.textContent = `x${state.combo}`;
  ui.pauseBtn.textContent = state.paused ? "Resume" : "Pause";
}

function render() {
  if (!ctx || !state) return;
  ctx.clearRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  // Ocean background & subtle wave lines
  ctx.fillStyle = "#082f49";
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
  ctx.strokeStyle = "rgba(186, 230, 253, 0.08)";
  ctx.lineWidth = 2;
  for (let y = 40; y < CONFIG.HEIGHT; y += 52) {
    const offset = Math.sin(state.animTime * 1.5 + y * 0.05) * 12;
    ctx.beginPath();
    ctx.moveTo(20 + offset, y);
    ctx.lineTo(CONFIG.PIER_X - 30 + offset, y);
    ctx.stroke();
  }

  // Harbor Quayside / Pier
  ctx.fillStyle = "#334155";
  ctx.fillRect(CONFIG.PIER_X, 0, CONFIG.WIDTH - CONFIG.PIER_X, CONFIG.HEIGHT);
  ctx.fillStyle = "#475569";
  ctx.fillRect(CONFIG.PIER_X, 0, 10, CONFIG.HEIGHT);

  // Berths
  for (const b of state.berths) {
    const color = CONFIG.CARGO_COLORS.find((c) => c.id === b.colorId);
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = color.fill;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = color.stroke;
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.fillText(`${color.label} BERTH`, b.x + 12, b.y + 20);
  }

  // Hazards
  for (const hz of state.hazards) {
    ctx.beginPath();
    ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ef4444";
    ctx.stroke();
    ctx.fillStyle = "#fecaca";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(hz.label, hz.x, hz.y + 4);
    ctx.textAlign = "left";
  }

  // Ships
  for (const s of state.ships) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    if (s.id === state.selectedShipId) {
      ctx.beginPath();
      ctx.arc(0, 0, s.radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-24, -14, 48, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = s.fill;
    ctx.fillRect(-14, -8, 22, 16);
    ctx.restore();

    if (s.status === "loading") {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(s.x - 20, s.y - 30, 40, 6);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(s.x - 20, s.y - 30, 40 * s.cargoProgress, 6);
    }
  }

  // Cranes
  for (const c of state.cranes) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = c.assignedShipId ? "#fbbf24" : "#94a3b8";
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(c.armAngle);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(0, -4, 64, 8);
    ctx.restore();
  }
}

function handleCanvasClick(evt) {
  if (!state || state.paused || state.outcome !== "playing") return;
  const rect = canvas.getBoundingClientRect();
  const x = ((evt.clientX - rect.left) / rect.width) * CONFIG.WIDTH;
  const y = ((evt.clientY - rect.top) / rect.height) * CONFIG.HEIGHT;

  // 1. Check if clicked a ship
  const clickedShip = state.ships.find((s) => Math.hypot(s.x - x, s.y - y) <= s.radius + 8);
  if (clickedShip) {
    if (clickedShip.status === "docked") {
      assignCraneToShip(clickedShip);
    } else {
      state.selectedShipId = clickedShip.id;
    }
    return;
  }

  // 2. If a ship is selected, check if clicked a berth or open water
  const selected = state.ships.find((s) => s.id === state.selectedShipId);
  if (selected && selected.status === "sailing") {
    const clickedBerth = state.berths.find(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
    );
    if (clickedBerth) {
      assignShipToBerth(selected, clickedBerth);
      state.selectedShipId = null;
    } else if (x < CONFIG.PIER_X - 20) {
      selected.targetX = x;
      selected.targetY = y;
    }
  }
}

function gameLoop(ts) {
  if (!lastTime) lastTime = ts;
  const dt = Math.min(0.05, (ts - lastTime) / 1000);
  lastTime = ts;
  update(dt);
  updateHUD();
  render();
  if (typeof requestAnimationFrame !== "undefined") {
    requestAnimationFrame(gameLoop);
  }
}

if (hasDOM) {
  canvas.addEventListener("click", handleCanvasClick);
  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "p" || e.key === "Escape") togglePause();
  });
  ui.playBtn.addEventListener("click", () => startLevel(0));
  ui.pauseBtn.addEventListener("click", togglePause);
  ui.resumeBtn.addEventListener("click", resumeGame);
  ui.pauseRestartBtn.addEventListener("click", restartLevel);
  ui.pauseMenuBtn.addEventListener("click", showMainMenu);
  ui.levelsBtn.addEventListener("click", () => {
    if (state) state.paused = true;
    hideAllOverlays();
    ui.levelSelectOverlay.classList.remove("hidden");
  });
  ui.selectLvl1Btn.addEventListener("click", () => startLevel(0));
  ui.selectLvl2Btn.addEventListener("click", () => startLevel(1));
  ui.closeLevelsBtn.addEventListener("click", () => {
    ui.levelSelectOverlay.classList.add("hidden");
    if (state && state.outcome === "playing") state.paused = false;
  });
  ui.restartBtn.addEventListener("click", restartLevel);
  ui.retryBtn.addEventListener("click", restartLevel);
  ui.nextLevelBtn.addEventListener("click", () => {
    if (state && state.levelIndex < LEVELS.length - 1) {
      startLevel(state.levelIndex + 1);
    }
  });
  state = createLevelState(0);
  state.paused = true;
  updateHUD();
  requestAnimationFrame(gameLoop);
} else {
  startLevel(0);
}

const HarborManagerAPI = {
  CONFIG,
  LEVELS,
  startLevel,
  restartLevel,
  pauseGame,
  resumeGame,
  togglePause,
  showMainMenu,
  spawnShip,
  assignShipToBerth,
  assignCraneToShip,
  step: update,
  getState: () => state,
};

if (typeof window !== "undefined") window.HarborManager = HarborManagerAPI;
if (typeof module !== "undefined" && module.exports) module.exports = HarborManagerAPI;
