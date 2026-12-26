const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const menu = document.getElementById("menu");
const gameScreen = document.getElementById("game");
const editorScreen = document.getElementById("editor");
const levelGrid = document.getElementById("levelGrid");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");
const levelName = document.getElementById("levelName");
const retryButton = document.getElementById("retryButton");
const modeBadge = document.getElementById("modeBadge");
const editorCanvas = document.getElementById("editorCanvas");
const editorCtx = editorCanvas.getContext("2d");

const levels = [
  {
    name: "Neon Start",
    subtitle: "Pierwszy rytm",
    accent: "#35e8ff",
    speed: 330,
    length: 5200,
    obstacles: [700, 1000, 1450, 1810, 2140, 2530, 2900, 3300, 3660, 4050, 4460, 4760],
    portals: [{ type: "speed", x: 2700 }]
  },
  {
    name: "Pulse Rush",
    subtitle: "Szybsze kroki",
    accent: "#ff4ba7",
    speed: 390,
    length: 6200,
    obstacles: [620, 880, 1180, 1510, 1740, 2050, 2380, 2700, 3000, 3370, 3750, 4050, 4410, 4700, 5100, 5480, 5800],
    portals: [{ type: "ship", x: 3200 }, { type: "gravity", x: 4300 }, { type: "speed", x: 5200 }]
  },
  {
    name: "Void Circuit",
    subtitle: "Bez tchu",
    accent: "#ffe56a",
    speed: 450,
    length: 7100,
    obstacles: [560, 820, 1050, 1380, 1650, 1980, 2200, 2520, 2810, 3100, 3420, 3700, 4080, 4360, 4650, 4930, 5260, 5580, 5900, 6200, 6500, 6780],
    portals: [{ type: "gravity", x: 2150 }, { type: "ship", x: 3900 }, { type: "speed", x: 5500 }]
  }
];

levels.push(
  { name: "Cyber Shift", subtitle: "Portale i grawitacja", accent: "#a78bfa", speed: 420, length: 6800,
    obstacles: [650, 980, 1300, 1650, 1980, 2350, 2750, 3050, 3400, 3800, 4180, 4550, 4950, 5300, 5650, 6100, 6450],
    portals: [{ type: "gravity", x: 1800 }, { type: "gravity", x: 4150 }, { type: "ship", x: 5100 }, { type: "speed", x: 5900 }] },
  { name: "Magenta Zone", subtitle: "Lot pod presją", accent: "#ff66d6", speed: 470, length: 7600,
    obstacles: [520, 900, 1280, 1580, 1900, 2250, 2600, 3000, 3350, 3720, 4100, 4450, 4820, 5200, 5580, 5980, 6350, 6700, 7100],
    portals: [{ type: "ship", x: 1200 }, { type: "ship", x: 3500 }, { type: "gravity", x: 4800 }, { type: "speed", x: 6200 }] },
  { name: "Final Frequency", subtitle: "Ultimatywny test", accent: "#35f0a0", speed: 500, length: 8600,
    obstacles: [500, 760, 1050, 1400, 1700, 2050, 2400, 2700, 3050, 3400, 3700, 4050, 4400, 4700, 5050, 5400, 5700, 6050, 6400, 6700, 7050, 7400, 7700, 8000, 8300],
    portals: [{ type: "speed", x: 2000 }, { type: "gravity", x: 3600 }, { type: "ship", x: 5000 }, { type: "speed", x: 6900 }, { type: "gravity", x: 7800 }] }
);

let unlocked = Number(localStorage.getItem("dashRunUnlocked") || 1);
let attempts = JSON.parse(localStorage.getItem("dashRunAttempts") || "{}");
let soundEnabled = true;
let selectedLevel = 0;
let running = false;
let dead = false;
let won = false;
let distance = 0;
let lastTime = 0;
let jumpQueued = false;
let shake = 0;
let practiceMode = false;
let currentLevel = null;
let gameMode = "cube";
let gravityDirection = 1;
let speedMultiplier = 1;
let holdJump = false;
let checkpointDistance = 0;
let checkpointY = 0;
let checkpointMode = "cube";
let checkpointGravity = 1;
let checkpointSpeed = 1;
let checkpointGrounded = true;
let checkpointPortals = new Set();
let activatedPortals = new Set();
let editorTool = "spike";
let customObjects = [];

const player = { x: 170, y: 0, size: 38, vy: 0, grounded: true, angle: 0 };

function renderMenu() {
  levelGrid.innerHTML = "";
  levels.forEach((level, index) => {
    const card = document.createElement("button");
    card.className = "level-card" + (index >= unlocked ? " locked" : "");
    card.style.setProperty("--accent", level.accent);
    card.innerHTML = `
      <span class="level-number">${String(index + 1).padStart(2, "0")}</span>
      <h2>${level.name}</h2>
      <p>${level.subtitle}</p>
      <span class="attempts">${attempts[index] ? `${attempts[index]} prób` : "Nowy"}</span>
    `;
    card.onclick = () => {
      if (index < unlocked) startLevel(index);
    };
    levelGrid.appendChild(card);
  });
  if (loadCustomLevel()) {
    const card = document.createElement("button");
    card.className = "level-card";
    card.style.setProperty("--accent", "#ffe56a");
    card.innerHTML = `<span class="level-number">✦</span><h2>Własny poziom</h2><p>Zapisany poziom</p>`;
    card.onclick = () => startLevel(-1);
    levelGrid.appendChild(card);
  }
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (editorScreen.classList.contains("active")) resizeEditor();
}

function groundY() {
  return canvas.clientHeight - 96;
}

function startLevel(index, practice = false) {
  selectedLevel = index;
  currentLevel = index < 0 ? loadCustomLevel() : levels[index];
  if (!currentLevel) return;
  practiceMode = practice;
  distance = 0;
  speedMultiplier = 1;
  gameMode = "cube";
  gravityDirection = 1;
  dead = false;
  won = false;
  running = true;
  player.y = groundY() - player.size;
  player.vy = 0;
  player.grounded = true;
  player.angle = 0;
  checkpointDistance = 0;
  checkpointY = groundY() - player.size;
  checkpointMode = "cube";
  checkpointGravity = 1;
  checkpointSpeed = 1;
  checkpointGrounded = true;
  checkpointPortals = new Set();
  activatedPortals = new Set();
  shake = 0;
  retryButton.hidden = true;
  retryButton.textContent = "SPRÓBUJ PONOWNIE";
  retryButton.onclick = () => {
    if (!won) startLevel(selectedLevel, practiceMode);
  };
  levelName.textContent = `${index < 0 ? "★" : `${index + 1}.`} ${currentLevel.name}`;
  modeBadge.hidden = !practiceMode;
  progressBar.style.width = "0%";
  progressText.textContent = "0%";
  menu.classList.remove("active");
  gameScreen.classList.add("active");
  resize();
  if (index >= 0) {
    attempts[index] = (attempts[index] || 0) + 1;
    localStorage.setItem("dashRunAttempts", JSON.stringify(attempts));
  }
  renderMenu();
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

function jump() {
  if (!running) return;
  holdJump = true;
  if (gameMode === "ship") {
    player.vy -= 420;
    return;
  }
  if (player.grounded) {
    player.vy = -760 * gravityDirection;
    player.grounded = false;
  } else {
    jumpQueued = true;
  }
}

function die() {
  if (dead) return;
  dead = true;
  running = false;
  shake = 18;
  retryButton.hidden = false;
  beep(70, .12, "sawtooth");
}

function finish() {
  if (won) return;
  won = true;
  running = false;
  retryButton.hidden = false;
  retryButton.textContent = "NASTĘPNY POZIOM";
  retryButton.onclick = () => {
    if (selectedLevel < 0) startLevel(-1);
    else startLevel(Math.min(selectedLevel + 1, levels.length - 1), practiceMode);
  };
  if (selectedLevel >= 0) {
    unlocked = Math.max(unlocked, Math.min(levels.length, selectedLevel + 2));
    localStorage.setItem("dashRunUnlocked", unlocked);
  }
  beep(440, .09, "square");
  setTimeout(() => beep(660, .12, "square"), 90);
  renderMenu();
}

function loop(now) {
  if (!gameScreen.classList.contains("active")) return;
  const dt = Math.min((now - lastTime) / 1000, .032);
  lastTime = now;

  const level = currentLevel;
  if (running) {
    distance += level.speed * speedMultiplier * dt;
    const ground = groundY() - player.size;
    if (gameMode === "ship") {
      if (holdJump) player.vy -= 1800 * dt * gravityDirection;
      player.vy += 520 * gravityDirection * dt;
      player.vy = Math.max(-520, Math.min(520, player.vy));
      player.y += player.vy * dt;
      player.angle = player.vy * .0015;
    } else {
      player.vy += 2100 * gravityDirection * dt;
      player.y += player.vy * dt;
      const boundary = gravityDirection === 1 ? ground : 72;
      if ((gravityDirection === 1 && player.y >= boundary) ||
          (gravityDirection === -1 && player.y <= boundary)) {
        player.y = boundary;
        player.vy = 0;
        player.grounded = checkpointGrounded;
        if (jumpQueued) {
          jumpQueued = false;
          player.vy = -760 * gravityDirection;
          player.grounded = false;
        }
      }
      if (!player.grounded) player.angle += 6.5 * dt;
      else player.angle = Math.round(player.angle / (Math.PI / 2)) * (Math.PI / 2);
    }

    activatePortals(level);
    checkCollisions(level);
    if (player.y > canvas.clientHeight + 90 || player.y < -100) die();
    if (distance >= level.length) finish();

    const percent = Math.min(100, Math.floor(distance / level.length * 100));
    progressBar.style.width = percent + "%";
    progressText.textContent = percent + "%";
  }

  draw(level);
  if (shake > 0) shake *= .82;
  if (running || dead || won) requestAnimationFrame(loop);
}

function checkCollisions(level) {
  const ground = groundY();
  const px = player.x;
  const py = player.y;
  for (const obstacle of (level.objects || level.obstacles.map(x => ({ type: "spike", x, h: x % 3 === 0 ? 74 : 48 })))) {
    const sx = obstacle.x - distance + px;
    const h = obstacle.h || 48;
    const overlaps = px + player.size - 7 > sx && px + 7 < sx + (obstacle.type === "block" ? 44 : 42);
    const hitsObstacle = obstacle.type === "block"
      ? py + player.size - 5 > ground - h && py + 5 < ground
      : py + player.size - 5 > ground - h && py + 5 < ground;
    if (overlaps && hitsObstacle) {
      if (practiceMode) {
        distance = checkpointDistance;
        player.y = checkpointY;
        player.vy = 0;
        player.grounded = true;
        gameMode = checkpointMode;
        gravityDirection = checkpointGravity;
        speedMultiplier = checkpointSpeed;
        activatedPortals = new Set(checkpointPortals);
      } else {
        die();
        return;
      }
    }
  }
}

function activatePortals(level) {
  (level.portals || []).forEach((portal, index) => {
    const screenX = portal.x - distance + player.x;
    if (activatedPortals.has(index) || Math.abs(screenX - player.x) > 24) return;
    activatedPortals.add(index);
    if (portal.type === "ship") {
      gameMode = "ship";
      beep(520, .07, "square");
    } else if (portal.type === "cube") {
      gameMode = "cube";
      player.vy = 0;
    } else if (portal.type === "gravity") {
      gravityDirection *= -1;
      player.vy = 0;
      player.grounded = false;
      beep(330, .08, "triangle");
    } else if (portal.type === "speed") {
      speedMultiplier = portal.multiplier || 1.25;
      beep(650, .08, "square");
    }
  });
}

function draw(level) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  ctx.save();
  if (shake > .5) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#11183e");
  bg.addColorStop(.68, "#0b1029");
  bg.addColorStop(1, "#080b19");
  ctx.fillStyle = bg;
  ctx.fillRect(-30, -30, w + 60, h + 60);

  ctx.strokeStyle = "rgba(53,232,255,.08)";
  ctx.lineWidth = 1;
  const gridOffset = -(distance * .35) % 44;
  for (let x = gridOffset; x < w; x += 44) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, groundY()); ctx.stroke();
  }
  for (let y = 20; y < groundY(); y += 44) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  for (let i = 0; i < 15; i++) {
    const x = ((i * 180 - distance * .12) % (w + 300) + (w + 300)) % (w + 300) - 100;
    const y = 100 + (i * 71) % Math.max(180, groundY() - 150);
    ctx.globalAlpha = .25 + (i % 3) * .12;
    ctx.fillStyle = i % 2 ? level.accent : "#ffffff";
    ctx.fillRect(x, y, i % 3 === 0 ? 3 : 1, i % 3 === 0 ? 3 : 1);
  }
  ctx.globalAlpha = 1;

  const ground = groundY();
  ctx.fillStyle = "#090b1d";
  ctx.fillRect(0, ground, w, h - ground);
  ctx.fillStyle = level.accent;
  ctx.fillRect(0, ground - 3, w, 3);
  ctx.shadowColor = level.accent;
  ctx.shadowBlur = 18;
  ctx.fillRect(0, ground, w, 2);
  ctx.shadowBlur = 0;

  for (const portal of (level.portals || [])) {
    const x = portal.x - distance + player.x;
    if (x < -60 || x > w + 60) continue;
    const colors = { gravity: "#a78bfa", ship: "#35f0a0", speed: "#ffe56a", cube: "#35e8ff" };
    const portalY = gravityDirection === 1 ? ground - 110 : 82;
    ctx.fillStyle = colors[portal.type] || "#fff";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.fillRect(x, portalY, 18, 100);
    ctx.shadowBlur = 0;
  }

  const obstacles = level.objects || level.obstacles.map(x => ({ type: "spike", x, h: x % 3 === 0 ? 74 : 48 }));
  for (const obstacle of obstacles) {
    const x = obstacle.x - distance + player.x;
    if (x < -60 || x > w + 60) continue;
    const obstacleHeight = obstacle.h || 48;
    if (obstacle.type === "block") {
      ctx.fillStyle = "#252b62";
      ctx.fillRect(x, ground - obstacleHeight, 44, obstacleHeight);
      ctx.strokeStyle = level.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, ground - obstacleHeight, 44, obstacleHeight);
    } else {
      ctx.fillStyle = "#ff416c";
      ctx.shadowColor = "#ff416c";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x, ground);
      ctx.lineTo(x + 21, ground - obstacleHeight);
      ctx.lineTo(x + 42, ground);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ff9ab1";
      ctx.stroke();
    }
  }

  ctx.save();
  ctx.translate(player.x + player.size / 2, player.y + player.size / 2);
  ctx.rotate(gameMode === "ship" ? 0 : player.angle);
  ctx.shadowColor = level.accent;
  ctx.shadowBlur = 20;
  ctx.fillStyle = level.accent;
  if (gameMode === "ship") {
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-18, -16);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-18, 16);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-player.size / 2, -player.size / 2, player.size, player.size);
  }
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "white";
  ctx.lineWidth = 4;
  if (gameMode === "ship") {
    ctx.stroke();
  } else {
    ctx.strokeRect(-player.size / 2 + 2, -player.size / 2 + 2, player.size - 4, player.size - 4);
    ctx.fillStyle = "#0b1029";
    ctx.fillRect(-10, -10, 8, 8);
    ctx.fillRect(3, 3, 8, 8);
  }
  ctx.restore();

  if (won) {
    ctx.fillStyle = "rgba(7,10,28,.72)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = '40px "Black Ops One", Impact';
    ctx.fillText("POZIOM UKOŃCZONY", w / 2, h / 2);
  }
  ctx.restore();
}

function beep(frequency, duration, type) {
  if (!soundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const audio = new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.035, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + duration);
  } catch (_) {}
}

function openEditor() {
  running = false;
  menu.classList.remove("active");
  gameScreen.classList.remove("active");
  editorScreen.classList.add("active");
  const saved = loadCustomLevel();
  customObjects = saved ? [...saved.objects, ...saved.portals.map((portal) => ({
    type: `portal${portal.type[0].toUpperCase()}${portal.type.slice(1)}`,
    x: portal.x
  }))] : [];
  drawEditor();
}

function drawEditor() {
  const width = editorCanvas.clientWidth;
  const height = editorCanvas.clientHeight;
  if (!width || !height) return;
  const length = Number(document.getElementById("editorLength").value);
  const scale = width / length;
  editorCtx.clearRect(0, 0, width, height);
  editorCtx.fillStyle = "#090d21";
  editorCtx.fillRect(0, 0, width, height);
  editorCtx.strokeStyle = "rgba(53,232,255,.08)";
  for (let x = 0; x < width; x += 44) {
    editorCtx.beginPath(); editorCtx.moveTo(x, 0); editorCtx.lineTo(x, height); editorCtx.stroke();
  }
  const ground = height - 96;
  editorCtx.fillStyle = "#090b1d";
  editorCtx.fillRect(0, ground, width, height - ground);
  editorCtx.fillStyle = "#35e8ff";
  editorCtx.fillRect(0, ground - 3, width, 3);
  customObjects.forEach((object) => {
    const x = object.x * scale;
    if (object.type === "spike") {
      editorCtx.fillStyle = "#ff416c";
      editorCtx.beginPath();
      editorCtx.moveTo(x, ground); editorCtx.lineTo(x + 21, ground - 48); editorCtx.lineTo(x + 42, ground);
      editorCtx.closePath(); editorCtx.fill();
    } else if (object.type === "block") {
      editorCtx.fillStyle = "#252b62";
      editorCtx.fillRect(x, ground - object.h, 44, object.h);
      editorCtx.strokeStyle = "#35e8ff";
      editorCtx.strokeRect(x, ground - object.h, 44, object.h);
    } else {
      const colors = { portalGravity: "#a78bfa", portalShip: "#35f0a0", portalSpeed: "#ffe56a" };
      editorCtx.fillStyle = colors[object.type] || "#fff";
      editorCtx.fillRect(x, ground - 110, 18, 100);
    }
  });
  editorCtx.fillStyle = "#35e8ff";
  editorCtx.fillRect(170, ground - 38, 38, 38);
}

function loadCustomLevel() {
  try {
    const saved = JSON.parse(localStorage.getItem("dashRunCustom"));
    if (!saved || !Array.isArray(saved.objects) || !Array.isArray(saved.portals)) return null;
    return saved;
  } catch (_) {
    return null;
  }
}

function saveCustomLevel() {
  const portalTypes = { portalGravity: "gravity", portalShip: "ship", portalSpeed: "speed" };
  const level = {
    name: "Własny poziom",
    subtitle: "Edytor",
    accent: "#ffe56a",
    speed: Number(document.getElementById("editorSpeed").value),
    length: Number(document.getElementById("editorLength").value),
    objects: customObjects.filter((object) => object.type === "spike" || object.type === "block"),
    portals: customObjects.filter((object) => portalTypes[object.type]).map((portal) => ({
      type: portalTypes[portal.type],
      x: portal.x
    }))
  };
  localStorage.setItem("dashRunCustom", JSON.stringify(level));
  renderMenu();
  beep(520, .08, "square");
  return level;
}

function resizeEditor() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  editorCanvas.width = editorCanvas.clientWidth * dpr;
  editorCanvas.height = editorCanvas.clientHeight * dpr;
  editorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawEditor();
}

editorCanvas.addEventListener("pointerdown", (event) => {
  const bounds = editorCanvas.getBoundingClientRect();
  const scale = editorCanvas.clientWidth / Number(document.getElementById("editorLength").value);
  const x = Math.round(((event.clientX - bounds.left) / scale) / 20) * 20;
  if (editorTool === "erase") {
    customObjects = customObjects.filter((object) => Math.abs(object.x - x) > 50);
  } else if (editorTool === "spike") {
    customObjects.push({ type: "spike", x, h: 48 });
  } else if (editorTool === "block") {
    customObjects.push({ type: "block", x, h: 56 });
  } else {
    customObjects.push({ type: editorTool, x });
  }
  drawEditor();
});

document.getElementById("editorTools").addEventListener("click", (event) => {
  const button = event.target.closest(".tool");
  if (!button) return;
  document.querySelectorAll(".tool").forEach((tool) => tool.classList.remove("active"));
  button.classList.add("active");
  editorTool = button.dataset.tool;
});

document.getElementById("editorSpeed").addEventListener("input", drawEditor);
document.getElementById("editorLength").addEventListener("input", drawEditor);
document.getElementById("saveCustomButton").addEventListener("click", saveCustomLevel);
document.getElementById("clearEditorButton").addEventListener("click", () => {
  customObjects = [];
  drawEditor();
});
document.getElementById("playCustomButton").addEventListener("click", () => {
  saveCustomLevel();
  startLevel(-1);
});
document.getElementById("practiceModeButton").addEventListener("click", () => {
  const index = Math.min(unlocked - 1, levels.length - 1);
  startLevel(index, true);
});
document.getElementById("editorButton").addEventListener("click", openEditor);

window.addEventListener("resize", resize);
document.addEventListener("keydown", (event) => {
  if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") {
    event.preventDefault();
    if (!event.repeat) jump();
  }
  if (event.code === "KeyR" && gameScreen.classList.contains("active")) startLevel(selectedLevel, practiceMode);
  if (event.code === "KeyP" && practiceMode && running) {
    checkpointDistance = distance;
    checkpointY = player.y;
    checkpointMode = gameMode;
    checkpointGravity = gravityDirection;
    checkpointSpeed = speedMultiplier;
    checkpointGrounded = player.grounded;
    checkpointPortals = new Set(activatedPortals);
    progressText.textContent = `CP ${Math.floor(distance / currentLevel.length * 100)}%`;
  }
});
document.addEventListener("keyup", (event) => {
  if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") holdJump = false;
});

canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  jump();
});
canvas.addEventListener("pointerup", () => { holdJump = false; });
canvas.addEventListener("pointercancel", () => { holdJump = false; });

document.getElementById("homeButton").onclick = () => {
  running = false;
  gameScreen.classList.remove("active");
  editorScreen.classList.remove("active");
  menu.classList.add("active");
  retryButton.hidden = true;
  retryButton.textContent = "SPRÓBUJ PONOWNIE";
};

document.getElementById("soundButton").onclick = (event) => {
  soundEnabled = !soundEnabled;
  event.currentTarget.textContent = soundEnabled ? "♪" : "×";
};

renderMenu();
resize();
