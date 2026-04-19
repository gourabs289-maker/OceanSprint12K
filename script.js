const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const startBtn = document.getElementById("start-btn");
const startScreen = document.getElementById("start-screen");
const hud = document.getElementById("hud");
const controls = document.getElementById("controls");
const mobileControls = document.getElementById("mobile-controls");
const fireBtnDesktop = document.getElementById("btn-fire-desktop");
const fireBtnMobile = document.getElementById("btn-fire-mobile");
const bgMusic = document.getElementById("bg-music");
const hitSound = document.getElementById("hit-sound");
const outSound = document.getElementById("out-sound");

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let boat,
  enemies = [],
  waves = [],
  particles = [],
  lifelines = [],
  sparkles = [],
  bullets = [],
  plants = [],
  gameActive = false,
  inputMap = {};

let audioCtx,
  engineOsc,
  engineGain,
  livesCount = 3,
  scoreCount = 0,
  nextBonusScore = 10,
  lastShotTime = -9999,
  pendingShot = false,
  lastHitTime = -9999,
  sinking = false,
  sinkStartTime = 0,
  sinkMessage = "";

const GOAL_METERS = 12000;
const GOLD_ZONE_START = 10000;
const RACE_DISTANCE = GOAL_METERS * 10;

const SHOT_COOLDOWN = 190;
const HIT_COOLDOWN = 700;
const ENEMIES_PER_TYPE = 42;
const PLANT_COUNT = 360;
const MOBILE_MOVE_SPEED = 6.7;
const MOBILE_ZOOM = 1.28;

const PLANT_COLORS = ["#2ccd65", "#7d5230", "#d94852", "#9c63ff", "#ffd84d"];

const BIOME_CYCLE = [
  { top: "#00d2ff", bottom: "#3a7bd5" },
  { top: "#dfe6e9", bottom: "#636e72" },
  { top: "#ff0000", bottom: "#4b0000" },
  { top: "#ffeaa7", bottom: "#fdcb6e" },
  { top: "#2d3436", bottom: "#000000" },
  { top: "#a29bfe", bottom: "#6c5ce7" },
  { top: "#55efc4", bottom: "#00b894" },
  { top: "#e17055", bottom: "#633124" },
  { top: "#ffffff", bottom: "#b2bec3" },
  { top: "#a29bfe", bottom: "#2d3436" }
];

const ENEMY_TYPES = [
  {
    name: "brown",
    hunter: true,
    skin: { body: "#7a3b12", fin: "#4a2108", eye: "#ffd8c2" },
    pursuit: 0.12,
    maxSpeedMin: 4.6,
    maxSpeedMax: 5.6
  },
  {
    name: "red",
    hunter: false,
    skin: { body: "#ff5252", fin: "#b80000", eye: "#fff6cf" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "orange",
    hunter: false,
    skin: { body: "#ff9b2f", fin: "#c85b00", eye: "#fff6cf" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "blue",
    hunter: false,
    skin: { body: "#42a5ff", fin: "#0e63c8", eye: "#ffffff" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "black",
    hunter: false,
    skin: { body: "#0f1116", fin: "#353a45", eye: "#ff5b5b" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "pink",
    hunter: false,
    skin: { body: "#ff67ba", fin: "#d81b78", eye: "#fff6cf" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "violet",
    hunter: false,
    skin: { body: "#a16bff", fin: "#6630d6", eye: "#fff6cf" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "metallic",
    hunter: false,
    skin: { body: "#a6b0bc", fin: "#687381", eye: "#eaf7ff" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  },
  {
    name: "golden",
    hunter: false,
    skin: { body: "#ffd54a", fin: "#d29a00", eye: "#fff8d9" },
    pursuit: 0,
    maxSpeedMin: 1.8,
    maxSpeedMax: 2.4
  }
];

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 900;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;

  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function ensureScoreDisplay() {
  let scoreEl = document.getElementById("score");
  if (!scoreEl) {
    scoreEl = document.createElement("div");
    scoreEl.id = "score";
    hud.appendChild(scoreEl);
  }
  return scoreEl;
}

function updateScoreDisplay() {
  const scoreEl = ensureScoreDisplay();
  scoreEl.innerText = `⭐ Score: ${scoreCount} / ${nextBonusScore}`;
}

function awardPoints(amount) {
  scoreCount += amount;

  while (scoreCount >= nextBonusScore) {
    livesCount++;
    updateLivesDisplay();
    spawnBurst(boat.x, boat.y, "#00ff88");
    nextBonusScore += 10;
  }

  updateScoreDisplay();
}

function startEngine() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }

  if (engineOsc) {
    try {
      engineOsc.stop();
    } catch (e) {}
  }

  engineOsc = audioCtx.createOscillator();
  engineGain = audioCtx.createGain();
  engineOsc.type = "sawtooth";
  engineGain.gain.value = 0;

  engineOsc.connect(engineGain);
  engineGain.connect(audioCtx.destination);
  engineOsc.start();
}

function stopAllSounds() {
  bgMusic.pause();

  if (engineGain && audioCtx) {
    engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
  }
}

function playShotSound() {
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  osc1.type = "square";
  osc2.type = "sawtooth";

  osc1.frequency.setValueAtTime(1350, now);
  osc1.frequency.exponentialRampToValueAtTime(220, now + 0.22);

  osc2.frequency.setValueAtTime(1850, now);
  osc2.frequency.exponentialRampToValueAtTime(260, now + 0.18);

  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1850, now);
  filter.Q.value = 1.7;

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.36, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.23);
  osc2.stop(now + 0.23);
}

function playSinkSound() {
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const lfo = audioCtx.createOscillator();
  const lfoGain = audioCtx.createGain();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  osc1.type = "triangle";
  osc2.type = "sawtooth";
  lfo.type = "sine";

  osc1.frequency.setValueAtTime(240, now);
  osc1.frequency.exponentialRampToValueAtTime(46, now + 2.0);

  osc2.frequency.setValueAtTime(120, now);
  osc2.frequency.exponentialRampToValueAtTime(28, now + 2.2);

  lfo.frequency.setValueAtTime(5, now);
  lfoGain.gain.setValueAtTime(16, now);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.exponentialRampToValueAtTime(180, now + 2.1);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);

  lfo.start(now);
  osc1.start(now);
  osc2.start(now);

  lfo.stop(now + 2.2);
  osc1.stop(now + 2.2);
  osc2.stop(now + 2.2);
}

function spawnBurst(x, y, color) {
  for (let i = 0; i < 12; i++) {
    particles.push({
      x,
      y,
      life: 0.9,
      size: 3 + Math.random() * 4,
      type: "burst",
      color,
      vx: (Math.random() - 0.5) * 7,
      vy: (Math.random() - 0.5) * 7
    });
  }
}

function spawnBubbles(x, y, count) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 12,
      life: 1.2 + Math.random() * 0.6,
      size: 2 + Math.random() * 4,
      type: "bubble",
      color: "#d8f6ff",
      vx: (Math.random() - 0.5) * 1.6,
      vy: -1.8 - Math.random() * 1.8
    });
  }
}

function createBullet() {
  bullets.push({
    x: boat.x + Math.sin(boat.angle) * 28,
    y: boat.y - Math.cos(boat.angle) * 28,
    vx: Math.sin(boat.angle) * 16.5,
    vy: -Math.cos(boat.angle) * 16.5,
    life: 95,
    size: 8
  });

  particles.push({
    x: boat.x + Math.sin(boat.angle) * 18,
    y: boat.y - Math.cos(boat.angle) * 18,
    life: 0.35,
    size: 8,
    type: "muzzle",
    color: "#ffb428"
  });
}

function shootFire() {
  if (!gameActive || !boat || sinking) return false;

  const now = performance.now();
  if (now - lastShotTime < SHOT_COOLDOWN) return false;

  createBullet();
  playShotSound();
  lastShotTime = now;
  pendingShot = false;
  return true;
}

function requestFire() {
  pendingShot = true;
  shootFire();
}

function createEnemy(type) {
  return {
    typeName: type.name,
    hunter: type.hunter,
    skin: type.skin,
    x: Math.random() * canvas.width,
    y: Math.random() * (RACE_DISTANCE - 1200) + 200,
    size: 34 + Math.random() * 16,
    speedX: type.hunter
      ? (Math.random() - 0.5) * 3.2
      : (Math.random() - 0.5) * 1.4,
    speedY: type.hunter
      ? (Math.random() - 0.5) * 1.8
      : (Math.random() - 0.5) * 0.8,
    pursuit: type.pursuit,
    maxSpeed: type.maxSpeedMin + Math.random() * (type.maxSpeedMax - type.maxSpeedMin),
    seed: Math.random() * 1000
  };
}

function createPlant() {
  const height = 34 + Math.random() * 60;
  const width = 10 + Math.random() * 10;
  return {
    x: Math.random() * canvas.width,
    y: Math.random() * (RACE_DISTANCE - 300) + 160,
    height,
    width,
    color: PLANT_COLORS[Math.floor(Math.random() * PLANT_COLORS.length)],
    seed: Math.random() * 1000,
    armLeft: Math.random() > 0.35,
    armRight: Math.random() > 0.25,
    collisionRadius: width * 1.9
  };
}

function refreshControlVisibility() {
  const mobile = isMobileDevice();

  if (!gameActive && !sinking) {
    controls.style.display = "none";
    mobileControls.style.display = "none";
    return;
  }

  if (sinking) {
    controls.style.display = "none";
    mobileControls.style.display = "none";
    return;
  }

  controls.style.display = mobile ? "none" : "flex";
  mobileControls.style.display = mobile ? "flex" : "none";
}

function beginSinking(message) {
  sinking = true;
  gameActive = false;
  pendingShot = false;
  sinkMessage = message;
  sinkStartTime = performance.now();
  stopAllSounds();
  playSinkSound();
  controls.style.display = "none";
  mobileControls.style.display = "none";
}

function initGame() {
  bgMusic.currentTime = 0;
  bgMusic.volume = 0.8;
  bgMusic.play().catch(() => {});
  startEngine();

  livesCount = 3;
  scoreCount = 0;
  nextBonusScore = 10;
  lastShotTime = -9999;
  pendingShot = false;
  lastHitTime = -9999;
  bullets = [];
  particles = [];
  enemies = [];
  plants = [];
  inputMap = {};
  sinking = false;
  sinkMessage = "";

  boat = {
    x: canvas.width / 2,
    y: RACE_DISTANCE - 150,
    angle: 0,
    speed: 0
  };

  waves = Array.from({ length: 130 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    p: Math.random() * Math.PI * 2,
    s: 0.6 + Math.random(),
    w: 60 + Math.random() * 90,
    layer: Math.floor(Math.random() * 4)
  }));

  sparkles = Array.from({ length: 50 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    o: Math.random(),
    s: 0.03 + Math.random() * 0.06
  }));

  lifelines = [];
  for (let i = 0; i < 22; i++) {
    lifelines.push({
      x: Math.random() * canvas.width,
      y: Math.random() * (RACE_DISTANCE - 1200) + 200
    });
  }

  for (let i = 0; i < PLANT_COUNT; i++) {
    plants.push(createPlant());
  }

  ENEMY_TYPES.forEach((type) => {
    for (let i = 0; i < ENEMIES_PER_TYPE; i++) {
      enemies.push(createEnemy(type));
    }
  });

  document.getElementById("timer").innerText = `0m / ${GOAL_METERS.toLocaleString()}m`;

  gameActive = true;
  startScreen.style.display = "none";
  hud.style.display = "block";
  refreshControlVisibility();
  updateLivesDisplay();
  updateScoreDisplay();
  requestAnimationFrame(update);
}

function updateSinking() {
  const elapsed = performance.now() - sinkStartTime;

  boat.speed *= 0.96;
  boat.angle += 0.045;
  boat.y += 4 + elapsed * 0.002;
  boat.x += Math.sin(elapsed / 140) * 0.8;

  if (Math.random() < 0.7) {
    spawnBubbles(boat.x, boat.y - 6, 2);
  }

  if (elapsed > 2400) {
    sinking = false;
    outSound.currentTime = 0;
    outSound.play().catch(() => {});
    gameOver(sinkMessage || "THE BOAT SANK!");
  }
}

function update() {
  if (!gameActive && !sinking) return;

  if (sinking) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= p.type === "bubble" ? 0.02 : 0.03;
      p.x += p.vx || 0;
      p.y += p.vy || 0;

      if (p.type === "bubble") {
        p.size *= 0.995;
      } else if (p.type === "gas") {
        p.size += 0.6;
      } else if (p.type === "burst") {
        p.size *= 0.97;
      } else if (p.type === "muzzle") {
        p.size *= 0.92;
      }

      if (p.life <= 0) particles.splice(i, 1);
    }

    updateSinking();
    draw();
    if (sinking) requestAnimationFrame(update);
    return;
  }

  const mobile = isMobileDevice();
  let mobileMoveX = 0;
  let mobileMoveY = 0;

  if (mobile) {
    mobileMoveX = (inputMap["d"] ? 1 : 0) - (inputMap["a"] ? 1 : 0);
    mobileMoveY = (inputMap["s"] ? 1 : 0) - (inputMap["w"] ? 1 : 0);

    if (mobileMoveX !== 0 || mobileMoveY !== 0) {
      const len = Math.hypot(mobileMoveX, mobileMoveY) || 1;
      mobileMoveX /= len;
      mobileMoveY /= len;

      const targetAngle = Math.atan2(mobileMoveX, -mobileMoveY);
      const angleDiff = normalizeAngle(targetAngle - boat.angle);
      boat.angle += angleDiff * 0.24;

      boat.speed = MOBILE_MOVE_SPEED;
      boat.x += mobileMoveX * MOBILE_MOVE_SPEED;
      boat.y += mobileMoveY * MOBILE_MOVE_SPEED;
    } else {
      boat.speed *= 0.88;
    }
  } else {
    if (inputMap["a"]) boat.angle -= 0.055;
    if (inputMap["d"]) boat.angle += 0.055;
    if (inputMap["w"]) boat.speed += 0.22;
    else if (inputMap["s"]) boat.speed -= 0.16;
    else boat.speed *= 0.94;

    boat.speed = Math.max(-1.8, Math.min(boat.speed, 7.4));
    boat.x += Math.sin(boat.angle) * boat.speed;
    boat.y -= Math.cos(boat.angle) * boat.speed;
  }

  if (engineOsc && audioCtx) {
    engineOsc.frequency.setTargetAtTime(
      38 + Math.abs(boat.speed) * 16,
      audioCtx.currentTime,
      0.1
    );
  }

  if (engineGain && audioCtx) {
    engineGain.gain.setTargetAtTime(
      0.03 + Math.abs(boat.speed) / 42,
      audioCtx.currentTime,
      0.12
    );
  }

  if (inputMap["fire"] || pendingShot) {
    shootFire();
  }

  if (Math.abs(boat.speed) > 0.4) {
    particles.push({
      x: boat.x,
      y: boat.y,
      life: 1,
      size: 5,
      type: "water"
    });

    if (mobile ? (mobileMoveX !== 0 || mobileMoveY !== 0) : inputMap["w"]) {
      particles.push({
        x: boat.x - Math.sin(boat.angle) * 15,
        y: boat.y + Math.cos(boat.angle) * 15,
        life: 1.2,
        size: 8,
        type: "gas",
        vx: -Math.sin(boat.angle) * (1 + Math.random() * 3),
        vy: Math.cos(boat.angle) * (1 + Math.random() * 3)
      });
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= p.type === "burst" ? 0.05 : 0.03;
    p.x += p.vx || 0;
    p.y += p.vy || 0;

    if (p.type === "gas") p.size += 0.6;
    if (p.type === "burst") p.size *= 0.97;
    if (p.type === "muzzle") p.size *= 0.92;
    if (p.type === "bubble") p.size *= 0.995;

    if (p.life <= 0) particles.splice(i, 1);
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx;
    b.y += b.vy;
    b.life--;

    let bulletRemoved = false;

    for (let j = enemies.length - 1; j >= 0; j--) {
      const enemy = enemies[j];
      if (Math.hypot(b.x - enemy.x, b.y - enemy.y) < enemy.size * 0.62) {
        hitSound.currentTime = 0;
        hitSound.play().catch(() => {});
        spawnBurst(enemy.x, enemy.y, enemy.skin.body);
        enemies.splice(j, 1);
        bullets.splice(i, 1);
        awardPoints(1);
        bulletRemoved = true;
        break;
      }
    }

    if (bulletRemoved) continue;

    if (
      b.life <= 0 ||
      b.x < -120 ||
      b.x > canvas.width + 120 ||
      b.y < -120 ||
      b.y > RACE_DISTANCE + 120
    ) {
      bullets.splice(i, 1);
    }
  }

  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];
    const time = performance.now();

    if (enemy.hunter) {
      const dx = boat.x - enemy.x;
      const dy = boat.y - enemy.y;
      const angleToBoat = Math.atan2(dy, dx);

      enemy.speedX += Math.cos(angleToBoat) * enemy.pursuit;
      enemy.speedY += Math.sin(angleToBoat) * enemy.pursuit;
    } else {
      enemy.speedX += Math.cos(enemy.seed + time / 1400) * 0.012;
      enemy.speedY += Math.sin(enemy.seed + time / 1800) * 0.008;
      enemy.speedX *= 0.992;
      enemy.speedY *= 0.992;
    }

    const currentSpeed = Math.hypot(enemy.speedX, enemy.speedY) || 1;
    if (currentSpeed > enemy.maxSpeed) {
      enemy.speedX = (enemy.speedX / currentSpeed) * enemy.maxSpeed;
      enemy.speedY = (enemy.speedY / currentSpeed) * enemy.maxSpeed;
    }

    enemy.x += enemy.speedX;
    enemy.y += enemy.speedY;

    if (enemy.x < 20 || enemy.x > canvas.width - 20) {
      enemy.speedX *= -1;
      enemy.x = clamp(enemy.x, 20, canvas.width - 20);
    }

    if (enemy.y < 120 || enemy.y > RACE_DISTANCE - 120) {
      enemy.speedY *= -1;
      enemy.y = clamp(enemy.y, 120, RACE_DISTANCE - 120);
    }

    if (Math.hypot(boat.x - enemy.x, boat.y - enemy.y) < enemy.size * 0.6 + 12) {
      handleCollision(enemy.hunter ? "THE BROWN FISH CAUGHT YOU!" : "YOU HIT AN ENEMY FISH!");
      if (!gameActive && !sinking) return;
    }
  }

  for (let i = 0; i < plants.length; i++) {
    const plant = plants[i];
    const plantCenterY = plant.y - plant.height * 0.45;
    const touchDist = Math.hypot(boat.x - plant.x, boat.y - plantCenterY);
    if (touchDist < plant.collisionRadius + 18) {
      handleCollision("THE BOAT HIT A SHARP PLANT!");
      if (!gameActive && !sinking) return;
    }
  }

  for (let i = lifelines.length - 1; i >= 0; i--) {
    const gf = lifelines[i];
    if (Math.hypot(boat.x - gf.x, boat.y - gf.y) < 40) {
      livesCount++;
      updateLivesDisplay();
      lifelines.splice(i, 1);
    }
  }

  const progress = Math.max(0, Math.floor((RACE_DISTANCE - boat.y) / 10));
  if (progress >= GOAL_METERS) {
    winGame();
    return;
  }

  if (boat.x < 0 || boat.x > canvas.width) {
    handleCollision("OUT OF BOUNDS!");
    if (!gameActive && !sinking) return;
  }

  draw();
  if (gameActive || sinking) requestAnimationFrame(update);
}

function handleCollision(message) {
  const now = performance.now();
  if (now - lastHitTime < HIT_COOLDOWN || sinking) return;

  lastHitTime = now;

  if (livesCount > 1) {
    livesCount--;
    updateLivesDisplay();
    hitSound.currentTime = 0;
    hitSound.play().catch(() => {});
    boat.speed = -3;
    boat.y = Math.min(RACE_DISTANCE - 60, boat.y + 180);
    boat.x = Math.max(30, Math.min(canvas.width - 30, boat.x));
    spawnBurst(boat.x, boat.y, "#ffd54a");
  } else {
    livesCount = 0;
    updateLivesDisplay();
    beginSinking(message);
  }
}

function updateLivesDisplay() {
  document.getElementById("lives").innerText = "⚡ Lifelines: " + livesCount;
}

function drawPlant(plant) {
  ctx.save();
  ctx.translate(plant.x, plant.y);

  const trunkW = plant.width;
  const trunkH = plant.height;
  const armW = trunkW * 0.65;
  const armH = trunkH * 0.42;

  ctx.shadowColor = "rgba(0,0,0,0.2)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = plant.color;

  ctx.beginPath();
  ctx.roundRect(-trunkW / 2, -trunkH, trunkW, trunkH, trunkW * 0.45);
  ctx.fill();

  if (plant.armLeft) {
    ctx.beginPath();
    ctx.roundRect(
      -trunkW / 2 - armW,
      -trunkH * 0.62,
      armW,
      trunkW * 0.72,
      trunkW * 0.35
    );
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(
      -trunkW / 2 - armW,
      -trunkH * 0.62 - armH,
      trunkW * 0.62,
      armH,
      trunkW * 0.32
    );
    ctx.fill();
  }

  if (plant.armRight) {
    ctx.beginPath();
    ctx.roundRect(
      trunkW / 2,
      -trunkH * 0.52,
      armW,
      trunkW * 0.72,
      trunkW * 0.35
    );
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(
      trunkW / 2 + armW - trunkW * 0.62,
      -trunkH * 0.52 - armH,
      trunkW * 0.62,
      armH,
      trunkW * 0.32
    );
    ctx.fill();
  }

  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.roundRect(-trunkW * 0.2, -trunkH + 6, trunkW * 0.18, trunkH * 0.78, trunkW * 0.08);
  ctx.fill();

  ctx.fillStyle = "rgba(40,20,0,0.18)";
  for (let i = 0; i < 6; i++) {
    const py = -trunkH + 10 + i * (trunkH / 6.5);
    ctx.fillRect(-trunkW * 0.65, py, trunkW * 0.18, 2);
    ctx.fillRect(trunkW * 0.47, py + 4, trunkW * 0.18, 2);
  }

  ctx.restore();
}

function drawFish(enemy, angle, isHunter) {
  const t = performance.now() / 140 + enemy.seed;
  const size = enemy.size;
  const tailSwing = Math.sin(t) * size * 0.18;
  const finSwing = Math.cos(t * 1.4) * size * 0.08;

  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.rotate(angle);

  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = enemy.skin.body;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.55, size * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = enemy.skin.fin;
  ctx.beginPath();
  ctx.moveTo(-size * 0.38, 0);
  ctx.lineTo(-size * 0.82, -size * 0.28 + tailSwing);
  ctx.lineTo(-size * 0.82, size * 0.28 + tailSwing);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-size * 0.05, -size * 0.1);
  ctx.lineTo(size * 0.12, -size * 0.48 + finSwing);
  ctx.lineTo(size * 0.28, -size * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, size * 0.08);
  ctx.lineTo(size * 0.18, size * 0.42 - finSwing);
  ctx.lineTo(size * 0.34, size * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.ellipse(size * 0.1, -size * 0.08, size * 0.22, size * 0.08, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size * 0.05, -size * 0.22);
  ctx.quadraticCurveTo(size * 0.18, 0, size * 0.05, size * 0.22);
  ctx.stroke();

  ctx.fillStyle = isHunter ? "#ff3b3b" : enemy.skin.eye;
  ctx.beginPath();
  ctx.arc(size * 0.3, -size * 0.07, size * 0.07, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(size * 0.32, -size * 0.07, size * 0.03, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(40,0,0,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size * 0.42, size * 0.02);
  ctx.quadraticCurveTo(size * 0.5, size * 0.08, size * 0.43, size * 0.14);
  ctx.stroke();

  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const camY = boat.y - canvas.height * 0.75;
  const progress = Math.max(0, Math.floor((RACE_DISTANCE - boat.y) / 10));
  const biomeIndex = Math.floor((progress % 5000) / 500);
  const biome = BIOME_CYCLE[biomeIndex];
  const inGoldZone = progress >= GOLD_ZONE_START;
  const boatRecentlyHit = performance.now() - lastHitTime < HIT_COOLDOWN;
  const boatBlink = boatRecentlyHit && Math.floor(performance.now() / 80) % 2 === 0;
  const sinkElapsed = sinking ? performance.now() - sinkStartTime : 0;
  const sceneZoom = isMobileDevice() ? MOBILE_ZOOM : 1;

  ctx.save();
  ctx.translate(0, -camY);

  if (sceneZoom !== 1) {
    const pivotX = canvas.width / 2;
    const pivotY = camY + canvas.height * 0.62;
    ctx.translate(pivotX, pivotY);
    ctx.scale(sceneZoom, sceneZoom);
    ctx.translate(-pivotX, -pivotY);
  }

  const seaGrad = ctx.createLinearGradient(0, camY, 0, camY + canvas.height);
  if (inGoldZone) {
    seaGrad.addColorStop(0, "#fff6b5");
    seaGrad.addColorStop(0.35, "#ffd65a");
    seaGrad.addColorStop(0.7, "#f6b321");
    seaGrad.addColorStop(1, "#b87900");
  } else {
    seaGrad.addColorStop(0, biome.top);
    seaGrad.addColorStop(1, biome.bottom);
  }
  ctx.fillStyle = seaGrad;
  ctx.fillRect(-120, camY - 120, canvas.width + 240, canvas.height + 240);

  sparkles.forEach((s, idx) => {
    s.o += s.s;
    if (s.o > 1 || s.o < 0) s.s *= -1;

    const sy = ((s.y + camY) % canvas.height) + camY;
    const sparkleAlpha = Math.abs(s.o);

    if (inGoldZone) {
      ctx.fillStyle =
        idx % 2 === 0
          ? `rgba(255, 247, 190, ${sparkleAlpha})`
          : `rgba(255, 205, 80, ${sparkleAlpha})`;
      ctx.beginPath();
      ctx.arc(s.x, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,255,255,${sparkleAlpha})`;
      ctx.beginPath();
      ctx.arc(s.x, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  waves.forEach((w, idx) => {
    const time = Date.now() / 1000;
    const finalY =
      ((w.y + camY * 0.15 * w.layer) % (canvas.height + 200)) + camY - 100;

    if (inGoldZone) {
      const shimmer = 0.25 + (Math.sin(time * w.s + w.p + idx) + 1) * 0.18;
      ctx.strokeStyle =
        idx % 2 === 0
          ? `rgba(255, 248, 200, ${shimmer})`
          : `rgba(255, 190, 60, ${shimmer})`;
    } else {
      const isBrightZone = biomeIndex === 1 || biomeIndex === 3 || biomeIndex === 8;
      ctx.strokeStyle = isBrightZone
        ? "rgba(0,0,0,0.2)"
        : `rgba(255,255,255,${0.2 + w.layer * 0.1})`;
    }

    ctx.lineWidth = inGoldZone ? 3 + w.layer : 2 + w.layer;
    ctx.beginPath();
    ctx.moveTo(w.x - w.w / 2, finalY + Math.sin(time * w.s + w.p) * 15);
    ctx.quadraticCurveTo(
      w.x,
      finalY + Math.sin(time * w.s + w.p) * 15 - 20,
      w.x + w.w / 2,
      finalY + Math.sin(time * w.s + w.p) * 15
    );
    ctx.stroke();
  });

  for (let i = 0; i < plants.length; i++) {
    const plant = plants[i];
    if (plant.y > camY - 120 && plant.y < camY + canvas.height + 80) {
      drawPlant(plant);
    }
  }

  particles.forEach((p) => {
    if (p.type === "gas") {
      ctx.fillStyle = `rgba(40,40,40,${p.life * 0.8})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (p.type === "water") {
      ctx.fillStyle = `rgba(255,255,255,${p.life * 0.7})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (p.type === "bubble") {
      ctx.strokeStyle = `rgba(220,245,255,${p.life * 0.85})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    ctx.fillStyle = hexToRgba(p.color, Math.max(0.08, p.life));
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  });

  bullets.forEach((b) => {
    const glow = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, 18);
    glow.addColorStop(0, "rgba(255,255,190,0.98)");
    glow.addColorStop(0.35, "rgba(255,140,0,0.95)");
    glow.addColorStop(1, "rgba(255,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffd36b";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.size / 2, 0, Math.PI * 2);
    ctx.fill();
  });

  enemies.forEach((enemy) => {
    const angle = Math.atan2(enemy.speedY || 0, enemy.speedX || 1);
    drawFish(enemy, angle, enemy.hunter);
  });

  lifelines.forEach((gf) => {
    ctx.fillStyle = "#00ff88";
    ctx.beginPath();
    ctx.ellipse(gf.x, gf.y, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(gf.x + 12, gf.y);
    ctx.lineTo(gf.x + 24, gf.y - 10);
    ctx.lineTo(gf.x + 24, gf.y + 10);
    ctx.fill();
  });

  ctx.save();
  ctx.translate(boat.x, boat.y);
  ctx.rotate(boat.angle);

  if (sinking) {
    ctx.globalAlpha = Math.max(0.25, 1 - sinkElapsed / 2600);
    ctx.fillStyle = "#c58e18";
  } else {
    ctx.globalAlpha = boatBlink ? 0.35 : 1;
    ctx.fillStyle = boatBlink ? "#ff8a00" : "#ffde06";
  }

  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.lineTo(18, 22);
  ctx.lineTo(-18, 22);
  ctx.fill();
  ctx.restore();

  if (sinking) {
    ctx.fillStyle = `rgba(0, 35, 70, ${Math.min(0.42, sinkElapsed / 4200)})`;
    ctx.fillRect(-120, camY - 120, canvas.width + 240, canvas.height + 240);
  }

  ctx.restore();

  document.getElementById("timer").innerText =
    `${progress}m / ${GOAL_METERS.toLocaleString()}m`;
}

function winGame() {
  gameActive = false;
  pendingShot = false;
  stopAllSounds();
  controls.style.display = "none";
  mobileControls.style.display = "none";
  startScreen.style.display = "flex";
  startScreen.innerHTML = `<h1 style="color:#ffd54a">12KM GOLD HERO!</h1><p>Final Score: ${scoreCount}</p><button id="win-reset" class="restart-style">RACE AGAIN</button>`;
  document.getElementById("win-reset").onclick = initGame;
}

function gameOver(message) {
  controls.style.display = "none";
  mobileControls.style.display = "none";
  startScreen.style.display = "flex";
  startScreen.innerHTML = `<h1 style="color:#ff4757">PLAYER OUT!</h1><p>${message}</p><p>Final Score: ${scoreCount}</p><button id="re" class="restart-style">RETRY</button>`;
  document.getElementById("re").onclick = initGame;
}

function setupHoldButton(id, key) {
  const el = document.getElementById(id);
  if (!el) return;

  el.onpointerdown = (e) => {
    e.preventDefault();
    inputMap[key] = true;
  };

  el.onpointerup = (e) => {
    e.preventDefault();
    inputMap[key] = false;
  };

  el.onpointerleave = () => {
    inputMap[key] = false;
  };

  el.onpointercancel = () => {
    inputMap[key] = false;
  };
}

function setupFireButton(el) {
  if (!el) return;

  el.onpointerdown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    inputMap["fire"] = true;
    requestFire();
  };

  el.onpointerup = (e) => {
    e.preventDefault();
    e.stopPropagation();
    inputMap["fire"] = false;
  };

  el.onpointerleave = () => {
    inputMap["fire"] = false;
  };

  el.onpointercancel = () => {
    inputMap["fire"] = false;
  };
}

setupHoldButton("btn-w", "w");
setupHoldButton("btn-a", "a");
setupHoldButton("btn-s", "s");
setupHoldButton("btn-d", "d");
setupHoldButton("mob-up", "w");
setupHoldButton("mob-left", "a");
setupHoldButton("mob-down", "s");
setupHoldButton("mob-right", "d");
setupFireButton(fireBtnDesktop);
setupFireButton(fireBtnMobile);

window.onkeydown = (e) => {
  const key = e.key.toLowerCase();

  if (key === " ") {
    e.preventDefault();
    inputMap["fire"] = true;
    if (!e.repeat) requestFire();
  } else {
    inputMap[key] = true;
  }
};

window.onkeyup = (e) => {
  const key = e.key.toLowerCase();

  if (key === " ") {
    inputMap["fire"] = false;
  } else {
    inputMap[key] = false;
  }
};

startBtn.onclick = initGame;

window.onresize = () => {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  refreshControlVisibility();
};