import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

async function tryLoadGLB(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return null;
    const gltf = await loader.loadAsync(url);
    gltf.scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        const name = (child.name || '').toLowerCase();
        if (name.includes('head') || name.includes('visor')) {
          child.userData.hitbox = 'head';
        }
      }
    });
    return gltf.scene;
  } catch {
    return null;
  }
}

export async function loadGameAssets() {
  const [rifle, sniper, enemy, crate] = await Promise.all([
    tryLoadGLB('./models/rifle.glb'),
    tryLoadGLB('./models/sniper.glb'),
    tryLoadGLB('./models/enemy.glb'),
    tryLoadGLB('./models/crate.glb'),
  ]);

  // Replace chunky reticle cube with a crisp 1.5mm Red Dot sight reticle
  if (rifle) {
    const oldReticle = rifle.getObjectByName('Reticle');
    if (oldReticle) {
      oldReticle.visible = false;
    }
    const redDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0016, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xff1e1e })
    );
    redDot.position.set(0, 0.108, -0.04);
    rifle.add(redDot);
  }

  return { rifle, sniper, enemy, crate };
}

export function createFallbackRifle() {
  const group = new THREE.Group();

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.7,
    roughness: 0.35,
  });
  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.6,
    roughness: 0.4,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.8,
  });

  // Receiver
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.48), darkMetal);
  body.position.set(0, 0, -0.05);
  group.add(body);

  // Barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 12), gunMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.42);
  group.add(barrel);

  // Handguard
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, 0.24), gunMetal);
  guard.position.set(0, 0.005, -0.34);
  group.add(guard);

  // Magazine
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.09), darkMetal);
  mag.position.set(0, -0.12, -0.1);
  mag.rotation.x = 0.18;
  group.add(mag);

  // Optic rail + holo sight
  const sightFrame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.09), darkMetal);
  sightFrame.position.set(0, 0.08, -0.04);
  group.add(sightFrame);

  const sightGlow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.02), accent);
  sightGlow.position.set(0, 0.08, -0.04);
  group.add(sightGlow);

  return group;
}

export function createFallbackEnemy() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.5,
    roughness: 0.45,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    metalness: 0.3,
    roughness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.2,
  });

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.26), bodyMat);
  leftLeg.position.set(-0.18, 0.425, 0);
  leftLeg.castShadow = true;
  leftLeg.userData.hitbox = 'body';
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.26), bodyMat);
  rightLeg.position.set(0.18, 0.425, 0);
  rightLeg.castShadow = true;
  rightLeg.userData.hitbox = 'body';
  root.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.38), armorMat);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;
  torso.userData.hitbox = 'body';
  root.add(torso);

  // Arms
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.22), bodyMat);
  leftArm.position.set(-0.46, 1.22, 0.06);
  leftArm.castShadow = true;
  leftArm.userData.hitbox = 'body';
  root.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.22), bodyMat);
  rightArm.position.set(0.46, 1.22, 0.06);
  rightArm.castShadow = true;
  rightArm.userData.hitbox = 'body';
  root.add(rightArm);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), bodyMat);
  head.position.set(0, 1.88, 0);
  head.castShadow = true;
  head.userData.hitbox = 'head';
  root.add(head);

  // Glowing Visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.06), visorMat);
  visor.position.set(0, 1.9, 0.2);
  visor.userData.hitbox = 'head';
  root.add(visor);

  return root;
}
