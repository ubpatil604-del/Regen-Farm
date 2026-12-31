import { useEffect, useRef } from 'react';
import * as THREE from 'three';

function createSoilTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a3525';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = Math.random() * 2.2;
    const shade = Math.random() > 0.5 ? '#5c4330' : '#3a281b';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 12);
  return tex;
}

function createFieldTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#567b42';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? '#668c4f' : '#466936';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

function buildRealisticAgriDrone() {
  const drone = new THREE.Group();

  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1b2421, roughness: 0.35, metalness: 0.55 });
  const bodyGreenMat = new THREE.MeshStandardMaterial({ color: 0x145e3c, roughness: 0.28, metalness: 0.32 });
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7f5,
    roughness: 0.25,
    metalness: 0.08,
    transparent: true,
    opacity: 0.9,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf2b84b, roughness: 0.35 });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x111815,
    roughness: 0.3,
    metalness: 0.4,
    transparent: true,
    opacity: 0.78,
  });
  const discBlurMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
  });

  // Central hexagonal canopy dome
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.16, 6), carbonMat);
  drone.add(core);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), bodyGreenMat);
  dome.scale.set(1.08, 0.55, 1.08);
  dome.position.y = 0.07;
  drone.add(dome);

  // Translucent 10L liquid spray tank underneath + yellow filler cap
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.48), tankMat);
  tank.position.set(0, -0.26, 0);
  drone.add(tank);

  const filler = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), capMat);
  filler.position.set(0.18, -0.09, 0.18);
  drone.add(filler);

  // Landing skids + shock struts
  [-0.42, 0.42].forEach((sx) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 8), carbonMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -0.58, 0);
    drone.add(skid);
    [-0.28, 0.28].forEach((sz) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 8), carbonMat);
      strut.position.set(sx * 0.86, -0.32, sz);
      strut.rotation.z = sx > 0 ? 0.16 : -0.16;
      drone.add(strut);
    });
  });

  // 6 Radiating Carbon Arms + Motors + Spinning Dual-Blade Rotors + LEDs
  const rotors = [];
  const beacons = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const armLen = 1.18;
    const ax = Math.cos(angle) * armLen;
    const az = Math.sin(angle) * armLen;

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, armLen, 8), carbonMat);
    arm.position.set(ax * 0.5, 0.03, az * 0.5);
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = -angle;
    drone.add(arm);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.11, 14), bodyGreenMat);
    motor.position.set(ax, 0.09, az);
    drone.add(motor);

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(ax, 0.17, az);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.015, 0.068), bladeMat);
    rotorGroup.add(blade);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.44, 24), discBlurMat);
    disc.rotation.x = -Math.PI / 2;
    rotorGroup.add(disc);
    drone.add(rotorGroup);
    rotors.push(rotorGroup);

    // Navigation LED beacons under motor pods (front green / rear red)
    const isFront = Math.sin(angle) > 0;
    const ledMat = new THREE.MeshBasicMaterial({ color: isFront ? 0x22c55e : 0xef4444 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), ledMat);
    led.position.set(ax, 0.02, az);
    drone.add(led);
    beacons.push(ledMat);
  }

  // Full-width spray boom bar + 4 nozzles + soft mist spray cones
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.2, 8), carbonMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(0, -0.45, -0.2);
  drone.add(boom);

  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mists = [];
  [-0.9, -0.35, 0.35, 0.9].forEach((nx) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.08, 8), capMat);
    nozzle.position.set(nx, -0.49, -0.2);
    drone.add(nozzle);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.85, 16, 1, true), mistMat);
    cone.position.set(nx, -1.42, -0.2);
    drone.add(cone);
    mists.push(cone);
  });

  return { drone, rotors, mists, beacons };
}

export function ScrollCropBackground({
  scrollProgressRef,
  paused = false,
  inline = false,
  zoomScale = 1,
  orbitYaw = 0,
  onWebGLUnavailable,
}) {
  const mountRef = useRef(null);
  const pausedRef = useRef(paused);
  const zoomScaleRef = useRef(zoomScale);
  const orbitYawRef = useRef(orbitYaw);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    zoomScaleRef.current = zoomScale;
  }, [zoomScale]);

  useEffect(() => {
    orbitYawRef.current = orbitYaw;
  }, [orbitYaw]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      if (onWebGLUnavailable) onWebGLUnavailable();
      return undefined;
    }

    const getSize = () => ({
      w: Math.max(container.clientWidth || window.innerWidth, 300),
      h: Math.max(container.clientHeight || window.innerHeight, 300),
    });
    const { w, h } = getSize();
    const isPortrait = w / h < 0.85;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xede7d3, 0.024);

    const camera = new THREE.PerspectiveCamera(isPortrait ? 60 : 44, w / h, 0.1, 160);
    camera.position.set(0, isPortrait ? 4.8 : 4.2, isPortrait ? 13.8 : 11.4);

    // Golden-Hour Agricultural Lighting
    scene.add(new THREE.HemisphereLight(0xf3faf6, 0x456332, 1.4));
    const sunLight = new THREE.DirectionalLight(0xfff0c4, 2.3);
    sunLight.position.set(15, 17, -20);
    sunLight.castShadow = true;
    scene.add(sunLight);
    const fillLight = new THREE.DirectionalLight(0xcdebd6, 0.75);
    fillLight.position.set(-12, 8, 14);
    scene.add(fillLight);

    // Rising Golden Sun + Soft Glow
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(3.0, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde293, fog: false })
    );
    sun.position.set(13, 10, -48);
    scene.add(sun);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(3.1, 6.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xfff5d6, side: THREE.DoubleSide, transparent: true, opacity: 0.25, fog: false })
    );
    halo.position.copy(sun.position);
    scene.add(halo);

    // Drifting Soft Morning Clouds
    const clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, fog: false });
    [
      [-14, 12.5, -36, 1.4],
      [2, 13.8, -40, 1.7],
      [18, 12.0, -34, 1.2],
    ].forEach(([cx, cy, cz, cs]) => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      [-1.4, 0, 1.4].forEach((ox, idx) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry((idx === 1 ? 1.65 : 1.15) * cs, 14, 12), cloudMat);
        puff.scale.set(1.5, 0.55, 0.9);
        puff.position.set(ox * cs, idx === 1 ? 0.35 : 0, 0);
        cg.add(puff);
      });
      scene.add(cg);
      clouds.push(cg);
    });

    // Textured Ground Plane
    const fieldTex = createFieldTexture();
    const soilTex = createSoilTexture();
    const groundGeo = new THREE.PlaneGeometry(100, 100, 32, 32);
    groundGeo.rotateX(-Math.PI / 2);
    const groundPos = groundGeo.attributes.position;
    for (let i = 0; i < groundPos.count; i += 1) {
      const gx = groundPos.getX(i);
      const gz = groundPos.getZ(i);
      groundPos.setY(i, Math.sin(gx * 0.065) * 0.3 + Math.cos(gz * 0.06) * 0.2 - 0.08);
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.94, metalness: 0.02 })
    );
    ground.receiveShadow = true;
    scene.add(ground);

    // Rolling Green Hills
    [
      { z: -28, color: 0x4b8750, sx: 18, sy: 3.6, x: -17 },
      { z: -32, color: 0x3b7344, sx: 22, sy: 4.8, x: 5 },
      { z: -30, color: 0x5d985c, sx: 16, sy: 3.2, x: 25 },
    ].forEach((hc) => {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: hc.color, roughness: 0.95 })
      );
      hill.scale.set(hc.sx, hc.sy, 10);
      hill.position.set(hc.x, -0.4, hc.z);
      scene.add(hill);
    });

    // Distant Farm Shelter & Neem Trees
    const shedGroup = new THREE.Group();
    shedGroup.position.set(-10, 0.1, -18);
    const shed = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.35, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xfff4df, roughness: 0.9 })
    );
    shed.position.y = 0.68;
    shedGroup.add(shed);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 1.05, 4),
      new THREE.MeshStandardMaterial({ color: 0xa45735, roughness: 0.85 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.88;
    shedGroup.add(roof);
    scene.add(shedGroup);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.95 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.86 });
    [
      [-13.8, -17.5, 1.2],
      [-6.8, -19.2, 0.95],
      [10.5, -19.0, 1.3],
      [14.5, -16.5, 0.95],
    ].forEach(([tx, tz, ts]) => {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * ts, 0.22 * ts, 1.5 * ts, 8), trunkMat);
      tr.position.y = 0.75 * ts;
      tree.add(tr);
      const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(1.22 * ts, 1), canopyMat);
      cr.scale.set(1.18, 0.84, 1.06);
      cr.position.y = 2.05 * ts;
      tree.add(cr);
      scene.add(tree);
    });

    // Ploughed Textured Furrows + Lush Swaying Bengal Gram Rows
    const furrowMat = new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.96 });
    const leafDark = new THREE.MeshStandardMaterial({ color: 0x1b6840, roughness: 0.62 });
    const leafMid = new THREE.MeshStandardMaterial({ color: 0x3b8f4d, roughness: 0.58 });
    const leafLight = new THREE.MeshStandardMaterial({ color: 0x5fad56, roughness: 0.56 });
    const podGold = new THREE.MeshStandardMaterial({ color: 0xf2b84b, roughness: 0.5 });

    const cropBushes = [];
    const rowXs = [-10.8, -8.4, -6.0, -3.6, -1.2, 1.2, 3.6, 6.0, 8.4, 10.8];
    rowXs.forEach((rx, rIdx) => {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 28), furrowMat);
      ridge.position.set(rx, 0.02, -1);
      ridge.receiveShadow = true;
      scene.add(ridge);

      for (let z = -13; z <= 9.5; z += 1.32) {
        const bush = new THREE.Group();
        bush.position.set(rx + Math.sin(z * 1.9 + rIdx) * 0.08, 0.16, z);
        const s = 0.88 + Math.abs(Math.sin(z * 2.3 + rIdx)) * 0.36;

        const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34 * s, 0), rIdx % 2 === 0 ? leafDark : leafMid);
        c1.scale.set(1.12, 0.86, 1.04);
        c1.position.y = 0.25 * s;
        bush.add(c1);

        const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * s, 0), leafLight);
        c2.position.set(0.15 * s, 0.4 * s, 0.09 * s);
        bush.add(c2);

        const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 * s, 0), leafMid);
        c3.position.set(-0.16 * s, 0.34 * s, -0.08 * s);
        bush.add(c3);

        if ((rIdx + Math.round(z)) % 3 === 0) {
          const pod = new THREE.Mesh(new THREE.SphereGeometry(0.062 * s, 8, 8), podGold);
          pod.position.set(-0.12 * s, 0.44 * s, 0.14 * s);
          bush.add(pod);
        }

        bush.userData = { phase: z * 0.52 + rIdx * 0.7 };
        scene.add(bush);
        cropBushes.push(bush);
      }
    });

    // Real-Type Hexacopter Agricultural Spraying Drone
    const { drone, rotors, mists, beacons } = buildRealisticAgriDrone();
    drone.position.set(2.4, 2.55, -2.5);
    scene.add(drone);

    // ========================================================================
    // Hero Foreground Regenerative Farming Showcase (Clearly Visible in Frame!)
    // ========================================================================
    // 1. Golden Straw Residue Mulch carpets along every visible furrow
    const mulchMat = new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.85 });
    const mulchAltMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.88 });
    [-4.8, -2.4, 0, 2.4, 4.8].forEach((mx, mIdx) => {
      // Continuous soft mulch bed between ridges
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 18), mIdx % 2 === 0 ? mulchMat : mulchAltMat);
      bed.position.set(mx + 1.2, 0.015, -0.5);
      bed.receiveShadow = true;
      scene.add(bed);
      for (let z = -7.5; z <= 6.5; z += 1.05) {
        const straw = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.055, 0.14), mulchMat);
        straw.position.set(mx + 1.2 + Math.sin(z + mIdx) * 0.12, 0.048, z);
        straw.rotation.y = (z + mIdx) * 0.55;
        scene.add(straw);
      }
    });

    // 2. Crisp Drip Irrigation Lateral Lines + Glowing Water Emitters
    const dripMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.25 });
    const dropMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    [-3.6, -1.2, 1.2, 3.6].forEach((dx) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 20, 8), dripMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(dx + 0.36, 0.18, -0.5);
      scene.add(pipe);
      for (let z = -5.5; z <= 5.5; z += 2.2) {
        const droplet = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), dropMat);
        droplet.position.set(dx + 0.36, 0.23, z);
        scene.add(droplet);
      }
    });

    // 3. Vibrant Marigold Trap-Crop Border Rows RIGHT in the Hero Frame
    const marigoldStemMat = new THREE.MeshStandardMaterial({ color: 0x226b36, roughness: 0.7 });
    const marigoldOrangeMat = new THREE.MeshStandardMaterial({ color: 0xffa500, roughness: 0.4, emissive: 0xd97706, emissiveIntensity: 0.35 });
    const marigoldDeepMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, emissive: 0xc2410c, emissiveIntensity: 0.25 });
    [-4.8, 4.8].forEach((bx, sideIdx) => {
      for (let z = -6.5; z <= 6.5; z += 0.95) {
        const fg = new THREE.Group();
        fg.position.set(bx, 0.08, z);
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), marigoldStemMat);
        st.scale.set(1.05, 0.85, 1.05);
        st.position.y = 0.26;
        fg.add(st);
        const bl1 = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), marigoldOrangeMat);
        bl1.position.set(0.08, 0.56, 0.06);
        fg.add(bl1);
        const bl2 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), marigoldDeepMat);
        bl2.position.set(-0.12, 0.5, -0.06);
        fg.add(bl2);
        const bl3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), marigoldOrangeMat);
        bl3.position.set(0.0, 0.62, -0.1);
        fg.add(bl3);
        fg.userData = { phase: z * 0.45 + sideIdx };
        scene.add(fg);
        cropBushes.push(fg);
      }
    });

    // 4. Prominent Bird Perch & White Pheromone Funnel Traps (Hero Foreground)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.85 });
    const trapCapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0xfef3c7, emissiveIntensity: 0.2 });
    [
      [-3.5, -0.8],
      [3.5, -1.6],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.0, 10), postMat);
      post.position.set(px, 1.0, pz);
      scene.add(post);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.78, 8), postMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(px, 1.98, pz);
      scene.add(crossbar);
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.09, 0.24, 12), trapCapMat);
      funnel.position.set(px + 0.24, 1.78, pz);
      scene.add(funnel);
    });

    // 5. Shimmering Rainwater Harvesting Farm Pond (Clearly visible right-midground)
    const pondBund = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.32, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0x5f4a35, roughness: 0.92 })
    );
    pondBund.rotation.x = Math.PI / 2;
    pondBund.scale.set(1.2, 0.78, 1);
    pondBund.position.set(6.8, 0.14, -4.8);
    scene.add(pondBund);
    const pondWater = new THREE.Mesh(
      new THREE.CircleGeometry(2.02, 36),
      new THREE.MeshStandardMaterial({
        color: 0x2ea6cc,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.18,
        roughness: 0.08,
        metalness: 0.55,
      })
    );
    pondWater.rotation.x = -Math.PI / 2;
    pondWater.scale.set(1.18, 0.76, 1);
    pondWater.position.set(6.8, 0.19, -4.8);
    scene.add(pondWater);

    // 6. Raised Vermicompost / FYM Organic Bed (Left-midground)
    const bedWall = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.48, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x8b6a4e, roughness: 0.9 })
    );
    bedWall.position.set(-6.8, 0.24, -4.2);
    scene.add(bedWall);
    const compostTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.18, 1.55),
      new THREE.MeshStandardMaterial({ color: 0x2d1e12, roughness: 0.98 })
    );
    compostTop.position.set(-6.8, 0.49, -4.2);
    scene.add(compostTop);

    // 7. Solar Soil-Moisture Sensor Post (Right inside the Bengal gram field!)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.65, roughness: 0.3 });
    const solarPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.75, 10), poleMat);
    solarPole.position.set(-1.1, 0.88, 1.8);
    scene.add(solarPole);
    const solarPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.04, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.75, roughness: 0.18, emissive: 0x1d4ed8, emissiveIntensity: 0.22 })
    );
    solarPanel.position.set(-1.1, 1.78, 1.8);
    solarPanel.rotation.x = 0.42;
    scene.add(solarPanel);
    const sensorLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    sensorLed.position.set(-1.1, 1.48, 1.84);
    scene.add(sensorLed);

    // Floating Golden Morning Pollen
    const moteCount = 60;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      motePos[i * 3] = (Math.random() - 0.5) * 26;
      motePos[i * 3 + 1] = 0.6 + Math.random() * 5.6;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({ color: 0xfff3c4, size: 0.1, transparent: true, opacity: 0.65 })
    );
    scene.add(motes);

    let portraitMode = isPortrait;
    const onResize = () => {
      if (!container) return;
      const sz = getSize();
      portraitMode = sz.w / sz.h < 0.85;
      camera.fov = portraitMode ? 60 : 44;
      camera.aspect = sz.w / sz.h;
      camera.updateProjectionMatrix();
      renderer.setSize(sz.w, sz.h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    function animate() {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const scrollP = Math.max(0, Math.min(1, scrollProgressRef?.current ?? 0));

      if (!pausedRef.current) {
        for (let i = 0; i < cropBushes.length; i += 1) {
          const b = cropBushes[i];
          b.rotation.z = Math.sin(t * 1.4 + b.userData.phase) * 0.05;
        }
        // Hexacopter spraying flight path across the Bengal gram rows
        drone.position.x = 2.0 + Math.sin(t * 0.34) * 4.4;
        drone.position.z = -3.2 + Math.cos(t * 0.25) * 3.0;
        drone.position.y = 2.55 + Math.sin(t * 1.6) * 0.14;
        drone.rotation.z = Math.cos(t * 0.34) * -0.07;
        drone.rotation.x = Math.sin(t * 0.25) * 0.05;

        for (let r = 0; r < rotors.length; r += 1) {
          rotors[r].rotation.y = t * (r % 2 === 0 ? 28 : -28);
        }
        const mistPulse = 0.92 + Math.sin(t * 6.0) * 0.08;
        for (let m = 0; m < mists.length; m += 1) {
          mists[m].scale.set(mistPulse, 1, mistPulse);
        }
        const blink = Math.sin(t * 7) > 0.2 ? 1.0 : 0.35;
        for (let b = 0; b < beacons.length; b += 1) {
          beacons[b].opacity = blink;
        }

        for (let c = 0; c < clouds.length; c += 1) {
          clouds[c].position.x += 0.004;
          if (clouds[c].position.x > 28) clouds[c].position.x = -28;
        }
        motes.position.y = Math.sin(t * 0.35) * 0.16;
        halo.scale.setScalar(1 + Math.sin(t * 0.8) * 0.04);
      }

      const baseX = portraitMode ? Math.sin(scrollP * Math.PI) * 1.4 : Math.sin(scrollP * Math.PI) * 2.4;
      const targetX = baseX + orbitYawRef.current * 2.0;
      const targetY = (portraitMode ? 4.8 : 4.3) - scrollP * 0.6;
      const baseZ = portraitMode ? 13.6 - scrollP * 2.4 : 11.2 - scrollP * 2.8;
      const targetZ = baseZ / Math.max(0.7, Math.min(1.5, zoomScaleRef.current));

      camera.position.x += (targetX - camera.position.x) * 0.05;
      camera.position.y += (targetY - camera.position.y) * 0.05;
      camera.position.z += (targetZ - camera.position.z) * 0.05;
      camera.lookAt(0.0, portraitMode ? 0.65 : 0.9, -2.5);

      renderer.render(scene, camera);
    }
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      fieldTex.dispose();
      soilTex.dispose();
      renderer.dispose();
    };
  }, [onWebGLUnavailable, scrollProgressRef]);

  return (
    <div
      ref={mountRef}
      style={{
        position: inline ? 'relative' : 'fixed',
        inset: inline ? undefined : 0,
        width: '100%',
        height: inline ? '100%' : '100vh',
        zIndex: inline ? 1 : 0,
        pointerEvents: 'none',
        background: 'linear-gradient(180deg, #C7E4F0 0%, #E7F2E7 48%, #FBEFC9 100%)',
      }}
      aria-hidden="true"
    />
  );
}

export default ScrollCropBackground;
