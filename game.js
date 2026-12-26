const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const menu = document.getElementById("menu");
const gameScreen = document.getElementById("game");
const levelGrid = document.getElementById("levelGrid");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");
const levelName = document.getElementById("levelName");
const retryButton = document.getElementById("retryButton");

const levels = [
  {
    name: "Neon Start",
    subtitle: "Pierwszy rytm",
    accent: "#35e8ff",
    speed: 330,
    length: 5200,
    obstacles: [700, 1000, 1450, 1810, 2140, 2530, 2900, 3300, 3660, 4050, 4460, 4760]
  },
  {
    name: "Pulse Rush",
    subtitle: "Szybsze kroki",
    accent: "#ff4ba7",
    speed: 390,
    length: 6200,
    obstacles: [620, 880, 1180, 1510, 1740, 2050, 2380, 2700, 3000, 3370, 3750, 4050, 4410, 4700, 5100, 5480, 5800]
  },
  {
    name: "Void Circuit",
    subtitle: "Bez tchu",
    accent: "#ffe56a",
    speed: 450,
    length: 7100,
    obstacles: [560, 820, 1050, 1380, 1650, 1980, 2200, 2520, 2810, 3100, 3420, 3700, 4080, 4360, 4650, 4930, 5260, 5580, 5900, 6200, 6500, 6780]
  }
];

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
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function groundY() {
  return canvas.clientHeight - 96;
}

function startLevel(index) {
  selectedLevel = index;
  distance = 0;
  dead = false;
  won = false;
  running = true;
  player.y = groundY() - player.size;
  player.vy = 0;
  player.grounded = true;
  player.angle = 0;
  shake = 0;
  retryButton.hidden = true;
  levelName.textContent = `${index + 1}. ${levels[index].name}`;
  progressBar.style.width = "0%";
  progressText.textContent = "0%";
  menu.classList.remove("active");
  gameScreen.classList.add("active");
  resize();
  attempts[index] = (attempts[index] || 0) + 1;
  localStorage.setItem("dashRunAttempts", JSON.stringify(attempts));
  renderMenu();
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

function jump() {
  if (!running) return;
  if (player.grounded) {
    player.vy = -760;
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
  retryButton.onclick = () => startLevel(Math.min(selectedLevel + 1, levels.length - 1));
  unlocked = Math.max(unlocked, Math.min(levels.length, selectedLevel + 2));
  localStorage.setItem("dashRunUnlocked", unlocked);
  beep(440, .09, "square");
  setTimeout(() => beep(660, .12, "square"), 90);
  renderMenu();
}

function loop(now) {
  if (!gameScreen.classList.contains("active")) return;
  const dt = Math.min((now - lastTime) / 1000, .032);
  lastTime = now;

  const level = levels[selectedLevel];
  if (running) {
    distance += level.speed * dt;
    player.vy += 2100 * dt;
    player.y += player.vy * dt;
    const ground = groundY() - player.size;

    if (player.y >= ground) {
      player.y = ground;
      player.vy = 0;
      player.grounded = true;
      if (jumpQueued) {
        jumpQueued = false;
        player.vy = -760;
        player.grounded = false;
      }
    }

    if (!player.grounded) {
      player.angle += 6.5 * dt;
    } else {
      player.angle = Math.round(player.angle / (Math.PI / 2)) * (Math.PI / 2);
    }

    checkCollisions(level);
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
  for (const wx of level.obstacles) {
    const sx = wx - distance + px;
    const h = wx % 3 === 0 ? 74 : 48;
    if (px + player.size - 7 > sx && px + 7 < sx + 42 &&
        py + player.size - 5 > ground - h && py + 5 < ground) {
      die();
      return;
    }
  }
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

  for (const wx of level.obstacles) {
    const x = wx - distance + player.x;
    if (x < -60 || x > w + 60) continue;
    const h = wx % 3 === 0 ? 74 : 48;
    ctx.fillStyle = "#ff416c";
    ctx.shadowColor = "#ff416c";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(x, ground);
    ctx.lineTo(x + 21, ground - h);
    ctx.lineTo(x + 42, ground);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ff9ab1";
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(player.x + player.size / 2, player.y + player.size / 2);
  ctx.rotate(player.angle);
  ctx.shadowColor = level.accent;
  ctx.shadowBlur = 20;
  ctx.fillStyle = level.accent;
  ctx.fillRect(-player.size / 2, -player.size / 2, player.size, player.size);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "white";
  ctx.lineWidth = 4;
  ctx.strokeRect(-player.size / 2 + 2, -player.size / 2 + 2, player.size - 4, player.size - 4);
  ctx.fillStyle = "#0b1029";
  ctx.fillRect(-10, -10, 8, 8);
  ctx.fillRect(3, 3, 8, 8);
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

window.addEventListener("resize", resize);
document.addEventListener("keydown", (event) => {
  if (event.code === "Space" || event.code === "ArrowUp") {
    event.preventDefault();
  }
  if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") jump();
  if (event.code === "KeyR" && gameScreen.classList.contains("active")) startLevel(selectedLevel);
});

canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  jump();
});

retryButton.onclick = () => {
  if (won) return;
  startLevel(selectedLevel);
};

document.getElementById("homeButton").onclick = () => {
  running = false;
  gameScreen.classList.remove("active");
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
