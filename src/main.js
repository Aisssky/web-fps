import * as THREE from 'three';
import { loadGameAssets, createFallbackRifle, createFallbackEnemy } from './assets.js';
import { buildArena } from './arena.js';
import { sfx } from './audio.js';
import { RecoilController, sampleConeSpread } from './recoil.js';

// DOM Elements
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const startBtn = document.getElementById('start-btn');
const mapRangeBtn = document.getElementById('map-range-btn');
const mapTacticalBtn = document.getElementById('map-tactical-btn');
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
const adsVignette = document.getElementById('ads-vignette');
const blastFlashEl = document.getElementById('blast-flash');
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
const hasCoarsePrimary = window.matchMedia?.('(pointer: coarse) and (hover: none)').matches ?? false;
const mobileUA =
  navigator.userAgentData?.mobile ??
  /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent);
const isMobile = mobileUA || (hasCoarsePrimary && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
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
  camRoll: 0.0,
  recover: 12.0,
  weaponKick: 1.2,
  fsm: 1.5,
  horizRecoil: 0.018,
  spreadPerShot: 0.004,
  spreadRecover: 8.0,
  casingSpeed: 1.0,
  sens: 1.0,
  vertSens: 1.1,
  viewKickSpring: 0.5,
  camShake: 0.3,
  moveInaccuracy: 1.0,
  sfxVol: 1.0,
  voiceVol: 3.8,
  sniperSpeed: 280,
  sniperDrop: 0.5,
  holeLife: 2.6,
  holeSize: 1.4,
  enemySpeed: 1.0,
  hitFlashTime: 0.13,
  flinchStrength: 1.6,
  taggingSlow: 0.75,
  flashSize: 0.5,
  baseFov: 65,
  sprintFov: 4,
  fovPunch: 0.0,
  weaponSway: 1.7,
  camMotion: 0.4,
  corpseLife: 3.5,
  hitstopMs: 30,
  muzzleLightPower: 1.2,
  ambientLight: 0.75,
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
    if (key === 'ambientLight' && currentLights) {
      currentLights.hemiLight.intensity = 0.85 * config.ambientLight;
      currentLights.dirLight.intensity = 1.35 * config.ambientLight;
    }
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

const camera = new THREE.PerspectiveCamera(defaultConfig.baseFov, window.innerWidth / window.innerHeight, 0.05, 150);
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
    mag: 200,
    magSize: 200,
    reserve: 100000,
    maxReserve: 100000,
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
    mag: 200,
    magSize: 200,
    reserve: 100000,
    maxReserve: 100000,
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
  wpnPitchKick: 0,
  wpnRollKick: 0,
  moveBlend: 0,
  burstCount: 0,
  burstResetTimer: 0,
  currentSpread: 0,
  yaw: 0,
  pitch: 0,
  velocity: new THREE.Vector3(),
  playerVelXZ: new THREE.Vector2(),
  horizSpeed: 0,
  onGround: true,
  bobTime: 0,
  hitmarkerTimer: 0,
  damageFlash: 0,
  fovPulse: 0,
  swayX: 0,
  swayY: 0,
  strafeRoll: 0,
  landDip: 0,
  landVel: 0,
  breathTime: 0,
  blastFlash: 0,
  hitstopTimer: 0,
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
const debrisParts = [];

let currentMapGroup = null;
let currentLights = null;
let currentMapId = 'range';
let currentSpawnPos = new THREE.Vector3(0, 1.7, 15);
let colliders = [];
let arenaMeshes = [];
let ramps = [];
let ladders = [];
let arenaHalf = 16.5;
let targetLanes = [];
let weaponPivot = null;
let weaponGroup = null;
let muzzleLight = null;
let muzzleFlash = null;
let muzzleFlashMat = null;
let muzzleFlashTimer = 0;
let enemyTemplate = null;

// Init Assets & World (default: Shooting Range)
const assets = await loadGameAssets();
enemyTemplate = assets.enemy;

function loadMap(mapId) {
  if (currentMapGroup) {
    scene.remove(currentMapGroup);
  }
  currentMapId = mapId;
  const arenaData = buildArena(scene, assets.crate, mapId);
  currentMapGroup = arenaData.mapGroup;
  currentLights = arenaData.lights;
  if (currentLights) {
    currentLights.hemiLight.intensity = 0.85 * config.ambientLight;
    currentLights.dirLight.intensity = 1.35 * config.ambientLight;
  }
  colliders = arenaData.colliders;
  arenaMeshes = arenaData.arenaMeshes;
  ramps = arenaData.ramps;
  ladders = arenaData.ladders;
  arenaHalf = arenaData.arenaHalf;
  targetLanes = arenaData.targetLanes;
  currentSpawnPos = arenaData.spawnPos.clone();

  mapRangeBtn.classList.toggle('active', mapId === 'range');
  mapTacticalBtn.classList.toggle('active', mapId === 'tactical');

  // Clear active debris & bullet holes on map switch
  debrisParts.forEach((p) => scene.remove(p.mesh));
  debrisParts.length = 0;
  bulletHoles.forEach((h) => scene.remove(h.mesh));
  bulletHoles.length = 0;

  resetGame();
}

mapRangeBtn.addEventListener('click', () => loadMap('range'));
mapTacticalBtn.addEventListener('click', () => loadMap('tactical'));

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

// Setup Rear Shoulder Pivot -> Weapon Viewmodels
weaponPivot = new THREE.Group();
weaponPivot.position.set(0.24, -0.22, -0.16);
camera.add(weaponPivot);

weaponGroup = new THREE.Group();
weaponGroup.position.set(0, 0, -0.26); // Offset forward from shoulder pivot so muzzle climbs naturally
weaponPivot.add(weaponGroup);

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

muzzleLight = new THREE.PointLight(0xffd98a, 0, 16, 1.4);
muzzleLight.castShadow = false;
muzzleLight.position.set(0, 0.04, -1.05);
weaponGroup.add(muzzleLight);
const muzzleHotColor = new THREE.Color(0xffd98a);
const muzzleCoolColor = new THREE.Color(0xff3b1f);
let muzzleLightPeak = 1;

// GLSL Polar Starburst + Noise Muzzle Flash ShaderMaterial
muzzleFlashMat = new THREE.ShaderMaterial({
  uniforms: {
    uSeed: { value: 0.0 },
    uAlpha: { value: 1.0 },
    uCoreColor: { value: new THREE.Color(0xfffbe6) },
    uMidColor: { value: new THREE.Color(0xff7b1c) },
    uOuterColor: { value: new THREE.Color(0xe61910) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uSeed;
    uniform float uAlpha;
    uniform vec3 uCoreColor;
    uniform vec3 uMidColor;
    uniform vec3 uOuterColor;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
    }

    void main() {
      vec2 uv = vUv * 2.0 - 1.0;
      float r = length(uv);
      if (r > 1.0) discard;

      float theta = atan(uv.y, uv.x);
      float n = noise(vec2(theta * 3.5 + uSeed * 6.0, r * 5.0 - uSeed * 4.0));
      float rays = cos(theta * 7.0 + uSeed * 12.0 + n * 2.2) * 0.5 + 0.5;
      rays = pow(rays, 1.8);

      float falloff = pow(smoothstep(1.0, 0.0, r), 1.6);
      float core = smoothstep(0.32, 0.0, r);
      float intensity = (rays * (0.55 + 0.65 * n) * falloff * 1.9 + core * 1.6) * uAlpha;

      vec3 col = mix(uOuterColor, uMidColor, clamp(falloff * 1.15, 0.0, 1.0));
      col = mix(col, uCoreColor, clamp(core + rays * falloff * 0.45, 0.0, 1.0));

      gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});

muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), muzzleFlashMat);
muzzleFlash.position.set(0, 0.02, -0.68);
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
  const count = 3 + Math.min(waveNum * 2, 7);
  for (let i = 0; i < count; i++) {
    const lane = targetLanes[i % targetLanes.length];
    const mesh = enemyTemplate ? enemyTemplate.clone() : createFallbackEnemy();
    const x = lane.minX + Math.random() * (lane.maxX - lane.minX);
    mesh.position.set(x, lane.y || 0, lane.z);
    mesh.rotation.y = 0;
    scene.add(mesh);

    const enemy = {
      mesh,
      hp: 80 + waveNum * 15,
      maxHp: 80 + waveNum * 15,
      speed: 2.8 + Math.random() * 2.2 + Math.min(waveNum * 0.45, 3.0),
      dir: Math.random() < 0.5 ? 1 : -1,
      minX: lane.minX,
      maxX: lane.maxX,
      hitFlash: 0,
      hitFlashHead: false,
      flinchPitch: 0,
      flinchRoll: 0,
      tagTimer: 0,
      materials: [],
    };

    mesh.traverse((child) => {
      if (child.isMesh) {
        child.userData.enemy = enemy;
        if (!child.userData.hitbox) {
          child.userData.hitbox = 'body';
        }
        // Clone material per enemy so hit-flash only affects the struck target
        if (child.material) {
          child.material = child.material.clone();
          enemy.materials.push({
            mat: child.material,
            origEmissive: child.material.emissive ? child.material.emissive.clone() : null,
            origEmissiveIntensity: child.material.emissiveIntensity ?? 1,
          });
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
const recoilCtrl = new RecoilController();
const camShakeOffset = new THREE.Vector3();
let lastRecoilOffset = {
  camPitch: 0,
  camYaw: 0,
  camRoll: 0,
  posX: 0,
  posY: 0,
  posZ: 0,
  bulletPitch: 0,
  bulletYaw: 0,
};

function getMovementInaccuracy() {
  const moveFactor = Math.min(1.5, state.horizSpeed / 7.0);
  const airPenalty = state.onGround ? 0 : 0.032;
  const movePenalty = moveFactor * (state.isADS ? 0.008 : 0.022);
  return (movePenalty + airPenalty) * config.moveInaccuracy;
}

function shoot() {
  const w = getWeapon();
  if (state.isReloading || state.boltTimer > 0 || state.switchTimer > 0 || state.fireCooldown > 0) return;
  if (w.mag <= 0) {
    startReload();
    return;
  }

  // Ensure camera world matrix reflects current-frame movement & look before raycasting
  camera.updateMatrixWorld(true);

  w.mag--;
  state.fireCooldown = w.fireRate;
  // 1. Physical shoulder-stop kickback + independent weapon muzzle climb around shoulder pivot
  const maxKick = w.boltAction ? 0.09 : state.isADS ? 0.026 : 0.052;
  const kickAdd = (w.boltAction ? 0.085 : state.isADS ? 0.018 : 0.032) * config.weaponKick;
  state.recoil = Math.min(state.recoil + kickAdd, maxKick);
  state.wpnPitchKick = Math.min(
    w.boltAction ? 0.28 : 0.16,
    state.wpnPitchKick + (w.boltAction ? 0.22 : state.isADS ? 0.045 : 0.075) * config.weaponKick
  );
  state.wpnRollKick = (Math.random() - 0.5) * (w.boltAction ? 0.14 : 0.07) * config.weaponKick;

  // Capture pre-shot recoil so bullet 1 hits dead center on crosshair,
  // while subsequent shots climb to pitchCap and sway horizontally at the top.
  const preBulletPitch = recoilCtrl.bulletPitch;
  const preBulletYaw = recoilCtrl.bulletYaw;

  // 2. Valorant-style Pitch-Cap Recoil + Minimal Steady ViewKick
  recoilCtrl.applyShot({
    basePitch: w.recoilPitch,
    horizBase: w.boltAction ? w.recoilYaw : config.horizRecoil,
    fsm: config.fsm,
    burstCount: state.burstCount,
    isADS: state.isADS,
    isBolt: !!w.boltAction,
    viewKickScale: config.viewKickSpring,
  });

  const flicker = 0.82 + Math.random() * 0.36;
  muzzleLightPeak = (w.id === 'sniper' ? 85 : 36) * config.muzzleLightPower * flicker;
  muzzleLight.intensity = muzzleLightPeak;
  muzzleLight.color.copy(muzzleHotColor);
  muzzleFlash.position.z = w.id === 'sniper' ? -0.92 : -0.68;
  const flashScale = (w.id === 'sniper' ? 1.55 : 0.85 + Math.random() * 0.35) * config.flashSize;
  muzzleFlash.scale.set(flashScale, flashScale, 1);
  muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
  muzzleFlashMat.uniforms.uSeed.value = Math.random() * 100;
  muzzleFlashMat.uniforms.uAlpha.value = 1.0;
  muzzleFlash.visible = true;
  muzzleFlashTimer = 0.06;
  state.fovPulse = Math.min(8, state.fovPulse + (w.id === 'sniper' ? config.fovPunch : config.fovPunch * 0.22));
  if (w.id === 'sniper') state.blastFlash = 1.0;
  if (w.id === 'sniper') {
    sfx.playSniperShot();
  } else {
    sfx.playShot();
    ejectBrassCasing(false);
  }

  // Dynamic Polar Cone Spread (Base + Bloom + Movement/Airborne Inaccuracy)
  const baseSpread = state.isADS ? w.spreadAds : w.spreadHip;
  const moveErr = getMovementInaccuracy();
  const spread = baseSpread + (w.boltAction ? 0 : state.currentSpread) + moveErr;
  const coneOffset = sampleConeSpread(spread);
  const ndc = new THREE.Vector2(coneOffset.x, coneOffset.y);
  raycaster.setFromCamera(ndc, camera);

  // Offset bullet ray above/beside steady camera according to separated bullet recoil
  const extraPitch = preBulletPitch - lastRecoilOffset.camPitch;
  const extraYaw = preBulletYaw - lastRecoilOffset.camYaw;
  if (extraPitch !== 0 || extraYaw !== 0) {
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    raycaster.ray.direction
      .applyAxisAngle(camRight, extraPitch)
      .applyAxisAngle(camUp, extraYaw)
      .normalize();
  }

  // Accumulate burst & bloom for next shot
  state.burstCount++;
  state.burstResetTimer = 0.35;
  if (!w.boltAction) {
    const bloomAdd = state.burstCount <= 3 ? config.spreadPerShot * 0.25 : config.spreadPerShot;
    state.currentSpread = Math.min(0.065, state.currentSpread + bloomAdd);
  }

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
        applyEnemyHit(
          enemy,
          isHeadshot,
          firstEnemy.point,
          w.damage,
          w.headshotDamage,
          raycaster.ray.direction.clone().normalize(),
          false
        );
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

function applyEnemyHit(enemy, isHeadshot, hitPoint, bodyDmg, headDmg, shotDir, isSniper = false) {
  const dmg = isHeadshot ? headDmg : bodyDmg;
  enemy.hp -= dmg;

  // 1. Real hit audio (armor metallic vs headshot crack)
  sfx.playHit(isHeadshot);

  // 2. Material Hit Flash
  enemy.hitFlash = config.hitFlashTime;
  enemy.hitFlashHead = isHeadshot;

  // 3. Procedural Flinch & Tagging Slowdown
  const heavyScale = isSniper || bodyDmg >= 80 ? 1.7 : 1.0;
  const flinchAmp = (isHeadshot ? 0.34 : 0.2) * heavyScale * config.flinchStrength;
  enemy.flinchPitch = Math.max(-0.55, enemy.flinchPitch - flinchAmp);
  enemy.flinchRoll = (Math.random() < 0.5 ? -1 : 1) * flinchAmp * 0.55;
  enemy.tagTimer = 0.2;

  // 4. UI Hitmarker
  state.hitmarkerTimer = 0.12;
  hitmarker.classList.add('active');
  hitmarker.classList.toggle('headshot', isHeadshot);

  // 5. Surface-Differentiated Particles (Armor Sparks vs Headshot Overload)
  if (isHeadshot) {
    spawnParticles(hitPoint, 0xf59e0b, 14, { spread: 10, up: 6, size: 0.065, life: 0.4 });
    spawnParticles(hitPoint, 0xff2a1a, 8, { spread: 8, up: 5, size: 0.055, life: 0.35 });
  } else {
    spawnParticles(hitPoint, 0xfef08a, 7, { spread: 9, up: 5, size: 0.045, life: 0.28 });
    spawnParticles(hitPoint, 0xe2e8f0, 4, { spread: 7, up: 4, size: 0.04, life: 0.25 });
  }

  if (enemy.hp <= 0) {
    killEnemy(enemy, isHeadshot, shotDir, isSniper);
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

function shatterEnemyParts(enemy, isHeadshot, shotDir, isSniper) {
  enemy.mesh.updateMatrixWorld(true);
  const center = enemy.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0));
  const pushDir = shotDir ? shotDir.clone().normalize() : new THREE.Vector3(0, 0, -1);
  const power = isSniper ? 1.85 : 1.0;

  const meshes = [];
  enemy.mesh.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });

  const wp = new THREE.Vector3();
  const wq = new THREE.Quaternion();
  const ws = new THREE.Vector3();

  for (const part of meshes) {
    part.getWorldPosition(wp);
    part.getWorldQuaternion(wq);
    part.getWorldScale(ws);

    scene.add(part);
    part.position.copy(wp);
    part.quaternion.copy(wq);
    part.scale.copy(ws);

    const outward = new THREE.Vector3().subVectors(wp, center);
    if (outward.lengthSq() < 0.001) outward.set(Math.random() - 0.5, 0.5, Math.random() - 0.5);
    outward.normalize();

    const isHeadPart = part.userData.hitbox === 'head';
    const headBoost = isHeadshot && isHeadPart ? 2.1 : 1.0;

    const vel = new THREE.Vector3()
      .addScaledVector(pushDir, (4.2 + Math.random() * 3.5) * power * headBoost)
      .addScaledVector(outward, (2.2 + Math.random() * 2.8) * power);
    vel.y += (2.8 + Math.random() * 3.2) * headBoost;

    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 14 * headBoost,
      (Math.random() - 0.5) * 14 * headBoost,
      (Math.random() - 0.5) * 14 * headBoost
    );

    debrisParts.push({
      mesh: part,
      baseScale: ws.clone(),
      vel,
      rotVel,
      radius: 0.16,
      life: config.corpseLife + Math.random() * 0.6,
      resting: false,
    });
  }

  // Cap active debris count for smooth 60fps
  while (debrisParts.length > 160) {
    const oldest = debrisParts.shift();
    scene.remove(oldest.mesh);
  }
}

function killEnemy(enemy, isHeadshot, shotDir, isSniper = false) {
  const idx = enemies.indexOf(enemy);
  if (idx === -1) return;
  enemies.splice(idx, 1);

  // Micro Hitstop on kill for tactile weight
  if (config.hitstopMs > 0) {
    state.hitstopTimer = (config.hitstopMs / 1000) * (isSniper || isHeadshot ? 1.35 : 1.0);
  }

  // Detach all 18 real robot armor parts with directional physics & floor bounce
  shatterEnemyParts(enemy, isHeadshot, shotDir, isSniper);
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
  weapons[0].reserve = 100000;
  weapons[1].mag = weapons[1].magSize;
  weapons[1].reserve = 100000;
  state.isReloading = false;
  state.isGameOver = false;
  state.yaw = 0;
  state.pitch = 0;
  state.velocity.set(0, 0, 0);
  state.playerVelXZ.set(0, 0);
  state.horizSpeed = 0;
  state.currentSpread = 0;
  state.burstCount = 0;
  state.burstResetTimer = 0;
  recoilCtrl.reset();

  camera.position.copy(currentSpawnPos);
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

// Floor Height (Ground + Ramps + Platforms) & Ladder Check
function getFloorHeight(x, z, feetY) {
  let floorY = 0;

  // Check ramps
  for (const r of ramps) {
    if (x >= r.xMin - 0.3 && x <= r.xMax + 0.3) {
      const zMin = Math.min(r.zStart, r.zEnd);
      const zMax = Math.max(r.zStart, r.zEnd);
      if (z >= zMin - 0.25 && z <= zMax + 0.25) {
        const t = Math.max(0, Math.min(1, (z - r.zStart) / (r.zEnd - r.zStart)));
        const rampY = r.yStart + (r.yEnd - r.yStart) * t;
        if (rampY <= feetY + 0.65 && rampY > floorY) {
          floorY = rampY;
        }
      }
    }
  }

  // Check platform tops
  for (const box of colliders) {
    if (
      x >= box.min.x - PLAYER_RADIUS * 0.7 &&
      x <= box.max.x + PLAYER_RADIUS * 0.7 &&
      z >= box.min.z - PLAYER_RADIUS * 0.7 &&
      z <= box.max.z + PLAYER_RADIUS * 0.7
    ) {
      if (box.max.y <= feetY + 0.55 && box.max.y > floorY) {
        floorY = box.max.y;
      }
    }
  }

  return floorY;
}

function isOnLadder(pos) {
  const feetY = pos.y - PLAYER_HEIGHT;
  for (const l of ladders) {
    if (
      pos.x >= l.xMin &&
      pos.x <= l.xMax &&
      pos.z >= l.zMin &&
      pos.z <= l.zMax &&
      feetY >= l.yMin - 0.2 &&
      feetY <= l.yMax
    ) {
      return l;
    }
  }
  return null;
}

// Collision Resolution (ignores step-up platforms <= feetY + 0.55)
function resolveHorizontalCollisions(pos) {
  pos.x = Math.max(-arenaHalf, Math.min(arenaHalf, pos.x));
  pos.z = Math.max(-arenaHalf, Math.min(arenaHalf, pos.z));

  const feetY = pos.y - PLAYER_HEIGHT;
  const playerBox = new THREE.Box3(
    new THREE.Vector3(pos.x - PLAYER_RADIUS, feetY + 0.55, pos.z - PLAYER_RADIUS),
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

      playerBox.min.set(pos.x - PLAYER_RADIUS, feetY + 0.55, pos.z - PLAYER_RADIUS);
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
  bindSlider('fsm', 1),
  bindSlider('horizRecoil', 3),
  bindSlider('spreadPerShot', 3),
  bindSlider('spreadRecover', 1),
  bindSlider('casingSpeed', 1),
  bindSlider('sens', 1),
  bindSlider('vertSens', 2),
  bindSlider('viewKickSpring', 1),
  bindSlider('camShake', 1),
  bindSlider('moveInaccuracy', 1),
  bindSlider('sfxVol', 1),
  bindSlider('voiceVol', 1),
  bindSlider('sniperSpeed', 0),
  bindSlider('sniperDrop', 1),
  bindSlider('holeLife', 1),
  bindSlider('holeSize', 1),
  bindSlider('enemySpeed', 1),
  bindSlider('hitFlashTime', 2),
  bindSlider('flinchStrength', 1),
  bindSlider('taggingSlow', 2),
  bindSlider('flashSize', 1),
  bindSlider('baseFov', 0),
  bindSlider('sprintFov', 0),
  bindSlider('fovPunch', 1),
  bindSlider('weaponSway', 1),
  bindSlider('camMotion', 1),
  bindSlider('corpseLife', 1),
  bindSlider('hitstopMs', 0),
  bindSlider('muzzleLightPower', 1),
  bindSlider('ambientLight', 2),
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
        const comp = recoilCtrl.consumeMouseCompensation(-dy * sens * config.vertSens, -dx * sens);
        state.yaw += comp.dYaw;
        state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch + comp.dPitch));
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
        const comp = recoilCtrl.consumeMouseCompensation(-dy * sens * config.vertSens, -dx * sens);
        state.yaw += comp.dYaw;
        state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch + comp.dPitch));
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
  const comp = recoilCtrl.consumeMouseCompensation(
    -e.movementY * sensitivity * config.vertSens,
    -e.movementX * sensitivity
  );
  state.yaw += comp.dYaw;
  state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch + comp.dPitch));

  // Weapon inertia sway (tight shouldered bounds)
  const maxX = state.isADS ? 0.004 : 0.018;
  const maxY = state.isADS ? 0.003 : 0.014;
  const swayMult = (state.isADS ? 0.15 : 0.6) * config.weaponSway;
  state.swayX = Math.max(-maxX, Math.min(maxX, state.swayX - e.movementX * 0.00018 * swayMult));
  state.swayY = Math.max(-maxY, Math.min(maxY, state.swayY + e.movementY * 0.00018 * swayMult));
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
loadMap('range');

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.05);

  // Micro Hitstop: briefly freeze world sim on kill while keeping camera/input smooth
  let simDt = rawDt;
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - rawDt);
    simDt = 0;
  }
  const dt = rawDt;

  if (state.isPlaying) {
    // Burst reset timer & exponential spread decay
    if (state.burstResetTimer > 0) {
      state.burstResetTimer -= dt;
      if (state.burstResetTimer <= 0) {
        state.burstCount = 0;
      }
    }
    if (!state.isFiring && state.currentSpread > 0) {
      state.currentSpread *= Math.exp(-config.spreadRecover * dt);
      if (state.currentSpread < 0.0002) state.currentSpread = 0;
    }

    // Valorant-style Steady Camera + Separated Bullet Pitch-Cap Recoil Update
    lastRecoilOffset = recoilCtrl.update(dt, state.isFiring, config.recover, {
      isADS: state.isADS,
      camFollow: 0.25,
      shakeScale: config.camShake,
    });
    camShakeOffset
      .set(lastRecoilOffset.posX, lastRecoilOffset.posY, lastRecoilOffset.posZ)
      .applyQuaternion(camera.quaternion);

    // Strafe lean applied subtly to weapon only (keeps camera horizon 100% level!)
    let strafeInput = 0;
    if (keys['KeyD']) strafeInput += 1;
    if (keys['KeyA']) strafeInput -= 1;
    if (touchMove.x !== 0) strafeInput = touchMove.x;
    const targetStrafeRoll = -strafeInput * (state.isADS ? 0.012 : 0.035) * config.camMotion;
    state.strafeRoll += (targetStrafeRoll - state.strafeRoll) * Math.min(1, dt * 14);

    camera.rotation.order = 'YXZ';
    camera.rotation.y = state.yaw + lastRecoilOffset.camYaw;
    camera.rotation.x = Math.max(
      -Math.PI / 2 + 0.05,
      Math.min(Math.PI / 2 - 0.05, state.pitch + lastRecoilOffset.camPitch)
    );
    camera.rotation.z = lastRecoilOffset.camRoll;

    // Movement with smooth acceleration / crisp deceleration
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

    const targetSpeed = keys['ShiftLeft'] && !state.isADS ? 10.5 : state.isADS ? 4.5 : 7.0;
    const targetVx = moveDir.x * targetSpeed;
    const targetVz = moveDir.z * targetSpeed;
    const accelRate = moveDir.lengthSq() > 0 ? 14 : 18; // Crisp stopping for tactical control
    const blend = Math.min(1, dt * accelRate);
    state.playerVelXZ.x += (targetVx - state.playerVelXZ.x) * blend;
    state.playerVelXZ.y += (targetVz - state.playerVelXZ.y) * blend;
    state.horizSpeed = state.playerVelXZ.length();
    camera.position.x += state.playerVelXZ.x * dt;
    camera.position.z += state.playerVelXZ.y * dt;

    // Jump, Ladder Climbing, Slopes & Landing Spring Dip
    const wasOnGround = state.onGround;
    const ladder = isOnLadder(camera.position);
    const climbingUp = ladder && (keys['KeyW'] || keys['Space'] || touchMove.y > 0.3);
    const climbingDown = ladder && (keys['KeyS'] || touchMove.y < -0.3);

    if (ladder && (climbingUp || climbingDown)) {
      state.velocity.y = climbingUp ? 4.5 : -3.8;
      state.onGround = false;
      camera.position.y += state.velocity.y * dt;
      if (camera.position.y - PLAYER_HEIGHT >= ladder.yMax - 0.1) {
        camera.position.z -= 0.45; // Step cleanly onto top platform
      }
    } else {
      if (keys['Space'] && state.onGround) {
        state.velocity.y = JUMP_SPEED;
        state.onGround = false;
      }
      state.velocity.y -= GRAVITY * dt;
      camera.position.y += state.velocity.y * dt;
    }

    const baseFeetY = camera.position.y - PLAYER_HEIGHT;
    const floorY = getFloorHeight(camera.position.x, camera.position.z, baseFeetY);
    const minEyeY = floorY + PLAYER_HEIGHT;

    if (camera.position.y <= minEyeY) {
      if (!wasOnGround && state.velocity.y < -2) {
        state.landVel = Math.max(-1.6, state.velocity.y * 0.14) * config.camMotion;
      }
      camera.position.y = minEyeY;
      state.velocity.y = 0;
      state.onGround = true;
    } else if (!ladder) {
      state.onGround = false;
    }

    // Spring-damper for landing dip
    const dipAccel = -140 * state.landDip - 16 * state.landVel;
    state.landVel += dipAccel * dt;
    state.landDip += state.landVel * dt;
    camera.position.y = Math.max(minEyeY - 0.25, camera.position.y + state.landDip);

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

    // ADS FOV, Sprint FOV, FOV Punch, Dynamic Vignette & Weapon Animation
    const canADS = state.isADS && !state.isReloading && state.boltTimer <= 0 && state.switchTimer <= 0;
    const scoping = canADS && w.useScope;
    sniperScopeEl.classList.toggle('hidden', !scoping);
    crosshair.classList.toggle('hidden', canADS);
    weaponGroup.visible = !scoping;

    // Lightweight Post-Processing: ADS Tunnel Vignette + Sniper Blast Edge Pulse
    adsVignette.style.opacity = canADS && !scoping ? '0.65' : '0';
    if (state.blastFlash > 0) {
      state.blastFlash = Math.max(0, state.blastFlash - dt * 7.5);
      blastFlashEl.style.opacity = state.blastFlash.toFixed(2);
    }

    const isSprinting = keys['ShiftLeft'] && !canADS && moveDir.lengthSq() > 0 && state.onGround;
    state.fovPulse *= Math.exp(-16 * dt);
    if (state.fovPulse < 0.02) state.fovPulse = 0;

    const targetFov = (canADS ? w.adsFov : config.baseFov + (isSprinting ? config.sprintFov : 0)) + state.fovPulse;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
    camera.updateProjectionMatrix();

    state.recoil *= Math.exp(-18 * dt);
    if (state.recoil < 0.0005) state.recoil = 0;
    state.wpnPitchKick *= Math.exp(-16 * dt);
    state.wpnRollKick *= Math.exp(-16 * dt);

    if (muzzleLight.intensity > 0.05) {
      muzzleLight.intensity *= Math.exp(-26 * dt);
      const t = Math.max(0, Math.min(1, muzzleLight.intensity / Math.max(1, muzzleLightPeak)));
      muzzleLight.color.copy(muzzleCoolColor).lerp(muzzleHotColor, t);
    } else {
      muzzleLight.intensity = 0;
    }
    if (muzzleFlashTimer > 0) {
      muzzleFlashTimer -= dt;
      muzzleFlashMat.uniforms.uAlpha.value = Math.max(0, muzzleFlashTimer / 0.06);
      if (muzzleFlashTimer <= 0) muzzleFlash.visible = false;
    }

    // Figure-8 Lissajous Locomotion Bobbing (smoothly blended by movement state)
    const moving = moveDir.lengthSq() > 0 && state.onGround;
    const targetBlend = moving ? 1 : 0;
    state.moveBlend += (targetBlend - state.moveBlend) * Math.min(1, dt * 10);
    if (state.moveBlend > 0.01) {
      state.bobTime += dt * (keys['ShiftLeft'] ? 10.5 : 7.2);
    }
    const bobScale = (canADS ? 0.18 : 1.0) * state.moveBlend;
    const bobX = Math.sin(state.bobTime) * 0.012 * bobScale;
    const bobY = Math.sin(state.bobTime * 2 + Math.PI / 2) * 0.008 * bobScale;

    // Weapon Inertia Sway + Subtle Breathing (stiff shouldered recovery)
    state.breathTime += dt;
    const breathAmp = (canADS ? 0.0008 : 0.0022) * config.weaponSway;
    const breathY = Math.sin(state.breathTime * 2.1) * breathAmp;
    state.swayX += (0 - state.swayX) * Math.min(1, dt * 15);
    state.swayY += (0 - state.swayY) * Math.min(1, dt * 15);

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

    // Drive Rear Shoulder Pivot (muzzle climbs around stock!)
    const targetX = (canADS ? 0 : 0.24) + state.swayX;
    const targetY = (canADS ? -0.108 : -0.22) + switchY + state.swayY + breathY + state.landDip * 0.45;
    const targetZ = (canADS ? 0.02 : -0.16) + state.recoil + boltZ;

    weaponPivot.position.x += (targetX + bobX - weaponPivot.position.x) * Math.min(1, dt * 16);
    weaponPivot.position.y += (targetY + bobY - weaponPivot.position.y) * Math.min(1, dt * 20);
    weaponPivot.position.z += (targetZ - weaponPivot.position.z) * Math.min(1, dt * 20);
    weaponPivot.rotation.x =
      state.wpnPitchKick +
      lastRecoilOffset.bulletPitch * 0.72 +
      boltPitch +
      switchPitch +
      state.swayY * 0.6;
    weaponPivot.rotation.y = lastRecoilOffset.bulletYaw * 0.75 + state.swayX * 0.75;
    weaponPivot.rotation.z = boltRoll + state.wpnRollKick + state.strafeRoll - state.swayX * 0.5;

    // Crosshair spread & enemy target detection (synced with dynamic Bloom + Movement Error)
    const chGap = state.isADS
      ? 3
      : 6 + state.recoil * 60 + state.currentSpread * 380 + getMovementInaccuracy() * 340;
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

    // Update Moving Targets (strafe + Hit Flash + Procedural Flinch + Tagging)
    for (const enemy of enemies) {
      // Tagging slowdown on hit
      let tagMult = 1.0;
      if (enemy.tagTimer > 0) {
        enemy.tagTimer = Math.max(0, enemy.tagTimer - dt);
        tagMult = 1 - config.taggingSlow;
      }

      enemy.mesh.position.x += enemy.dir * enemy.speed * config.enemySpeed * tagMult * dt;
      if (enemy.mesh.position.x >= enemy.maxX) {
        enemy.mesh.position.x = enemy.maxX;
        enemy.dir = -1;
      } else if (enemy.mesh.position.x <= enemy.minX) {
        enemy.mesh.position.x = enemy.minX;
        enemy.dir = 1;
      }

      // Procedural Flinch spring recovery
      const flinchRecover = Math.min(1, dt * 14);
      enemy.flinchPitch += (0 - enemy.flinchPitch) * flinchRecover;
      enemy.flinchRoll += (0 - enemy.flinchRoll) * flinchRecover;
      enemy.mesh.rotation.x = enemy.flinchPitch;
      enemy.mesh.rotation.z = enemy.flinchRoll;

      // Material Hit Flash update
      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
        const ratio = config.hitFlashTime > 0 ? enemy.hitFlash / config.hitFlashTime : 0;
        const flashColor = enemy.hitFlashHead ? 0xffaa00 : 0xffffff;
        for (const item of enemy.materials) {
          if (item.mat.emissive && item.origEmissive) {
            if (ratio > 0) {
              item.mat.emissive.setHex(flashColor);
              item.mat.emissiveIntensity = 1.8 * ratio;
            } else {
              item.mat.emissive.copy(item.origEmissive);
              item.mat.emissiveIntensity = item.origEmissiveIntensity;
            }
          }
        }
      }

      // Low-HP (<40%) occasional damage sparks
      if (enemy.hp < enemy.maxHp * 0.4 && Math.random() < dt * 4) {
        const sparkPos = enemy.mesh.position.clone().add(new THREE.Vector3(0, 1.3, 0));
        spawnParticles(sparkPos, 0xf59e0b, 2, { spread: 4, up: 3, size: 0.04, life: 0.25 });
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
          applyEnemyHit(
            enemy,
            isHeadshot,
            firstEnemy.point,
            b.damage,
            b.headshotDamage,
            b.vel.clone().normalize(),
            true
          );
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

  // Update Shattered Robot Debris (Euler Gravity + Floor Bounce + Settle + Shrink Fade)
  for (let i = debrisParts.length - 1; i >= 0; i--) {
    const p = debrisParts[i];
    p.life -= simDt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      debrisParts.splice(i, 1);
      continue;
    }

    if (!p.resting && simDt > 0) {
      p.vel.y -= 22 * simDt;
      p.vel.x *= Math.pow(0.985, simDt * 60);
      p.vel.z *= Math.pow(0.985, simDt * 60);

      p.mesh.position.addScaledVector(p.vel, simDt);
      p.mesh.rotation.x += p.rotVel.x * simDt;
      p.mesh.rotation.y += p.rotVel.y * simDt;
      p.mesh.rotation.z += p.rotVel.z * simDt;

      // Floor collision & bounce
      if (p.mesh.position.y <= p.radius) {
        p.mesh.position.y = p.radius;
        p.vel.y = -p.vel.y * 0.46;
        p.vel.x *= 0.76;
        p.vel.z *= 0.76;
        p.rotVel.multiplyScalar(0.75);

        if (Math.abs(p.vel.y) < 0.7 && Math.hypot(p.vel.x, p.vel.z) < 0.35) {
          p.vel.set(0, 0, 0);
          p.rotVel.set(0, 0, 0);
          p.resting = true;
        }
      }
    }

    // Smooth shrink-out over final 0.6s
    if (p.life < 0.6) {
      const s = Math.max(0.01, p.life / 0.6);
      p.mesh.scale.copy(p.baseScale).multiplyScalar(s);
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

  if (state.isPlaying) {
    camera.position.add(camShakeOffset);
    renderer.render(scene, camera);
    camera.position.sub(camShakeOffset);
  } else {
    renderer.render(scene, camera);
  }
}

animate();
