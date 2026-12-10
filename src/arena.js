import * as THREE from 'three';

export function buildArena(scene, crateTemplate) {
  const colliders = [];
  const arenaMeshes = [];

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.95);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
  dirLight.position.set(14, 28, 22);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 90;
  const d = 30;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  // Range Floor with Lane Markings
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle concrete grid
  ctx.strokeStyle = '#273549';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Distance bands (yellow dashed lines)
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.setLineDash([20, 16]);
  [200, 440, 680].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(984, y);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  const floorTex = new THREE.CanvasTexture(canvas);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 52),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -4);
  floor.receiveShadow = true;
  scene.add(floor);
  arenaMeshes.push(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
    metalness: 0.2,
  });
  const counterMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.4,
    metalness: 0.3,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.4,
    metalness: 0.7,
  });

  function addBox(w, h, d, x, y, z, mat = wallMat, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    arenaMeshes.push(mesh);
    if (solid) {
      colliders.push(new THREE.Box3().setFromObject(mesh));
    }
    return mesh;
  }

  // Perimeter Range Walls
  // Backstop wall (downrange)
  addBox(37, 8, 1.5, 0, 4, -29, wallMat);
  // Orange backstop stripe
  addBox(35, 0.35, 0.1, 0, 2.2, -28.2, accentMat, false);
  // Rear wall behind player
  addBox(37, 6, 1.5, 0, 3, 21, wallMat);
  // Left & right walls
  addBox(1.5, 7, 51, -18, 3.5, -4, wallMat);
  addBox(1.5, 7, 51, 18, 3.5, -4, wallMat);

  // Firing Line Counter (player shoots over this barrier)
  addBox(35, 1.05, 0.8, 0, 0.525, 10, counterMat, true);
  // Firing bay overhead canopy beam
  addBox(35, 0.6, 1.2, 0, 5.2, 10, accentMat, false);

  // Target Rails on the floor at 3 distances: z = 0, -10, -20
  const targetLanes = [
    { z: 0, minX: -12, maxX: 12 },
    { z: -10, minX: -13.5, maxX: 13.5 },
    { z: -20, minX: -14.5, maxX: 14.5 },
  ];

  for (const lane of targetLanes) {
    const railWidth = lane.maxX - lane.minX + 1.5;
    addBox(railWidth, 0.08, 0.35, 0, 0.04, lane.z, railMat, false);
  }

  // Decorative Blender Crates on the sides of the range
  const cratePositions = [
    { x: -15.5, z: 15 },
    { x: 15.5, z: 15 },
    { x: -15.5, z: 5 },
    { x: 15.5, z: 5 },
  ];

  for (const pos of cratePositions) {
    if (crateTemplate) {
      const clone = crateTemplate.clone();
      clone.position.set(pos.x, 0, pos.z);
      scene.add(clone);
      arenaMeshes.push(clone);
      colliders.push(new THREE.Box3().setFromObject(clone));
    } else {
      addBox(2.4, 2.0, 2.4, pos.x, 1.0, pos.z, counterMat, true);
    }
  }

  return {
    colliders,
    arenaMeshes,
    arenaHalf: 16.5,
    targetLanes,
  };
}
