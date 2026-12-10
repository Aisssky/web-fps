import * as THREE from 'three';

function setupLights(mapGroup) {
  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.65);
  mapGroup.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
  dirLight.position.set(14, 26, 18);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 90;
  const d = 30;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  mapGroup.add(dirLight);

  return { hemiLight, dirLight };
}

export function buildArena(scene, crateTemplate, mapId = 'range') {
  const mapGroup = new THREE.Group();
  scene.add(mapGroup);
  const lights = setupLights(mapGroup);

  const colliders = [];
  const arenaMeshes = [];
  const ramps = [];
  const ladders = [];

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75, metalness: 0.2 });
  const platMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.3 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.35 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.7 });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x3b4a62, roughness: 0.7, metalness: 0.2 });
  const ladderMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
    metalness: 0.6,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
  });

  function addBox(w, h, d, x, y, z, mat = wallMat, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);
    arenaMeshes.push(mesh);
    if (solid) colliders.push(new THREE.Box3().setFromObject(mesh));
    return mesh;
  }

  // ===== MAP 1: SHOOTING RANGE (DEFAULT) =====
  if (mapId === 'range') {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = '#273549';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.setLineDash([20, 16]);
    [200, 440, 680].forEach((y) => {
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(984, y); ctx.stroke();
    });
    ctx.setLineDash([]);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 52),
      new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(canvas), roughness: 0.85, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -4);
    floor.receiveShadow = true;
    mapGroup.add(floor);
    arenaMeshes.push(floor);

    addBox(37, 8, 1.5, 0, 4, -29, wallMat);
    addBox(35, 0.35, 0.1, 0, 2.2, -28.2, accentMat, false);
    addBox(37, 6, 1.5, 0, 3, 21, wallMat);
    addBox(1.5, 7, 51, -18, 3.5, -4, wallMat);
    addBox(1.5, 7, 51, 18, 3.5, -4, wallMat);

    // Firing line counter + canopy
    addBox(35, 1.05, 0.8, 0, 0.525, 10, platMat, true);
    addBox(35, 0.6, 1.2, 0, 5.2, 10, accentMat, false);

    const targetLanes = [
      { z: 0, y: 0, minX: -12, maxX: 12 },
      { z: -10, y: 0, minX: -13.5, maxX: 13.5 },
      { z: -20, y: 0, minX: -14.5, maxX: 14.5 },
    ];
    for (const lane of targetLanes) {
      addBox(lane.maxX - lane.minX + 1.5, 0.08, 0.35, 0, 0.04, lane.z, railMat, false);
    }

    const cratePositions = [
      { x: -15.5, z: 15 }, { x: 15.5, z: 15 },
      { x: -15.5, z: 5 }, { x: 15.5, z: 5 },
    ];
    for (const pos of cratePositions) {
      if (crateTemplate) {
        const clone = crateTemplate.clone();
        clone.position.set(pos.x, 0, pos.z);
        mapGroup.add(clone);
        arenaMeshes.push(clone);
        colliders.push(new THREE.Box3().setFromObject(clone));
      } else {
        addBox(2.4, 2.0, 2.4, pos.x, 1.0, pos.z, platMat, true);
      }
    }

    return {
      mapGroup,
      lights,
      colliders,
      arenaMeshes,
      ramps,
      ladders,
      arenaHalf: 16.5,
      targetLanes,
      spawnPos: new THREE.Vector3(0, 1.7, 15),
    };
  }

  // ===== MAP 2: 20x20 TACTICAL VERTICAL ARENA =====
  const SIZE = 20;
  const HALF = SIZE / 2;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 512, 512);
  ctx.strokeStyle = '#273549';
  ctx.lineWidth = 2;
  for (let i = 64; i < 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  const floorTex = new THREE.CanvasTexture(canvas);
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(5, 5);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE, SIZE),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  mapGroup.add(floor);
  arenaMeshes.push(floor);

  function addRampZ(xMin, xMax, zStart, zEnd, yStart, yEnd) {
    const width = xMax - xMin;
    const length = Math.abs(zEnd - zStart);
    const height = Math.abs(yEnd - yStart);
    const slopeLen = Math.hypot(length, height);
    const angle = Math.atan2(height, length);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.25, slopeLen), rampMat);
    mesh.position.set((xMin + xMax) / 2, (yStart + yEnd) / 2 - 0.12, (zStart + zEnd) / 2);
    mesh.rotation.x = zEnd < zStart ? angle : -angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);
    arenaMeshes.push(mesh);
    ramps.push({ xMin, xMax, zStart, zEnd, yStart, yEnd });
  }

  // Perimeter Walls
  addBox(SIZE + 0.8, 5.5, 0.8, 0, 2.75, -HALF, wallMat);
  addBox(SIZE + 0.8, 5.5, 0.8, 0, 2.75, HALF, wallMat);
  addBox(0.8, 5.5, SIZE, -HALF, 2.75, 0, wallMat);
  addBox(0.8, 5.5, SIZE, HALF, 2.75, 0, wallMat);

  // Platforms
  addBox(12, 2.4, 4.0, 0, 1.2, -7.6, platMat);
  addBox(3.4, 1.0, 0.35, -3.8, 2.9, -5.75, accentMat);
  addBox(3.4, 1.0, 0.35, 3.8, 2.9, -5.75, accentMat);

  addBox(4.0, 1.6, 6.0, 7.6, 0.8, 0.5, platMat);
  addBox(0.35, 1.0, 2.4, 5.75, 2.1, 0.5, accentMat);

  addBox(3.4, 1.1, 3.5, -7.9, 0.55, 5.25, platMat);

  // Ramps
  addRampZ(-9.5, -6.0, 0.4, -5.6, 0, 2.4);
  addRampZ(5.6, 9.5, 7.5, 3.5, 0, 1.6);

  // Ladder
  addBox(0.1, 2.5, 0.1, -0.45, 1.25, -5.5, ladderMat, false);
  addBox(0.1, 2.5, 0.1, 0.45, 1.25, -5.5, ladderMat, false);
  for (let y = 0.3; y <= 2.3; y += 0.35) {
    addBox(0.9, 0.07, 0.08, 0, y, -5.5, ladderMat, false);
  }
  ladders.push({ xMin: -0.75, xMax: 0.75, zMin: -5.9, zMax: -4.8, yMin: 0, yMax: 2.55 });

  // Cover
  addBox(3.6, 1.6, 0.8, -1.8, 0.8, 0.8, coverMat);
  addBox(0.8, 1.6, 3.0, -3.2, 0.8, -0.3, coverMat);
  addBox(1.8, 2.4, 1.8, 2.0, 1.2, -1.5, accentMat);

  for (const pos of [{ x: 2.2, z: 5.5, s: 0.55 }, { x: -3.2, z: 6.2, s: 0.55 }]) {
    if (crateTemplate) {
      const clone = crateTemplate.clone();
      clone.scale.setScalar(pos.s);
      clone.position.set(pos.x, 0, pos.z);
      mapGroup.add(clone);
      arenaMeshes.push(clone);
      colliders.push(new THREE.Box3().setFromObject(clone));
    } else {
      addBox(1.4, 1.1, 1.4, pos.x, 0.55, pos.z, coverMat);
    }
  }

  return {
    mapGroup,
    lights,
    colliders,
    arenaMeshes,
    ramps,
    ladders,
    arenaHalf: HALF - 0.9,
    targetLanes: [
      { z: -7.6, y: 2.4, minX: -5.0, maxX: 5.0 },
      { z: 0.5, y: 1.6, minX: 6.3, maxX: 8.8 },
      { z: -3.4, y: 0, minX: -4.8, maxX: 4.5 },
      { z: 3.2, y: 0, minX: -4.8, maxX: 4.5 },
    ],
    spawnPos: new THREE.Vector3(0, 1.7, 7.8),
  };
}
