import * as THREE from 'three';
import { loadGameAssets, createFallbackRifle, createFallbackEnemy } from './assets.js';
import { buildArena } from './arena.js';
import { sfx } from './audio.js';

// DOM Elements
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const startBtn = document.getElementById('start-btn');
const finalStats = document.getElementById('final-stats');
const finalScoreEl = document.getElementById('final-score');
const finalKillsEl = document.getElementById('final-kills');
const finalWaveEl = document.getElementById('final-wave');

const waveVal = document.getElementById('wave-val');
const enemiesVal = document.getElementById('enemies-val');
const scoreVal = document.getElementById('score-val');
const hpVal = document.getElementById('hp-val');
const hpBar = document.getElementById('hp-bar');
const ammoMagEl = document.getElementById('ammo-mag');
const ammoReserveEl = document.getElementById('ammo-reserve');
const weaponNameEl = document.getElementById('weapon-name');
const sniperScopeEl = document.getElementById('sniper-scope');
const reloadBanner = document.getElementById('reload-banner');
const hitmarker = document.getElementById('hitmarker');
const crosshair = document.getElementById('crosshair');
const damageVignette = document.getElementById('damage-vignette');
const killFeed = document.getElementById('kill-feed');
const killBanner = document.getElementById('kill-banner');
const kbIcon = document.getElementById('kb-icon');
const kbTitle = document.getElementById('kb-title');
const tuningPanel = document.getElementById('tuning-panel');
const tuningCloseBtn = document.getElementById('tuning-close');
const tuningExportBtn = document.getElementById('tuning-export');
const tuningResetBtn = document.getElementById('tuning-reset');
const mobileControls = document.getElementById('mobile-controls');
const mSlot0 = document.getElementById('m-slot-0');
const mSlot1 = document.getElementById('m-slot-1');
const mScopeBtn = document.getElementById('m-btn-scope');
const rotateOverlay = document.getElementById('rotate-overlay');
const rotateDismissBtn = document.getElementById('rotate-dismiss');
const isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let rotateDismissed = false;
const touchMove = { x: 0, y: 0 };

function checkOrientation() {
  if (!isMobile || rotateDismissed) {
    rotateOverlay.classList.add('hidden');
    return;
  }
  const isPortrait = window.innerHeight > window.innerWidth;
  rotateOverlay.classList.toggle('hidden', !isPortrait);
}

if (isMobile) {
  checkOrientation();
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', () => setTimeout(checkOrientation, 150));
  rotateDismissBtn.addEventListener('click', () => {
    rotateDismissed = true;
    rotateOverlay.classList.add('hidden');
  });
}

// Live Tunable Config
const defaultConfig = {
  riflePitch: 0.02,
  sniperPitch: 0.12,
  camRoll: 0.65,
  recover: 12.0,
  weaponKick: 1.2,
  casingSpeed: 1.0,
  sens: 1.0,
  sfxVol: 1.0,
  voiceVol: 2.4,
  sniperSpeed: 280,
  sniperDrop: 0.5,
  holeLife: 2.6,
  holeSize: 1.4,
  enemySpeed: 1.0,
  explosionScale: 1.0,
};
const config = { ...defaultConfig };

function bindSlider(key, decimals = 2) {
  const input = document.getElementById(`cfg-${key}`);
  const valEl = document.getElementById(`val-${key}`);
  const sync = () => {
    config[key] = parseFloat(input.value);
    valEl.textContent = config[key].toFixed(decimals);
    if (key === 'riflePitch') weapons[0].recoilPitch = config.riflePitch;
    if (key === 'sniperPitch') weapons[1].recoilPitch = config.sniperPitch;
    if (key === 'sfxVol') sfx.sfxVolume = config.sfxVol;
    if (key === 'voiceVol') sfx.voiceVolume = config.voiceVol;
  };
  input.addEventListener('input', sync);
  return () => {
    input.value = defaultConfig[key];
    sync();
  };
}

// Three.js Setup
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1220);
scene.fog = new THREE.FogExp2(0x0b1220, 0.014);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 150);
scene.add(camera);

// Game State
const PLAYER_HEIGHT = 1.7;
const PLAYER_RADIUS = 0.45;
const GRAVITY = 24;
const JUMP_SPEED = 8.5;

const weapons = [
  {
    id: 'rifle',
    name: '[1] VANGUARD AR',
    auto: true,
    fireRate: 0.11,
    damage: 28,
    headshotDamage: 65,
    mag: 30,
    magSize: 30,
    reserve: 120,
    maxReserve: 180,
    reloadTime: 1.3,
    adsFov: 52,
    spreadHip: 0.018,
    spreadAds: 0.004,
    recoilKick: 0.045,
    recoilPitch: 0.02,
    recoilYaw: 0.014,
    useScope: false,
    mesh: null,
  },
  {
    id: 'sniper',
    name: '[2] SPECTRE SR',
    auto: false,
    fireRate: 0.95,
    boltAction: true,
    boltTime: 0.95,
    damage: 100,
    headshotDamage: 250,
    mag: 5,
    magSize: 5,
    reserve: 30,
    maxReserve: 40,
    reloadTime: 1.8,
    adsFov: 20,
    spreadHip: 0.035,
    spreadAds: 0.0005,
    recoilKick: 0.24,
    recoilPitch: 0.12,
    recoilYaw: 0.035,
    useScope: true,
    mesh: null,
  },
];

const state = {
  isPlaying: false,
  isGameOver: false,
  hp: 100,
  score: 0,
  kills: 0,
  streak: 0,
  lastKillTime: 0,
  wave: 1,
  currentWeaponIdx: 0,
  switchTimer: 0,
  switchDuration: 0.36,
  pendingWeaponIdx: -1,
  swappedDuringSwitch: false,
  isReloading: false,
  reloadTimer: 0,
  boltTimer: 0,
  boltDuration: 0.95,
  casingEjected: false,
  fireCooldown: 0,
  isFiring: false,
  isADS: false,
  recoil: 0,
  recoilPitch: 0,
  recoilYaw: 0,
  shake: 0,
  yaw: 0,
  pitch: 0,
  velocity: new THREE.Vector3(),
  onGround: true,
  bobTime: 0,
  hitmarkerTimer: 0,
  damageFlash: 0,
};

function getWeapon() {
  return weapons[state.currentWeaponIdx];
}

const keys = {};
const enemies = [];
const tracers = [];
const particles = [];
const enemyBullets = [];
const playerBullets = [];
const bulletHoles = [];

let colliders = [];
let arenaMeshes = [];
let arenaHalf = 16.5;
let targetLanes = [];
let weaponGroup = null;
let muzzleLight = null;
let muzzleFlash = null;
let muzzleFlashTimer = 0;
let enemyTemplate = null;

// Init Assets & World
const assets = await loadGameAssets();
enemyTemplate = assets.enemy;
const arenaData = buildArena(scene, assets.crate);
colliders = arenaData.colliders;
arenaMeshes = arenaData.arenaMeshes;
arenaHalf = arenaData.arenaHalf;
targetLanes = arenaData.targetLanes;

// Bullet hole decal texture
const holeCanvas = document.createElement('canvas');
holeCanvas.width = 64;
holeCanvas.height = 64;
const hctx = holeCanvas.getContext('2d');
const hGrad = hctx.createRadialGradient(32, 32, 3, 32, 32, 30);
hGrad.addColorStop(0, 'rgba(5, 5, 8, 1)');
hGrad.addColorStop(0.35, 'rgba(18, 18, 22, 0.95)');
hGrad.addColorStop(0.6, 'rgba(75, 65, 55, 0.55)');
hGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
hctx.fillStyle = hGrad;
hctx.fillRect(0, 0, 64, 64);
const bulletHoleTex = new THREE.CanvasTexture(holeCanvas);

function spawnBulletHole(hit, isSniper = false) {
  if (!hit.face) return;
  const size = (isSniper ? 0.24 : 0.14) * config.holeSize;
  const mat = new THREE.MeshBasicMaterial({
    map: bulletHoleTex,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  decal.position.copy(hit.point).addScaledVector(normal, 0.015);
  decal.lookAt(decal.position.clone().add(normal));
  decal.rotation.z = Math.random() * Math.PI * 2;
  scene.add(decal);
  bulletHoles.push({ mesh: decal, life: config.holeLife, maxLife: config.holeLife });
  spawnParticles(hit.point, 0xfbbf24, isSniper ? 8 : 4, { spread: 5, up: 3, size: 0.04, life: 0.2 });
}

// Setup Weapon Viewmodels
weaponGroup = new THREE.Group();
weaponGroup.position.set(0.24, -0.22, -0.42);
camera.add(weaponGroup);

weapons[0].mesh = assets.rifle ? assets.rifle.clone() : createFallbackRifle();
weapons[1].mesh = assets.sniper ? assets.sniper.clone() : createFallbackRifle();
weapons[1].mesh.visible = false;
weaponGroup.add(weapons[0].mesh);
weaponGroup.add(weapons[1].mesh);

function switchWeapon(idx) {
  if (idx < 0 || idx >= weapons.length) return;
  if (idx === state.currentWeaponIdx && state.switchTimer <= 0) return;
  if (idx === state.pendingWeaponIdx && state.switchTimer > 0) return;

  state.pendingWeaponIdx = idx;
  state.switchTimer = state.switchDuration;
  state.swappedDuringSwitch = false;
  state.isReloading = false;
  state.isADS = false;
  state.boltTimer = 0;
  reloadBanner.classList.add('hidden');
}

muzzleLight = new THREE.PointLight(0xff3b1f, 0, 8);
muzzleLight.position.set(0, 0.02, -0.72);
weaponGroup.add(muzzleLight);

// Soft Additive Red-Orange Glow Sprite for Muzzle Flash
const flashCanvas = document.createElement('canvas');
flashCanvas.width = 128;
flashCanvas.height = 128;
const fctx = flashCanvas.getContext('2d');
const grad = fctx.createRadialGradient(64, 64, 2, 64, 64, 62);
grad.addColorStop(0, 'rgba(255, 240, 200, 1)');
grad.addColorStop(0.22, 'rgba(255, 110, 35, 0.9)');
grad.addColorStop(0.55, 'rgba(235, 28, 20, 0.45)');
grad.addColorStop(1, 'rgba(220, 10, 10, 0)');
fctx.fillStyle = grad;
fctx.fillRect(0, 0, 128, 128);

const flashTex = new THREE.CanvasTexture(flashCanvas);
const flashMat = new THREE.SpriteMaterial({
  map: flashTex,
  blending: THREE.AdditiveBlending,
  transparent: true,
  depthWrite: false,
});
muzzleFlash = new THREE.Sprite(flashMat);
muzzleFlash.position.set(0, 0.02, -0.68);
muzzleFlash.scale.set(0.32, 0.32, 1);
muzzleFlash.visible = false;
weaponGroup.add(muzzleFlash);

// Spawn Helpers
function getRandomSpawnPos() {
  for (let attempt = 0; attempt < 25; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 14 + Math.random() * 12;
    const x = Math.max(-arenaHalf + 2, Math.min(arenaHalf - 2, Math.cos(angle) * dist));
    const z = Math.max(-arenaHalf + 2, Math.min(arenaHalf - 2, Math.sin(angle) * dist));
    const testBox = new THREE.Box3(
      new THREE.Vector3(x - 0.6, 0.1, z - 0.6),
      new THREE.Vector3(x + 0.6, 2.0, z + 0.6)
    );
    const blocked = colliders.some((c) => c.intersectsBox(testBox));
    if (!blocked && Math.hypot(x - camera.position.x, z - camera.position.z) > 10) {
      return new THREE.Vector3(x, 0, z);
    }
  }
  return new THREE.Vector3(0, 0, -20);
}

function spawnWave(waveNum) {
  const count = 3 + Math.min(waveNum * 2, 9);
  for (let i = 0; i < count; i++) {
    const lane = targetLanes[i % targetLanes.length];
    const mesh = enemyTemplate ? enemyTemplate.clone() : createFallbackEnemy();
    const x = lane.minX + Math.random() * (lane.maxX - lane.minX);
    mesh.position.set(x, 0, lane.z);
    mesh.rotation.y = 0; // Face +Z toward firing line
    scene.add(mesh);

    const enemy = {
      mesh,
      hp: 80 + waveNum * 15,
      maxHp: 80 + waveNum * 15,
      speed: 2.8 + Math.random() * 2.2 + Math.min(waveNum * 0.45, 3.0),
      dir: Math.random() < 0.5 ? 1 : -1,
      minX: lane.minX,
      maxX: lane.maxX,
    };

    mesh.traverse((child) => {
      if (child.isMesh) {
        child.userData.enemy = enemy;
        if (!child.userData.hitbox) {
          child.userData.hitbox = 'body';
        }
      }
    });

    enemies.push(enemy);
  }
  updateHUD();
}

function addKillFeed(text, isHeadshot = false) {
  const el = document.createElement('div');
  el.className = `kill-item${isHeadshot ? ' headshot' : ''}`;
  el.textContent = text;
  killFeed.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function spawnParticles(pos, color, count = 12, { spread = 7, up = 5, size = 0.08, life = 0.5 } = {}) {
  const geo = new THREE.BoxGeometry(size, size, size);
  const mat = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < count; i++) {
    const p = new THREE.Mesh(geo, mat);
    p.position.set(
      pos.x + (Math.random() - 0.5) * 0.5,
      pos.y + (Math.random() - 0.5) * 0.8,
      pos.z + (Math.random() - 0.5) * 0.5
    );
    scene.add(p);
    particles.push({
      mesh: p,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * spread,
        Math.random() * up + 1.5,
        (Math.random() - 0.5) * spread
      ),
      life: life + Math.random() * 0.4,
    });
  }
}

function spawnTracer(start, end) {
  const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
  const mat = new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  tracers.push({ line, life: 0.06 });
}

function ejectBrassCasing(isSniper = false) {
  const geo = isSniper
    ? new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6)
    : new THREE.CylinderGeometry(0.006, 0.006, 0.032, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.25 });
  const casing = new THREE.Mesh(geo, mat);

  // Spawn directly from the weapon's right ejection port (visible in both hipfire & ADS)
  weaponGroup.updateMatrixWorld(true);
  const portLocal = isSniper
    ? new THREE.Vector3(0.045, 0.03, -0.08)
    : new THREE.Vector3(0.04, 0.02, -0.12);
  const start = portLocal.applyMatrix4(weaponGroup.matrixWorld);
  casing.position.copy(start);
  casing.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  scene.add(casing);

  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const spd = config.casingSpeed;
  const vel = right
    .multiplyScalar((1.6 + Math.random() * 0.8) * spd)
    .addScaledVector(up, (1.6 + Math.random() * 0.7) * spd)
    .addScaledVector(forward, (0.8 + Math.random() * 0.5) * spd);
  particles.push({
    mesh: casing,
    vel,
    rotVel: new THREE.Vector3(
      (Math.random() - 0.5) * 24,
      (Math.random() - 0.5) * 24,
      (Math.random() - 0.5) * 24
    ),
    life: 1.1,
  });
}

// Shooting
const raycaster = new THREE.Raycaster();
function shoot() {
  const w = getWeapon();
  if (state.isReloading || state.boltTimer > 0 || state.switchTimer > 0 || state.fireCooldown > 0) return;
  if (w.mag <= 0) {
    startReload();
    return;
  }

  w.mag--;
  state.fireCooldown = w.fireRate;
  state.recoil = Math.min(state.recoil + w.recoilKick * config.weaponKick, 0.35);
  const kickScale = state.isADS && !w.boltAction ? 0.55 : 1.0;
  state.recoilPitch = Math.min(state.recoilPitch + w.recoilPitch * kickScale, 0.28);
  state.recoilYaw = Math.max(
    -0.06,
    Math.min(0.06, state.recoilYaw + (Math.random() - 0.5) * w.recoilYaw * kickScale)
  );
  muzzleLight.intensity = w.id === 'sniper' ? 9 : 5;
  muzzleFlash.position.z = w.id === 'sniper' ? -0.92 : -0.68;
  const flashScale = w.id === 'sniper' ? 0.55 : 0.28 + Math.random() * 0.12;
  muzzleFlash.scale.set(flashScale, flashScale, 1);
  muzzleFlash.material.rotation = Math.random() * Math.PI * 2;
  muzzleFlash.visible = true;
  muzzleFlashTimer = 0.05;
  state.shake = Math.min(1, state.shake + (w.id === 'sniper' ? 0.9 : 0.14));
  if (w.id === 'sniper') {
    sfx.playSniperShot();
  } else {
    sfx.playShot();
    ejectBrassCasing(false);
  }

  // Spread
  const spread = state.isADS ? w.spreadAds : w.spreadHip;
  const ndc = new THREE.Vector2(
    (Math.random() - 0.5) * spread,
    (Math.random() - 0.5) * spread
  );
  raycaster.setFromCamera(ndc, camera);

  if (w.id === 'sniper') {
    // PUBG-style ballistic projectile with travel time & subtle bullet drop
    const dir = raycaster.ray.direction.clone().normalize();
    const origin = raycaster.ray.origin.clone().addScaledVector(dir, 0.8);
    const bulletMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.85, 6),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    bulletMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    bulletMesh.position.copy(origin);
    scene.add(bulletMesh);

    playerBullets.push({
      mesh: bulletMesh,
      pos: origin.clone(),
      vel: dir.multiplyScalar(config.sniperSpeed),
      damage: w.damage,
      headshotDamage: w.headshotDamage,
      life: 2.0,
    });
  } else {
    // Instant hitscan for assault rifle (enemies + arena walls)
    const enemyMeshes = enemies.map((e) => e.mesh);
    const enemyHits = raycaster.intersectObjects(enemyMeshes, true);
    const wallHits = raycaster.intersectObjects(arenaMeshes, true);

    const startPos = new THREE.Vector3(0.18, -0.14, -0.85).applyMatrix4(camera.matrixWorld);
    let endPos = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 80);

    const firstEnemy = enemyHits[0];
    const firstWall = wallHits[0];

    if (firstEnemy && (!firstWall || firstEnemy.distance <= firstWall.distance)) {
      endPos = firstEnemy.point;
      const enemy = firstEnemy.object.userData.enemy;
      const isHeadshot = firstEnemy.object.userData.hitbox === 'head';
      if (enemy) {
        applyEnemyHit(enemy, isHeadshot, firstEnemy.point, w.damage, w.headshotDamage);
      }
    } else if (firstWall) {
      endPos = firstWall.point;
      spawnBulletHole(firstWall, false);
    }

    spawnTracer(startPos, endPos);
  }

  // Bolt-action sniper: force unscope -> cycle bolt (or auto-reload if empty)
  if (w.boltAction) {
    state.isADS = false;
    if (w.mag > 0) {
      state.boltTimer = w.boltTime;
      state.boltDuration = w.boltTime;
      state.casingEjected = false;
      sfx.playBoltCycle();
    } else if (w.reserve > 0) {
      startReload();
    }
  }

  updateHUD();
}

function applyEnemyHit(enemy, isHeadshot, hitPoint, bodyDmg, headDmg) {
  const dmg = isHeadshot ? headDmg : bodyDmg;
  enemy.hp -= dmg;
  enemy.hitFlash = 0.1;
  state.hitmarkerTimer = 0.12;
  hitmarker.classList.add('active');
  hitmarker.classList.toggle('headshot', isHeadshot);
  spawnParticles(hitPoint, isHeadshot ? 0xf59e0b : 0xef4444, isHeadshot ? 14 : 6);

  if (enemy.hp <= 0) {
    killEnemy(enemy, isHeadshot);
  }
}

let killBannerTimeout = null;
function showKillBanner({ icon, title, color, voice, highTier = false }) {
  kbIcon.textContent = icon;
  kbTitle.textContent = title;
  killBanner.style.setProperty('--kb-color', color);

  killBanner.classList.remove('hidden', 'animate');
  void killBanner.offsetWidth; // Restart animation cleanly
  killBanner.classList.add('animate');

  if (voice) sfx.announceKill(voice, highTier);

  clearTimeout(killBannerTimeout);
  killBannerTimeout = setTimeout(() => {
    killBanner.classList.add('hidden');
    killBanner.classList.remove('animate');
  }, 1680);
}

function killEnemy(enemy, isHeadshot) {
  const idx = enemies.indexOf(enemy);
  if (idx === -1) return;
  enemies.splice(idx, 1);
  const center = enemy.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0));
  const es = config.explosionScale;
  spawnParticles(center, 0xef4444, Math.round(36 * es), { spread: 16 * es, up: 9 * es, size: 0.13, life: 0.85 });
  spawnParticles(center, 0xf97316, Math.round(26 * es), { spread: 18 * es, up: 10 * es, size: 0.10, life: 0.75 });
  spawnParticles(center, 0xfde047, Math.round(16 * es), { spread: 20 * es, up: 11 * es, size: 0.08, life: 0.6 });
  spawnParticles(center, 0x334155, Math.round(16 * es), { spread: 14 * es, up: 8 * es, size: 0.15, life: 0.95 });
  scene.remove(enemy.mesh);

  state.kills++;
  const now = performance.now();
  if (now - state.lastKillTime <= 5000) {
    state.streak++;
  } else {
    state.streak = 1;
  }
  state.lastKillTime = now;

  // Trigger CF-style kill banner & voice announcer
  if (state.streak >= 6) {
    showKillBanner({
      icon: '👑',
      title: 'GODLIKE',
      sub: `${state.streak} 连杀 · 超神${isHeadshot ? '爆头' : ''}`,
      color: '#fbbf24',
      voice: 'voice_godlike',
      highTier: true,
    });
  } else if (state.streak === 5) {
    showKillBanner({
      icon: '🔥',
      title: 'UNSTOPPABLE',
      sub: `五连杀${isHeadshot ? ' · 爆头' : ''}`,
      color: '#ef4444',
      voice: 'voice_unstoppable',
      highTier: true,
    });
  } else if (state.streak === 4) {
    showKillBanner({
      icon: '⚡',
      title: 'ULTRA KILL',
      sub: `四连杀${isHeadshot ? ' · 爆头' : ''}`,
      color: '#f97316',
      voice: 'voice_ultra',
      highTier: true,
    });
  } else if (state.streak === 3) {
    showKillBanner({
      icon: '💥',
      title: 'MULTI KILL',
      sub: `三连杀${isHeadshot ? ' · 爆头' : ''}`,
      color: '#a855f7',
      voice: 'voice_multi',
      highTier: true,
    });
  } else if (state.streak === 2) {
    showKillBanner({
      icon: '🎯',
      title: 'DOUBLE KILL',
      sub: `双杀${isHeadshot ? ' · 爆头' : ''}`,
      color: '#38bdf8',
      voice: 'voice_double',
    });
  } else if (isHeadshot) {
    showKillBanner({
      icon: '💀',
      title: 'HEADSHOT',
      sub: '爆头击杀',
      color: '#f59e0b',
      voice: 'voice_headshot',
    });
  }

  const pts = isHeadshot ? 150 : 100;
  state.score += pts;
  addKillFeed(isHeadshot ? `HEADSHOT +${pts}` : `TARGET ELIMINATED +${pts}`, isHeadshot);

  if (enemies.length === 0) {
    state.wave++;
    weapons[0].reserve = Math.min(weapons[0].reserve + 60, weapons[0].maxReserve);
    weapons[1].reserve = Math.min(weapons[1].reserve + 10, weapons[1].maxReserve);
    state.hp = Math.min(state.hp + 20, 100);
    addKillFeed(`WAVE ${state.wave} INCOMING`, true);
    setTimeout(() => {
      if (state.isPlaying && !state.isGameOver) {
        spawnWave(state.wave);
      }
    }, 1500);
  }
  updateHUD();
}

function startReload() {
  const w = getWeapon();
  if (state.isReloading || w.mag === w.magSize || w.reserve <= 0) return;
  state.isReloading = true;
  state.reloadTimer = w.reloadTime;
  reloadBanner.classList.remove('hidden');
  sfx.playReload(w.id);
}

function updateHUD() {
  const w = getWeapon();
  waveVal.textContent = state.wave;
  enemiesVal.textContent = enemies.length;
  scoreVal.textContent = state.score;
  hpVal.textContent = Math.max(0, Math.ceil(state.hp));
  hpBar.style.width = `${Math.max(0, state.hp)}%`;
  weaponNameEl.textContent = w.name;
  ammoMagEl.textContent = w.mag;
  ammoReserveEl.textContent = w.reserve;
  if (mSlot0 && mSlot1) {
    mSlot0.classList.toggle('active', state.currentWeaponIdx === 0);
    mSlot1.classList.toggle('active', state.currentWeaponIdx === 1);
  }
}

function resetGame() {
  enemies.forEach((e) => scene.remove(e.mesh));
  enemies.length = 0;
  enemyBullets.forEach((b) => scene.remove(b.mesh));
  enemyBullets.length = 0;

  state.hp = 100;
  state.score = 0;
  state.kills = 0;
  state.wave = 1;
  weapons[0].mag = weapons[0].magSize;
  weapons[0].reserve = 120;
  weapons[1].mag = weapons[1].magSize;
  weapons[1].reserve = 30;
  state.isReloading = false;
  state.isGameOver = false;
  state.yaw = 0;
  state.pitch = 0;
  state.velocity.set(0, 0, 0);

  camera.position.set(0, PLAYER_HEIGHT, 15);
  reloadBanner.classList.add('hidden');
  finalStats.classList.add('hidden');
  spawnWave(1);
  updateHUD();
}

function gameOver() {
  state.isGameOver = true;
  state.isPlaying = false;
  document.exitPointerLock();
  hud.classList.add('hidden');
  overlay.classList.remove('hidden');
  overlayTitle.textContent = 'MISSION FAILED';
  overlaySubtitle.textContent = '你已被敌方火力击倒';
  finalScoreEl.textContent = state.score;
  finalKillsEl.textContent = state.kills;
  finalWaveEl.textContent = state.wave;
  finalStats.classList.remove('hidden');
  startBtn.textContent = '重新开始';
}

// Collision Resolution
function resolveHorizontalCollisions(pos) {
  pos.x = Math.max(-arenaHalf, Math.min(arenaHalf, pos.x));
  pos.z = Math.max(-arenaHalf, Math.min(arenaHalf, pos.z));

  const playerBox = new THREE.Box3(
    new THREE.Vector3(pos.x - PLAYER_RADIUS, pos.y - PLAYER_HEIGHT + 0.2, pos.z - PLAYER_RADIUS),
    new THREE.Vector3(pos.x + PLAYER_RADIUS, pos.y + 0.1, pos.z + PLAYER_RADIUS)
  );

  for (const box of colliders) {
    if (playerBox.intersectsBox(box)) {
      const overlapX1 = box.max.x - playerBox.min.x;
      const overlapX2 = playerBox.max.x - box.min.x;
      const overlapZ1 = box.max.z - playerBox.min.z;
      const overlapZ2 = playerBox.max.z - box.min.z;
      const minOverlap = Math.min(overlapX1, overlapX2, overlapZ1, overlapZ2);

      if (minOverlap === overlapX1) pos.x += overlapX1;
      else if (minOverlap === overlapX2) pos.x -= overlapX2;
      else if (minOverlap === overlapZ1) pos.z += overlapZ1;
      else pos.z -= overlapZ2;

      playerBox.min.set(pos.x - PLAYER_RADIUS, pos.y - PLAYER_HEIGHT + 0.2, pos.z - PLAYER_RADIUS);
      playerBox.max.set(pos.x + PLAYER_RADIUS, pos.y + 0.1, pos.z + PLAYER_RADIUS);
    }
  }
}

// Bind Tuning Sliders
const resetters = [
  bindSlider('riflePitch', 3),
  bindSlider('sniperPitch', 3),
  bindSlider('camRoll', 2),
  bindSlider('recover', 1),
  bindSlider('weaponKick', 1),
  bindSlider('casingSpeed', 1),
  bindSlider('sens', 1),
  bindSlider('sfxVol', 1),
  bindSlider('voiceVol', 1),
  bindSlider('sniperSpeed', 0),
  bindSlider('sniperDrop', 1),
  bindSlider('holeLife', 1),
  bindSlider('holeSize', 1),
  bindSlider('enemySpeed', 1),
  bindSlider('explosionScale', 1),
];

function toggleTuningPanel() {
  const opening = tuningPanel.classList.contains('hidden');
  tuningPanel.classList.toggle('hidden', !opening);
  if (opening) {
    if (!isMobile) document.exitPointerLock();
    else state.isPlaying = false;
  } else if (!state.isGameOver) {
    if (!isMobile) canvas.requestPointerLock();
    else state.isPlaying = true;
  }
}

tuningCloseBtn.addEventListener('click', () => {
  tuningPanel.classList.add('hidden');
  if (!state.isGameOver) {
    if (!isMobile) canvas.requestPointerLock();
    else state.isPlaying = true;
  }
});

tuningExportBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'fps-config.json';
  a.click();
  URL.revokeObjectURL(url);
});

tuningResetBtn.addEventListener('click', () => {
  resetters.forEach((fn) => fn());
});

// Input Events
startBtn.addEventListener('click', () => {
  sfx.ensureContext();
  tuningPanel.classList.add('hidden');
  if (state.isGameOver || enemies.length === 0) {
    resetGame();
  }
  if (isMobile) {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
    state.isPlaying = true;
    overlay.classList.add('hidden');
    hud.classList.remove('hidden');
    mobileControls.classList.remove('hidden');
    checkOrientation();
  } else {
    canvas.requestPointerLock();
  }
});

// Mobile Touch Controls (PUBG Style)
if (isMobile) {
  const joyZone = document.getElementById('m-joystick-zone');
  const joyKnob = document.getElementById('m-joystick-knob');
  const fireLeft = document.getElementById('m-btn-fire-left');
  const fireRight = document.getElementById('m-btn-fire-right');
  const jumpBtn = document.getElementById('m-btn-jump');
  const reloadBtn = document.getElementById('m-btn-reload');
  const settingsBtn = document.getElementById('m-btn-settings');

  let joyTouchId = null;
  let joyCenter = { x: 0, y: 0 };
  const joyMaxR = 44;

  joyZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    const rect = joyZone.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });

  joyZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        let dx = t.clientX - joyCenter.x;
        let dy = t.clientY - joyCenter.y;
        const dist = Math.hypot(dx, dy);
        if (dist > joyMaxR) {
          dx = (dx / dist) * joyMaxR;
          dy = (dy / dist) * joyMaxR;
        }
        joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        touchMove.x = dx / joyMaxR;
        touchMove.y = -dy / joyMaxR;
      }
    }
  });

  const resetJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        joyTouchId = null;
        touchMove.x = 0;
        touchMove.y = 0;
        joyKnob.style.transform = 'translate(-50%, -50%)';
      }
    }
  };
  joyZone.addEventListener('touchend', resetJoy);
  joyZone.addEventListener('touchcancel', resetJoy);

  // Right-screen touch-drag aiming
  let lookTouchId = null;
  let lastLook = { x: 0, y: 0 };

  canvas.addEventListener('touchstart', (e) => {
    if (!state.isPlaying) return;
    for (const t of e.changedTouches) {
      if (lookTouchId === null && t.clientX > window.innerWidth * 0.35) {
        lookTouchId = t.identifier;
        lastLook = { x: t.clientX, y: t.clientY };
      }
    }
  });

  canvas.addEventListener('touchmove', (e) => {
    if (!state.isPlaying) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastLook.x;
        const dy = t.clientY - lastLook.y;
        lastLook = { x: t.clientX, y: t.clientY };
        const w = getWeapon();
        const sens = (state.isADS ? (w.useScope ? 0.0012 : 0.0028) : 0.0045) * config.sens;
        state.yaw -= dx * sens;
        state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch - dy * sens));
      }
    }
  });

  const endLook = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) lookTouchId = null;
    }
  };
  canvas.addEventListener('touchend', endLook);
  canvas.addEventListener('touchcancel', endLook);

  // Fire buttons (right fire button also supports drag-to-aim like PUBG)
  let fireRightTouchId = null;
  let lastFireLook = { x: 0, y: 0 };

  fireRight.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (!state.isPlaying) return;
    const t = e.changedTouches[0];
    fireRightTouchId = t.identifier;
    lastFireLook = { x: t.clientX, y: t.clientY };
    state.isFiring = true;
    shoot();
  });
  fireRight.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!state.isPlaying) return;
    for (const t of e.changedTouches) {
      if (t.identifier === fireRightTouchId) {
        const dx = t.clientX - lastFireLook.x;
        const dy = t.clientY - lastFireLook.y;
        lastFireLook = { x: t.clientX, y: t.clientY };
        const w = getWeapon();
        const sens = (state.isADS ? (w.useScope ? 0.0012 : 0.0028) : 0.0045) * config.sens;
        state.yaw -= dx * sens;
        state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch - dy * sens));
      }
    }
  });
  const endFireRight = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === fireRightTouchId) {
        fireRightTouchId = null;
        state.isFiring = false;
      }
    }
  };
  fireRight.addEventListener('touchend', endFireRight);
  fireRight.addEventListener('touchcancel', endFireRight);

  fireLeft.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (!state.isPlaying) return;
    state.isFiring = true;
    shoot();
  });
  fireLeft.addEventListener('touchend', () => { state.isFiring = false; });
  fireLeft.addEventListener('touchcancel', () => { state.isFiring = false; });

  // Scope toggle
  mScopeBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (!state.isPlaying) return;
    state.isADS = !state.isADS;
    mScopeBtn.classList.toggle('active', state.isADS);
  });

  jumpBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state.isPlaying && state.onGround) {
      state.velocity.y = JUMP_SPEED;
      state.onGround = false;
    }
  });

  reloadBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state.isPlaying) startReload();
  });

  mSlot0.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state.isPlaying) switchWeapon(0);
  });
  mSlot1.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state.isPlaying) switchWeapon(1);
  });

  settingsBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    toggleTuningPanel();
  });
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  state.isPlaying = locked;
  if (locked) {
    overlay.classList.add('hidden');
    tuningPanel.classList.add('hidden');
    hud.classList.remove('hidden');
  } else if (!state.isGameOver && tuningPanel.classList.contains('hidden')) {
    hud.classList.add('hidden');
    overlay.classList.remove('hidden');
    overlayTitle.textContent = 'PAUSED';
    overlaySubtitle.textContent = '点击继续返回战斗';
    startBtn.textContent = '继续游戏';
  }
});

document.addEventListener('mousemove', (e) => {
  if (!state.isPlaying) return;
  const w = getWeapon();
  const sensitivity = (state.isADS ? (w.useScope ? 0.00055 : 0.0012) : 0.0022) * config.sens;
  state.yaw -= e.movementX * sensitivity;
  state.pitch -= e.movementY * sensitivity;
  state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch));
});

document.addEventListener('mousedown', (e) => {
  if (!state.isPlaying) return;
  if (e.button === 0) {
    state.isFiring = true;
    shoot();
  } else if (e.button === 2) {
    state.isADS = true;
  }
});

document.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.isFiring = false;
  if (e.button === 2) state.isADS = false;
});

document.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyP') {
    toggleTuningPanel();
    return;
  }
  if (!state.isPlaying) return;
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Digit1') switchWeapon(0);
  if (e.code === 'Digit2') switchWeapon(1);
  if (e.code === 'KeyQ') switchWeapon((state.currentWeaponIdx + 1) % weapons.length);
});

document.addEventListener('wheel', (e) => {
  if (!state.isPlaying) return;
  const next = (state.currentWeaponIdx + (e.deltaY > 0 ? 1 : -1) + weapons.length) % weapons.length;
  switchWeapon(next);
});

document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main Loop
const clock = new THREE.Clock();
camera.position.set(0, PLAYER_HEIGHT, 15);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.isPlaying) {
    // Camera orientation (single crisp directional kick on shot, smooth recovery)
    const recover = Math.min(1, dt * config.recover);
    state.recoilPitch += (0 - state.recoilPitch) * recover;
    state.recoilYaw += (0 - state.recoilYaw) * recover;

    camera.rotation.order = 'YXZ';
    camera.rotation.y = state.yaw + state.recoilYaw;
    camera.rotation.x = Math.max(
      -Math.PI / 2 + 0.05,
      Math.min(Math.PI / 2 - 0.05, state.pitch + state.recoilPitch)
    );
    camera.rotation.z = state.recoilPitch * config.camRoll;

    // Movement
    const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    const moveDir = new THREE.Vector3();

    if (keys['KeyW']) moveDir.add(forward);
    if (keys['KeyS']) moveDir.sub(forward);
    if (keys['KeyD']) moveDir.add(right);
    if (keys['KeyA']) moveDir.sub(right);
    if (touchMove.x !== 0 || touchMove.y !== 0) {
      moveDir.addScaledVector(forward, touchMove.y);
      moveDir.addScaledVector(right, touchMove.x);
    }
    if (moveDir.lengthSq() > 0) moveDir.normalize();

    const speed = keys['ShiftLeft'] && !state.isADS ? 10.5 : state.isADS ? 4.5 : 7.0;
    camera.position.addScaledVector(moveDir, speed * dt);

    // Jump & Gravity
    if (keys['Space'] && state.onGround) {
      state.velocity.y = JUMP_SPEED;
      state.onGround = false;
    }
    state.velocity.y -= GRAVITY * dt;
    camera.position.y += state.velocity.y * dt;

    if (camera.position.y <= PLAYER_HEIGHT) {
      camera.position.y = PLAYER_HEIGHT;
      state.velocity.y = 0;
      state.onGround = true;
    }

    resolveHorizontalCollisions(camera.position);

    // Auto-fire & Cooldowns
    const w = getWeapon();
    if (state.fireCooldown > 0) state.fireCooldown -= dt;
    if (state.isFiring && w.auto) shoot();

    // Bolt-action cycling timer & casing ejection
    if (state.boltTimer > 0) {
      state.boltTimer = Math.max(0, state.boltTimer - dt);
      const progress = 1 - state.boltTimer / state.boltDuration;
      if (!state.casingEjected && progress >= 0.36) {
        state.casingEjected = true;
        ejectBrassCasing(true);
      }
    }

    // Reload timer
    if (state.isReloading) {
      state.reloadTimer -= dt;
      if (state.reloadTimer <= 0) {
        const needed = w.magSize - w.mag;
        const taken = Math.min(needed, w.reserve);
        w.mag += taken;
        w.reserve -= taken;
        state.isReloading = false;
        reloadBanner.classList.add('hidden');
        updateHUD();
      }
    }

    // Weapon switch (holster -> swap -> draw) animation
    let switchY = 0;
    let switchPitch = 0;
    if (state.switchTimer > 0) {
      state.switchTimer = Math.max(0, state.switchTimer - dt);
      const p = 1 - state.switchTimer / state.switchDuration;
      if (p < 0.45) {
        // Holster current weapon
        const t = p / 0.45;
        switchY = -0.45 * t * t;
        switchPitch = -0.65 * t;
      } else {
        // Swap mesh at bottom of holster
        if (!state.swappedDuringSwitch && state.pendingWeaponIdx !== -1) {
          state.swappedDuringSwitch = true;
          weapons[state.currentWeaponIdx].mesh.visible = false;
          state.currentWeaponIdx = state.pendingWeaponIdx;
          weapons[state.currentWeaponIdx].mesh.visible = true;
          state.pendingWeaponIdx = -1;
          sfx.playSwitch();
          updateHUD();
        }
        // Draw new weapon
        const t = (p - 0.45) / 0.55;
        const easeOut = 1 - (1 - t) * (1 - t);
        switchY = -0.45 * (1 - easeOut);
        switchPitch = -0.65 * (1 - easeOut);
      }
    }

    // ADS FOV, Sniper Scope & Weapon Animation
    const canADS = state.isADS && !state.isReloading && state.boltTimer <= 0 && state.switchTimer <= 0;
    const scoping = canADS && w.useScope;
    sniperScopeEl.classList.toggle('hidden', !scoping);
    crosshair.classList.toggle('hidden', canADS);
    weaponGroup.visible = !scoping;

    const targetFov = canADS ? w.adsFov : 75;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
    camera.updateProjectionMatrix();

    state.recoil = Math.max(0, state.recoil - dt * 0.45);
    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 55);
    if (muzzleFlashTimer > 0) {
      muzzleFlashTimer -= dt;
      if (muzzleFlashTimer <= 0) muzzleFlash.visible = false;
    }

    const moving = moveDir.lengthSq() > 0 && state.onGround;
    if (moving) state.bobTime += dt * (keys['ShiftLeft'] ? 12 : 8);
    const bobX = moving ? Math.cos(state.bobTime) * 0.008 : 0;
    const bobY = moving ? Math.abs(Math.sin(state.bobTime)) * 0.01 : 0;

    // Bolt-cycle weapon tilt & pull animation
    let boltRoll = 0;
    let boltPitch = 0;
    let boltZ = 0;
    if (state.boltTimer > 0) {
      const p = 1 - state.boltTimer / state.boltDuration;
      const env = Math.sin(p * Math.PI);
      boltRoll = env * 0.38;
      boltPitch = env * 0.14;
      boltZ = Math.sin(p * Math.PI * 2) * 0.04;
    }

    const targetX = canADS ? 0 : 0.24;
    const targetY = (canADS ? -0.108 : -0.22) + switchY;
    const targetZ = (canADS ? -0.24 : -0.42) + state.recoil + boltZ;

    weaponGroup.position.x += (targetX + bobX - weaponGroup.position.x) * Math.min(1, dt * 16);
    weaponGroup.position.y += (targetY - bobY - weaponGroup.position.y) * Math.min(1, dt * 20);
    weaponGroup.position.z += (targetZ - weaponGroup.position.z) * Math.min(1, dt * 20);
    weaponGroup.rotation.x = state.recoil * 1.6 + boltPitch + switchPitch;
    weaponGroup.rotation.z = boltRoll;

    // Crosshair spread & enemy target detection
    const chGap = state.isADS ? 3 : 6 + state.recoil * 80 + (moving ? 4 : 0);
    crosshair.style.setProperty('--gap', `${chGap}px`);

    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const aimHits = enemies.length > 0 ? raycaster.intersectObjects(enemies.map((e) => e.mesh), true) : [];
    const onTarget = aimHits.length > 0;
    crosshair.classList.toggle('on-target', onTarget);
    sniperScopeEl.classList.toggle('on-target', onTarget);

    // Hitmarker fade
    if (state.hitmarkerTimer > 0) {
      state.hitmarkerTimer -= dt;
      if (state.hitmarkerTimer <= 0) hitmarker.classList.remove('active');
    }

    // Damage vignette fade
    if (state.damageFlash > 0) {
      state.damageFlash = Math.max(0, state.damageFlash - dt * 2.5);
      damageVignette.style.opacity = state.damageFlash.toFixed(2);
    }

    // Update Moving Targets (strafe left & right along range rails, no shooting)
    for (const enemy of enemies) {
      enemy.mesh.position.x += enemy.dir * enemy.speed * config.enemySpeed * dt;
      if (enemy.mesh.position.x >= enemy.maxX) {
        enemy.mesh.position.x = enemy.maxX;
        enemy.dir = -1;
      } else if (enemy.mesh.position.x <= enemy.minX) {
        enemy.mesh.position.x = enemy.minX;
        enemy.dir = 1;
      }
    }
  }

  // Update Sniper Ballistic Projectiles (PUBG-style travel time & drop)
  const segRay = new THREE.Raycaster();
  const enemyMeshesForBullets = enemies.map((e) => e.mesh);
  for (let i = playerBullets.length - 1; i >= 0; i--) {
    const b = playerBullets[i];
    const prevPos = b.pos.clone();
    b.vel.y -= config.sniperDrop * dt; // Configurable gravity bullet drop
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;

    const seg = new THREE.Vector3().subVectors(b.pos, prevPos);
    const segLen = seg.length();
    let hitSomething = false;

    if (segLen > 0) {
      segRay.set(prevPos, seg.clone().normalize());
      segRay.far = segLen;
      const enemyHits = enemyMeshesForBullets.length > 0 ? segRay.intersectObjects(enemyMeshesForBullets, true) : [];
      const wallHits = segRay.intersectObjects(arenaMeshes, true);
      const firstEnemy = enemyHits[0];
      const firstWall = wallHits[0];

      if (firstEnemy && (!firstWall || firstEnemy.distance <= firstWall.distance)) {
        const enemy = firstEnemy.object.userData.enemy;
        const isHeadshot = firstEnemy.object.userData.hitbox === 'head';
        if (enemy) {
          applyEnemyHit(enemy, isHeadshot, firstEnemy.point, b.damage, b.headshotDamage);
        }
        hitSomething = true;
      } else if (firstWall) {
        spawnBulletHole(firstWall, true);
        hitSomething = true;
      }
    }

    if (hitSomething || b.life <= 0 || b.pos.y < 0 || b.pos.z < -30) {
      scene.remove(b.mesh);
      playerBullets.splice(i, 1);
    } else {
      b.mesh.position.copy(b.pos);
      b.mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.vel.clone().normalize()
      );
    }
  }

  // Update Bullet Holes (fade out over 0.5s)
  for (let i = bulletHoles.length - 1; i >= 0; i--) {
    const h = bulletHoles[i];
    h.life -= dt;
    if (h.life <= 0) {
      scene.remove(h.mesh);
      h.mesh.geometry.dispose();
      h.mesh.material.dispose();
      bulletHoles.splice(i, 1);
    } else {
      h.mesh.material.opacity = h.life / h.maxLife;
    }
  }

  // Update Tracers
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].line);
      tracers.splice(i, 1);
    }
  }

  // Update Particles & Casings
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vel.y -= 14 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    if (p.rotVel) {
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
    }
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}

animate();
