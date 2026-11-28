import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';

// All edition scenery is generated here. No external art is required to load the world.
export function createAfterDark({ scene, renderer, camera, world, chase, state, input, showToast, ensureAudio, listener, rain, rainCount }) {
  const startedAt = performance.now();
  const mobile = matchMedia('(pointer: coarse)').matches;
  const settingKey = 'chase-after-dark-graphics';
  const gl = renderer.getContext();
  const gpuTimer = new URLSearchParams(location.search).has('gpu-timing') ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const pendingGpuQueries = [];
  const gpuSamples = [];
  const presets = {
    Low: { pixel: 0.6, bloom: false, shadows: false, rain: 0.4, detail: 0, distance: 110 },
    Medium: { pixel: 0.65, bloom: false, shadows: false, rain: 0.65, detail: 1, distance: 150 },
    High: { pixel: 0.85, bloom: true, shadows: false, rain: 1, detail: 2, distance: 190 },
    Ultra: { pixel: 1.0, bloom: true, shadows: true, rain: 1, detail: 3, distance: 220 }
  };
  let preset = presets[localStorage.getItem(settingKey)] ? localStorage.getItem(settingKey) : 'Low';
  let photoMode = false;
  let photoYaw = 0.4;
  let photoPitch = 0.25;
  let photoDistance = 11;
  let photoTargetHeight = 1.5;
  let adaptiveFactor = 1;
  let slowSamples = 0;
  let fastSamples = 0;
  let lastQualityResize = performance.now();
  let perfTime = 0;
  let perfFrames = 0;
  let fps = 0;
  let lastPerfSample = performance.now();
  let firstFrameMs = null;
  let carnivalRide = null;
  let introTime = 0;
  let introEndsAt = 0;
  const animated = [];
  const district = new THREE.Group();
  district.name = 'After Dark carnival district';
  scene.add(district);

  const mat = (color, roughness = 0.55, metalness = 0.05, emissive = 0x000000, intensity = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity });
  const neon = (color, intensity = 2) => mat(color, 0.24, 0.15, color, intensity);
  const darkSteel = mat(0x202332, 0.38, 0.68);
  const paintedSteel = mat(0x4b2d49, 0.42, 0.55);
  const wetRoad = mat(0x171c31, 0.17, 0.42);
  const concrete = mat(0x4a4757, 0.8, 0.02);
  const glass = mat(0x182b45, 0.13, 0.48, 0x172b55, 0.16);
  const warmWindow = neon(0xffb977, 0.65);
  const coolWindow = neon(0x63c8ff, 0.65);

  function box(parent, w, h, d, x, y, z, material, name = '') {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.name = name;
    mesh.castShadow = h > 0.5;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function disc(parent, radius, x, y, z, material, segments = 32) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, segments), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function tube(parent, points, radius, material) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, points.length * 6), radius, 6, false), material);
    parent.add(mesh);
    return mesh;
  }
  function sign(parent, label, width, color, x, y, z, rotation = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#090b1a'; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = color; ctx.lineWidth = 8; ctx.strokeRect(7, 7, 498, 114);
    ctx.fillStyle = color; ctx.font = 'bold 46px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 65, 470);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4),
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false }));
    mesh.position.set(x, y, z); mesh.rotation.y = rotation;
    parent.add(mesh);
    return mesh;
  }
  function point(parent, color, power, reach, x, y, z) {
    const light = new THREE.PointLight(color, power, reach, 2);
    light.position.set(x, y, z); parent.add(light); return light;
  }
  function collider(x, z, w, d) {
    world.solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  // Retain original roads and shops, but add an eastbound road and a walkable midway.
  box(district, 92, 0.08, 15, 44, 0.015, 20, wetRoad, 'Carnival access road');
  box(district, 42, 0.08, 9, 71, 0.017, 38, wetRoad, 'Carnival midway');
  box(district, 92, 0.22, 2.5, 44, 0.12, 10.8, concrete);
  box(district, 92, 0.22, 2.5, 44, 0.12, 29.2, concrete);
  for (let x = 12; x < 86; x += 7) box(district, 2.8, 0.015, 0.12, x, 0.09, 20, mat(0xb8a68e, 0.72));
  for (let x = 52; x < 89; x += 5) {
    box(district, 0.1, 0.015, 1.6, x, 0.09, 38, mat(0xb8a68e, 0.72));
  }

  // Reflective puddles show colored sky and nearby neon via a low roughness surface.
  const puddleMat = new THREE.MeshPhysicalMaterial({ color: 0x22375b, metalness: 0.72, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 29; i++) {
    const x = -39 + ((i * 37) % 122);
    const z = [0, 20, -14, 38][i % 4] + Math.sin(i * 7.1) * 2.6;
    const puddle = disc(district, 1, x, 0.085, z, puddleMat, 24);
    puddle.scale.set(0.9 + (i % 4) * 0.4, 0.35 + (i % 3) * 0.18, 1);
  }

  // Skyline blocks use instancing for hundreds of lit windows at low draw cost.
  const buildingBlocks = [
    [-43, -39, 12, 14, 22], [-19, -44, 9, 10, 19], [13, -44, 10, 10, 24], [41, -40, 12, 11, 18],
    [-44, 39, 9, 10, 17], [7, 43, 10, 9, 21], [40, 39, 10, 10, 23], [59, -28, 10, 10, 19],
    [79, -23, 11, 10, 24], [90, 8, 8, 11, 20], [91, 53, 9, 10, 16]
  ];
  const windowMatrices = [];
  const dummy = new THREE.Object3D();
  for (const [x, z, w, d, h] of buildingBlocks) {
    box(district, w, h, d, x, h / 2, z, mat(0x1a1d2c, 0.86, 0.14));
    box(district, w + 0.3, 0.4, d + 0.3, x, h, z, darkSteel);
    collider(x, z, w, d);
    for (let floor = 2; floor < h - 1; floor += 2.3) {
      for (let wx = -w / 2 + 1.2; wx < w / 2 - 0.3; wx += 1.6) {
        if ((Math.floor(wx * 7 + floor * 3 + x) & 3) === 0) continue;
        dummy.position.set(x + wx, floor, z + d / 2 + 0.012);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(0.72, 1.05, 1); dummy.updateMatrix();
        windowMatrices.push(dummy.matrix.clone());
      }
    }
  }
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), warmWindow, windowMatrices.length);
  windowMatrices.forEach((m, i) => windows.setMatrixAt(i, m));
  windows.instanceMatrix.needsUpdate = true; windows.frustumCulled = true;
  district.add(windows);
  for (const [x, z, label, color] of [[-43, -39, 'NIGHT MARKET', '#ff5ec5'], [13, -44, 'AFTER HOURS', '#63c8ff'], [59, -28, 'VOID ARCADE', '#ff6159']]) {
    sign(district, label, 6.5, color, x, 4.2, z + 5.8);
  }

  // The original cars remain driveable. Details are attached to their existing groups.
  const carDetails = [];
  for (const [i, car] of world.cars.entries()) {
    const group = car.group;
    const paint = group.children[0].material;
    paint.roughness = 0.16; paint.metalness = 0.82;
    box(group, 0.4, 0.15, 1.62, 1.39, 0.52, 0, darkSteel);
    box(group, 0.32, 0.15, 1.62, -1.39, 0.52, 0, darkSteel);
    box(group, 1.1, 0.05, 1.45, -1.23, 0.42, 0, paint);
    box(group, 1.3, 0.04, 1.48, 1.24, 0.38, 0, paint);
    const windshield = box(group, 0.7, 0.46, 1.29, 0.4, 1.15, 0, glass);
    windshield.rotation.z = -0.45;
    for (const side of [-1, 1]) {
      box(group, 0.42, 0.43, 0.34, -0.25, 1.02, side * 0.36, mat(0x171720, 0.8));
      box(group, 0.3, 0.45, 0.12, -0.52, 1.14, side * 0.36, mat(0x171720, 0.8));
    }
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 12), darkSteel);
    wheelRim.position.set(0.15, 1.18, -0.34); wheelRim.rotation.y = Math.PI / 2; group.add(wheelRim);
    const headlights = [], brakeLights = [];
    for (const side of [-1, 1]) {
      const head = box(group, 0.045, 0.21, 0.35, 1.43, 0.67, side * 0.53, neon(0xc9ecff, 1.3));
      const brake = box(group, 0.045, 0.18, 0.38, -1.43, 0.64, side * 0.52, neon(0xff213e, 0.45));
      headlights.push(head); brakeLights.push(brake);
      box(group, 0.04, 0.37, 0.38, 0.18, 1.13, side * 0.68, darkSteel);
    }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5),
      new THREE.MeshBasicMaterial({ color: [0xf92e91, 0x00caff, 0xa16cff, 0xff2955][i], transparent: true, opacity: 0.38, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; group.add(glow);
    const headBeam = point(group, 0xb9dfff, 0, 13, 1.6, 0.65, 0);
    carDetails.push({ car, headBeam, brakeLights, glow });
  }
  const smokeCount = 40;
  const smokePositions = new Float32Array(smokeCount * 3);
  const smokeLife = new Float32Array(smokeCount);
  for (let i = 0; i < smokeCount; i++) smokePositions[i * 3 + 1] = -100;
  const smokeGeometry = new THREE.BufferGeometry();
  smokeGeometry.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
  const tireSmoke = new THREE.Points(smokeGeometry,
    new THREE.PointsMaterial({ color: 0xb9a7c0, size: 0.32, transparent: true, opacity: 0.38, depthWrite: false }));
  tireSmoke.frustumCulled = false; scene.add(tireSmoke);
  let smokeCursor = 0, smokeCooldown = 0;

  // Carnival gate and ride structures occupy a new explorable district at x 55..90.
  for (const x of [52, 89]) box(district, 1.5, 8, 1.5, x, 4, 32, paintedSteel);
  box(district, 39, 1.2, 1.7, 70.5, 7.7, 32, darkSteel);
  sign(district, 'THE LAST MIDWAY', 22, '#ff5ec5', 70.5, 7.7, 32.9);
  for (let i = 0; i < 28; i++) {
    const x = 52 + i * 1.37;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), neon(i % 2 ? 0xff53b6 : 0x59d9ff, 1.7));
    bulb.position.set(x, 7.05, 33); district.add(bulb);
  }

  const wheelLOD = new THREE.LOD(); wheelLOD.position.set(75, 11.8, 55); district.add(wheelLOD);
  const wheel = new THREE.Group(); wheelLOD.addLevel(wheel, 0);
  const spokeMat = mat(0x698ca4, 0.36, 0.62);
  const rimMat = neon(0xff56bd, 1.6);
  for (const depth of [-0.7, 0.7]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.19, 8, 64), rimMat);
    rim.position.z = depth; wheel.add(rim);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      tube(wheel, [[0, 0, depth], [Math.sin(angle) * 9.5, Math.cos(angle) * 9.5, depth]], 0.065, spokeMat);
    }
  }
  const distantWheel = new THREE.Group();
  distantWheel.add(new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.22, 6, 32), rimMat));
  distantWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.18, 6, 12), spokeMat));
  wheelLOD.addLevel(distantWheel, 75);
  box(district, 0.5, 13, 0.5, 71.5, 6.5, 55, darkSteel).rotation.z = -0.28;
  box(district, 0.5, 13, 0.5, 78.5, 6.5, 55, darkSteel).rotation.z = 0.28;
  const gondolas = [];
  for (let i = 0; i < 12; i++) {
    const gondola = new THREE.Group(); wheel.add(gondola); gondolas.push(gondola);
    box(gondola, 1.5, 0.7, 1.2, 0, -0.35, 0, i % 2 ? paintedSteel : darkSteel);
    box(gondola, 1.4, 0.08, 1.15, 0, 0.4, 0, neon(i % 2 ? 0xff5bb4 : 0x57caff, 1.2));
  }
  function animateWheel(dt) {
    wheel.rotation.z += dt * (carnivalRide === 'wheel' ? 0.25 : 0.075);
    distantWheel.rotation.z = wheel.rotation.z;
    wheelLOD.update(camera);
    gondolas.forEach((g, i) => {
      const a = i * Math.PI / 6;
      g.position.set(Math.sin(a) * 9.5, Math.cos(a) * 9.5, 0);
      g.rotation.z = -wheel.rotation.z;
    });
  }

  const carouselLOD = new THREE.LOD(); carouselLOD.position.set(60, 0, 57); district.add(carouselLOD);
  const carousel = new THREE.Group(); carouselLOD.addLevel(carousel, 0);
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 0.55, 32), paintedSteel);
  platform.position.y = 0.38; carousel.add(platform);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(6.6, 3.2, 12), mat(0x62204e, 0.55, 0.08));
  canopy.position.y = 5.6; carousel.add(canopy);
  const distantCarousel = new THREE.Group();
  const distantCanopy = canopy.clone(); distantCarousel.add(distantCanopy);
  const distantPlatform = platform.clone(); distantCarousel.add(distantPlatform);
  carouselLOD.addLevel(distantCarousel, 70);
  box(carousel, 0.3, 4, 0.3, 0, 2.8, 0, neon(0xffc36d, 0.8));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const x = Math.sin(a) * 4.2, z = Math.cos(a) * 4.2;
    const horse = new THREE.Group(); horse.position.set(x, 0, z); carousel.add(horse);
    box(horse, 0.12, 3.6, 0.12, 0, 2.5, 0, neon(0xffd080, 0.7));
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1, 4, 8), mat(i % 2 ? 0xbfc4d1 : 0x8e263d));
    body.rotation.z = Math.PI / 2; body.position.y = 1.7; horse.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), mat(0xd9dbe3));
    head.position.set(0.65, 2.03, 0); horse.add(head);
    animated.push(t => { horse.position.y = Math.sin(t * 2 + i) * 0.25; });
  }

  function booth(x, z, color, title) {
    const g = new THREE.Group(); g.position.set(x, 0, z); district.add(g);
    box(g, 4.8, 2.8, 3, 0, 1.45, 0, mat(0x2a202e, 0.84));
    box(g, 5.2, 0.3, 3.4, 0, 3, 0, neon(color, 0.7));
    box(g, 5, 0.12, 0.6, 0, 1.1, 1.54, darkSteel);
    sign(g, title, 4.1, '#ffc1e1', 0, 2.35, 1.59);
    collider(x, z, 4.8, 3);
  }
  booth(54, 42, 0xff3d80, 'LAST CHANCE');
  booth(86, 43, 0x37bfff, 'LOST PRIZES');
  booth(86, 62, 0xffb448, 'TICKETS');
  const funhouse = new THREE.Group(); funhouse.position.set(57, 0, 76); district.add(funhouse);
  box(funhouse, 12, 7, 10, 0, 3.5, 0, mat(0x222037, 0.85));
  box(funhouse, 4, 4.2, 0.12, 0, 2.1, 5.1, mat(0x090815));
  sign(funhouse, 'FUNHOUSE', 9, '#ff4d71', 0, 6.7, 5.15);
  for (const side of [-1, 1]) {
    box(funhouse, 0.2, 6, 0.2, side * 5.4, 3.2, 5.1, neon(0xff4d71, 1.6));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), neon(0xff334d, 0.9));
    eye.position.set(side * 2.2, 4.3, 5.2); funhouse.add(eye);
  }
  collider(57, 76, 12, 10);

  // Repeated props give the midway scale without imported textures or large draw lists.
  const lampGlow = neon(0xffd3a0, 1.2);
  for (const [x, z] of [[48, 29], [54, 35], [64, 35], [76, 35], [86, 35], [50, 55], [84, 56], [70, 72]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 8), darkSteel);
    pole.position.set(x, 2.6, z); district.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 8), lampGlow);
    bulb.position.set(x, 5.3, z); district.add(bulb);
    if ((x + z) % 2 === 0) point(district, 0xffacd5, 0.9, 9, x, 5.1, z);
  }
  for (const [x, z] of [[51, 49], [81, 39], [84, 72]]) {
    box(district, 2.4, 0.14, 0.6, x, 0.8, z, paintedSteel);
    for (const side of [-1, 1]) box(district, 0.14, 0.75, 0.55, x + side * 1, 0.42, z, darkSteel);
    box(district, 2.4, 0.65, 0.14, x, 1.1, z - 0.24, paintedSteel);
  }
  for (let i = 0; i < 19; i++) {
    const x = 47 + i * 2.3;
    if (x > 51 && x < 90) {
      box(district, 0.12, 1.05, 0.12, x, 0.55, 80, darkSteel);
      if (i < 18) box(district, 2.3, 0.08, 0.08, x + 1.15, 0.85, 80, paintedSteel);
    }
  }

  // Light pools and drifting smoke create depth without per-pixel volumetrics.
  const lights = [
    [0, 0, 0xff4cb0], [26, 0, 0x55cbff], [70, 31, 0xff4cb0],
    [60, 56, 0x8d5bff], [75, 55, 0x59d4ff], [57, 72, 0xff344a]
  ];
  lights.forEach(([x, z, color]) => point(district, color, 3.5, 22, x, 4.7, z));
  const flickerLights = [];
  const districtLights = [];
  district.traverse(object => {
    if (object.isPointLight) districtLights.push(object);
    if (object.isPointLight && object.color.r > 0.5 && object.color.b > 0.4) flickerLights.push({ object, base: object.intensity, phase: Math.random() * 6 });
  });
  animated.push(t => flickerLights.forEach(({ object, base, phase }) => {
    object.intensity = base * (0.88 + Math.sin(t * 13 + phase) * 0.07 + Math.sin(t * 3 + phase) * 0.05);
  }));
  const smoke = [];
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x7b73a0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 22; i++) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), smokeMat);
    mesh.position.set(48 + (i * 17 % 42), 0.4 + (i % 3) * 0.3, 26 + (i * 23 % 50));
    mesh.rotation.x = -Math.PI / 2; mesh.scale.setScalar(1 + i % 4);
    district.add(mesh); smoke.push(mesh);
  }
  animated.push(t => smoke.forEach((m, i) => { m.position.x += Math.sin(t + i) * 0.002; m.position.y = 0.4 + Math.sin(t * 0.6 + i) * 0.18; }));

  // Contact shadows are bounded to the main play area; the distant skyline uses no shadow casting lights.
  const moon = scene.children.find(o => o.isDirectionalLight);
  if (moon) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.left = -58; moon.shadow.camera.right = 58;
    moon.shadow.camera.top = 58; moon.shadow.camera.bottom = -58;
    moon.shadow.camera.near = 0.5; moon.shadow.camera.far = 100;
    moon.shadow.bias = -0.0002;
  }
  scene.background = new THREE.Color(0x090719);
  scene.fog = new THREE.FogExp2(0x161026, 0.0055);
  const envWidth = 128, envHeight = 64;
  const envPixels = new Float32Array(envWidth * envHeight * 4);
  for (let y = 0; y < envHeight; y++) {
    for (let x = 0; x < envWidth; x++) {
      const k = (y * envWidth + x) * 4;
      const horizon = Math.exp(-Math.pow((y / envHeight - 0.53) * 5, 2));
      const moon = Math.exp(-Math.pow((x - 26) / 7, 2) - Math.pow((y - 23) / 5, 2)) * 4;
      const neonBand = Math.exp(-Math.pow((x - 93) / 14, 2) - Math.pow((y - 37) / 8, 2)) * 2;
      envPixels[k] = 0.07 + horizon * 0.17 + moon * 0.8 + neonBand * 0.9;
      envPixels[k + 1] = 0.06 + horizon * 0.09 + moon * 0.93 + neonBand * 0.23;
      envPixels[k + 2] = 0.16 + horizon * 0.26 + moon * 1.3 + neonBand * 0.7;
      envPixels[k + 3] = 1;
    }
  }
  const environment = new THREE.DataTexture(envPixels, envWidth, envHeight, THREE.RGBAFormat, THREE.FloatType);
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.needsUpdate = true;
  scene.environment = environment;
  renderer.toneMappingExposure = 1.75;
  const ambient = scene.children.find(o => o.isAmbientLight);
  if (ambient) ambient.intensity = 2.1;
  const hemi = scene.children.find(o => o.isHemisphereLight);
  if (hemi) hemi.intensity = 1.45;

  let composer = null;
  let occlusion = null;
  function ensurePostprocessing() {
    if (composer) return;
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    occlusion = new SSAOPass(scene, camera, innerWidth, innerHeight);
    occlusion.kernelRadius = 4;
    occlusion.minDistance = 0.005;
    occlusion.maxDistance = 0.12;
    composer.addPass(occlusion);
    const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.3, 0.83);
    composer.addPass(bloom);
  }
  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, presets[preset].pixel) * adaptiveFactor;
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight);
    if (composer) {
      composer.setPixelRatio(ratio);
      composer.setSize(innerWidth, innerHeight);
    }
    camera.far = presets[preset].distance;
    camera.updateProjectionMatrix();
  }
  function applyPreset(next) {
    if (!presets[next]) return;
    preset = next; localStorage.setItem(settingKey, next);
    if (presets[next].bloom) ensurePostprocessing();
    renderer.shadowMap.enabled = presets[next].shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.environment = presets[next].detail >= 2 ? environment : null;
    districtLights.forEach((light, i) => { light.visible = next === 'Ultra' || (next === 'High' && i < 8); });
    district.traverse(o => { if (o.isMesh) o.castShadow = presets[next].shadows && o.position.y < 12; });
    smoke.forEach(m => m.visible = presets[next].detail >= 2);
    if (occlusion) occlusion.enabled = next === 'Ultra';
    tireSmoke.visible = presets[next].detail > 0;
    rain.geometry.setDrawRange(0, Math.floor(rainCount * presets[next].rain));
    rain.userData.activeCount = Math.floor(rainCount * presets[next].rain);
    resize();
    document.getElementById('graphicsPreset').value = next;
  }

  const controls = document.createElement('section');
  controls.id = 'afterDarkControls';
  controls.innerHTML = `<div class="ad-title">AFTER DARK <small>EDITION</small></div>
    <label>Graphics <select id="graphicsPreset" aria-label="Graphics preset"><option>Low</option><option>Medium</option><option>High</option><option>Ultra</option></select></label>
    <button id="photoModeButton" type="button">Photo mode <kbd>P</kbd></button>
    <button id="captureButton" type="button">Capture <kbd>C</kbd></button>
    <label>Music <input id="musicVolume" type="range" min="0" max="100" aria-label="Music volume"></label>
    <label>Effects <input id="effectsVolume" type="range" min="0" max="100" aria-label="Effects volume"></label>
    <small id="afterDarkPerf">Measuring…</small>`;
  document.body.appendChild(controls);
  const minimap = document.createElement('canvas');
  minimap.id = 'afterDarkMap';
  minimap.width = 190; minimap.height = 190;
  minimap.setAttribute('aria-label', 'Map of the city and carnival district');
  document.body.appendChild(minimap);
  const intro = document.createElement('div');
  intro.id = 'afterDarkIntro';
  intro.innerHTML = '<span>LOS PUMPKINTOS · 02:13 AM</span><strong>AFTER DARK</strong><small>THE MIDWAY IS OPEN</small>';
  document.body.appendChild(intro);
  const mapCtx = minimap.getContext('2d');
  function drawMap() {
    const c = mapCtx;
    c.clearRect(0, 0, 190, 190);
    c.fillStyle = 'rgba(8, 9, 25, .88)'; c.fillRect(0, 0, 190, 190);
    const mx = x => 12 + (x + 50) * 1.24;
    const mz = z => 176 - (z + 50) * 1.24;
    c.strokeStyle = '#58708d'; c.lineWidth = 8;
    for (const [x1, z1, x2, z2] of [[-45, 0, 45, 0], [0, -45, 0, 45], [0, 20, 89, 20], [52, 38, 89, 38]]) {
      c.beginPath(); c.moveTo(mx(x1), mz(z1)); c.lineTo(mx(x2), mz(z2)); c.stroke();
    }
    c.fillStyle = '#ff5bb5'; c.fillRect(mx(50), mz(84), 53, 55);
    for (const [x, z] of [[-18, 33], [-33, -17], [33, -18], [-2, -34]]) {
      c.fillStyle = '#8bdfff'; c.fillRect(mx(x) - 2, mz(z) - 2, 4, 4);
    }
    c.fillStyle = '#fff2f9'; c.beginPath(); c.arc(mx(chase.position.x), mz(chase.position.z), 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ff7cc5'; c.strokeRect(1, 1, 188, 188);
    c.fillStyle = '#ffe4f5'; c.font = 'bold 10px monospace'; c.fillText('LOS PUMPKINTOS', 8, 15);
    c.fillStyle = '#ffafd6'; c.fillText('MIDWAY', 120, 110);
  }
  document.getElementById('graphicsPreset').addEventListener('change', e => applyPreset(e.target.value));
  document.getElementById('photoModeButton').addEventListener('click', togglePhoto);
  document.getElementById('captureButton').addEventListener('click', capture);
  for (const [id, field, key, gainName, base] of [
    ['musicVolume', 'musicLevel', 'chase-music-volume', 'musicGain', 0.35],
    ['effectsVolume', 'effectsLevel', 'chase-effects-volume', 'gain', 0.38]
  ]) {
    const slider = document.getElementById(id);
    slider.value = Math.round(listener[field] * 100);
    slider.addEventListener('input', () => {
      listener[field] = Number(slider.value) / 100;
      localStorage.setItem(key, slider.value);
      if (listener.ctx && listener[gainName]) listener[gainName].gain.setTargetAtTime(base * listener[field], listener.ctx.currentTime, 0.03);
    });
  }
  window.addEventListener('resize', resize);
  applyPreset(preset);

  function togglePhoto() {
    photoMode = !photoMode;
    if (photoMode) photoYaw = input.yaw;
    controls.classList.toggle('photo-active', photoMode);
    document.body.classList.toggle('photo-mode', photoMode);
    document.getElementById('photoModeButton').firstChild.textContent = photoMode ? 'Exit photo ' : 'Photo mode ';
    showToast(photoMode ? 'Photo mode: drag to orbit, scroll to zoom, C to capture.' : 'Photo mode closed.');
  }
  function setPhotoCamera(yaw, pitch, distance, targetHeight = 1.5) {
    photoYaw = yaw;
    photoPitch = pitch;
    photoDistance = distance;
    photoTargetHeight = targetHeight;
  }
  function beginIntro() {
    if (new URLSearchParams(location.search).has('qa') && !new URLSearchParams(location.search).has('intro')) return;
    introTime = 4.2;
    introEndsAt = performance.now() + 4200;
    intro.classList.add('active');
  }
  function capture() {
    render();
    const link = document.createElement('a');
    link.download = `chase-after-dark-${Date.now()}.png`;
    link.href = renderer.domElement.toDataURL('image/png');
    link.click();
    showToast('Screenshot saved.');
  }
  window.addEventListener('keydown', e => {
    if (introTime > 0 && e.code === 'Escape') { introTime = 0; intro.classList.remove('active'); }
    if (e.code === 'KeyP' && !e.repeat) { e.preventDefault(); togglePhoto(); }
    if (e.code === 'KeyC' && !e.repeat) { e.preventDefault(); capture(); }
    if (e.code === 'KeyU' && state.driving && !e.repeat) {
      const item = carDetails.find(entry => entry.car.group.position.distanceTo(chase.position) < 2);
      if (item) {
        const colors = [0xff2a94, 0x27d8ff, 0xa65bff, 0xff3e43, 0x42ffb8];
        item.colorIndex = ((item.colorIndex || 0) + 1) % colors.length;
        item.glow.material.color.setHex(colors[item.colorIndex]);
        showToast('Underglow color changed.');
      }
    }
  });
  renderer.domElement.addEventListener('wheel', e => {
    if (!photoMode) return;
    e.preventDefault(); photoDistance = THREE.MathUtils.clamp(photoDistance + e.deltaY * 0.015, 3, 30);
  }, { passive: false });
  renderer.domElement.addEventListener('pointermove', e => {
    if (!photoMode || !(e.buttons & 2)) return;
    photoYaw -= e.movementX * 0.006;
    photoPitch = THREE.MathUtils.clamp(photoPitch + e.movementY * 0.005, -0.15, 1.25);
  });

  const attractions = [
    { x: 60, z: 48, radius: 3.6, label: 'Carousel', action: () => { carnivalRide = carnivalRide === 'carousel' ? null : 'carousel'; showToast(carnivalRide ? 'The carousel lurches to life.' : 'Carousel stopped.'); } },
    { x: 75, z: 44, radius: 3.6, label: 'Ferris wheel', action: () => { carnivalRide = carnivalRide === 'wheel' ? null : 'wheel'; showToast(carnivalRide ? 'The Ferris wheel starts turning.' : 'Ferris wheel stopped.'); } },
    { x: 57, z: 67, radius: 3.4, label: 'Funhouse', action: () => { state.fear = Math.min(100, state.fear + 12); showToast('A laugh echoes from the funhouse.'); } }
  ];
  function nearestAttraction() {
    let nearest = null, distance = Infinity;
    for (const a of attractions) {
      const d = Math.hypot(chase.position.x - a.x, chase.position.z - a.z);
      if (d < distance) { nearest = a; distance = d; }
    }
    return distance < nearest.radius ? nearest : null;
  }

  let lastAudioTime = 0;
  function carnivalSound() {
    if (!listener.ctx || listener.ctx.state !== 'running') return;
    if (performance.now() - lastAudioTime < 6500) return;
    lastAudioTime = performance.now();
    const ctx = listener.ctx;
    const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(392, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(184, ctx.currentTime + 0.7);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.018, ctx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
    oscillator.connect(gain); gain.connect(listener.gain);
    oscillator.start(); oscillator.stop(ctx.currentTime + 1.12);
  }

  function update(dt, elapsed) {
    if (firstFrameMs === null) firstFrameMs = Math.round(performance.now() - startedAt);
    animateWheel(dt);
    carousel.rotation.y += dt * (carnivalRide === 'carousel' ? 0.8 : 0.23);
    distantCarousel.rotation.y = carousel.rotation.y;
    carouselLOD.update(camera);
    animated.forEach(fn => fn(elapsed));
    for (const item of carDetails) {
      const active = state.driving && item.car.group.position.distanceTo(chase.position) < 2;
      item.headBeam.intensity = active ? 1.6 : 0.28;
      item.brakeLights.forEach(light => light.material.emissiveIntensity = active && input.forward < 0 ? 2.5 : 0.5);
    }
    smokeCooldown -= dt;
    const movingCar = carDetails.find(entry => state.driving && entry.car.group.position.distanceTo(chase.position) < 2);
    if (movingCar && Math.abs(movingCar.car.speed) > 2 && smokeCooldown <= 0 && presets[preset].detail > 0) {
      const g = movingCar.car.group;
      const back = new THREE.Vector3(-1.35, 0.3, Math.random() > 0.5 ? -0.6 : 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y);
      const i = smokeCursor++ % smokeCount;
      smokePositions[i * 3] = g.position.x + back.x;
      smokePositions[i * 3 + 1] = back.y;
      smokePositions[i * 3 + 2] = g.position.z + back.z;
      smokeLife[i] = 1.2;
      smokeCooldown = 0.08;
    }
    for (let i = 0; i < smokeCount; i++) {
      if (smokeLife[i] <= 0) continue;
      smokeLife[i] -= dt;
      smokePositions[i * 3 + 1] += dt * 0.5;
      if (smokeLife[i] <= 0) smokePositions[i * 3 + 1] = -100;
    }
    smokeGeometry.attributes.position.needsUpdate = true;
    if (chase.position.x > 49 && chase.position.z > 31) carnivalSound();
    if (introTime > 0) {
      introTime = Math.max(0, (introEndsAt - performance.now()) / 1000);
      const phase = 1 - introTime / 4.2;
      const target = chase.position;
      const eased = phase * phase * (3 - 2 * phase);
      const gameplayX = target.x + Math.sin(input.yaw) * 7.4;
      const gameplayZ = target.z + Math.cos(input.yaw) * 7.4;
      camera.position.set(
        THREE.MathUtils.lerp(target.x + 18, gameplayX, eased),
        THREE.MathUtils.lerp(12.5, target.y + 4.4, eased),
        THREE.MathUtils.lerp(target.z + 15, gameplayZ, eased)
      );
      camera.lookAt(THREE.MathUtils.lerp(target.x + 4, target.x, eased), target.y + 1.7, target.z);
      if (introTime === 0) intro.classList.remove('active');
    }
    if (perfFrames % 8 === 0) drawMap();
    if (photoMode) {
      const target = state.driving ? world.cars.find(c => c.group.position.distanceTo(chase.position) < 2)?.group.position || chase.position : chase.position;
      camera.position.set(target.x + Math.sin(photoYaw) * Math.cos(photoPitch) * photoDistance,
        target.y + photoTargetHeight + Math.sin(photoPitch) * photoDistance, target.z + Math.cos(photoYaw) * Math.cos(photoPitch) * photoDistance);
      camera.lookAt(target.x, target.y + photoTargetHeight, target.z);
    }
    perfTime = (performance.now() - lastPerfSample) / 1000; perfFrames++;
    if (perfTime >= 2) {
      fps = Math.round(perfFrames / perfTime);
      lastPerfSample = performance.now(); perfFrames = 0;
      const heap = performance.memory ? `${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB JS` : 'memory unavailable';
      document.getElementById('afterDarkPerf').textContent = `${fps} fps · ${heap} · ${firstFrameMs}ms first frame`;
      slowSamples = fps < 28 ? slowSamples + 1 : 0;
      fastSamples = fps > 58 ? fastSamples + 1 : 0;
      const now = performance.now();
      if (now - lastQualityResize > 8000 && slowSamples >= 3 && adaptiveFactor > 0.85) {
        adaptiveFactor = Math.max(0.85, adaptiveFactor - 0.05);
        lastQualityResize = now; slowSamples = 0; resize();
      } else if (now - lastQualityResize > 8000 && fastSamples >= 4 && adaptiveFactor < 1) {
        adaptiveFactor = Math.min(1, adaptiveFactor + 0.05);
        lastQualityResize = now; fastSamples = 0; resize();
      }
    }
  }
  function render() {
    let query = null;
    if (gpuTimer && pendingGpuQueries.length < 8) {
      query = gl.createQuery();
      gl.beginQuery(gpuTimer.TIME_ELAPSED_EXT, query);
    }
    if (presets[preset].bloom && composer) composer.render(); else renderer.render(scene, camera);
    if (query) {
      gl.endQuery(gpuTimer.TIME_ELAPSED_EXT);
      pendingGpuQueries.push({ query, t: performance.now() });
    }
    while (pendingGpuQueries.length && gl.getQueryParameter(pendingGpuQueries[0].query, gl.QUERY_RESULT_AVAILABLE)) {
      const item = pendingGpuQueries.shift();
      if (!gl.getParameter(gpuTimer.GPU_DISJOINT_EXT)) {
        gpuSamples.push({ t: item.t, ms: gl.getQueryParameter(item.query, gl.QUERY_RESULT) / 1e6 });
        if (gpuSamples.length > 3600) gpuSamples.shift();
      }
      gl.deleteQuery(item.query);
    }
  }
  // Most of the added city and midway never move. Keep their world matrices
  // cached while leaving the rides and smoke free to animate normally.
  district.updateMatrixWorld(true);
  const movingRoots = new Set([wheelLOD, carouselLOD, ...smoke]);
  district.traverse(object => {
    for (let ancestor = object; ancestor && ancestor !== district; ancestor = ancestor.parent) {
      if (movingRoots.has(ancestor)) return;
    }
    object.matrixAutoUpdate = false;
    object.matrixWorldAutoUpdate = false;
  });
  return { update, render, gpuTiming: () => ({ supported: !!gpuTimer, samples: gpuSamples.slice() }), nearestAttraction, togglePhoto, setPhotoCamera, capture, beginIntro, get introActive() { return introTime > 0; }, get photoMode() { return photoMode; }, get preset() { return preset; } };
}
