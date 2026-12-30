import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const CAMERA_KEYFRAMES = [
  // 0: 0 DAS · Living Sprouting Seed
  { pos: [0.88, 0.62, 1.38], look: [0.0, 0.16, 0.04] },
  // 1: 12 DAS · Emergence
  { pos: [1.5, 1.05, 2.35], look: [0.0, 0.32, -0.15] },
  // 2: 35 DAS · Root Cutaway & Vegetative Canopy
  { pos: [1.1, 0.6, 2.58], look: [0.0, 0.26, 0.12] },
  // 3: 58 DAS · Blossom & Clinical XAI Inspection
  { pos: [0.92, 0.96, 1.56], look: [0.2, 0.62, 0.12] },
  // 4: 88 DAS · Golden-Hour Pods & Harvest
  { pos: [1.8, 1.18, 2.55], look: [0.04, 0.52, 0.0] },
  // 5: 105 DAS · Post-Harvest Mulch & Sorghum Rotation
  { pos: [2.38, 1.58, 3.25], look: [0.0, 0.3, -0.25] },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Exact field height function used for vertices AND plant root anchors
 * so all emerging rows seat cleanly onto furrow crests.
 */
function sampleGadagFieldHeight(x, z) {
  // Parallel Gadag sowing ridges (ridges align along x = 0, +/-2.51, +/-5.02)
  const furrow = Math.cos(x * 2.5) * 0.072;

  // Gentle planting mound around hero specimen (0, 0)
  const rCenter = Math.hypot(x, z);
  const centralMound = Math.exp(-rCenter * rCenter * 2.4) * 0.085;

  // Recessed foreground root-inspection pocket at z ~= 0.64 revealing subsurface taproot
  const dxP = x / 0.42;
  const dzP = (z - 0.64) / 0.36;
  const pocketR2 = dxP * dxP + dzP * dzP;
  const rootPocket = pocketR2 < 2.8 ? -Math.exp(-pocketR2 * 1.45) * 0.42 : 0;

  // Subtle macro soil undulation & distant Kappatagudda ridge silhouette (z < -10)
  const undulation = Math.sin(x * 0.28 + z * 0.19) * 0.09 + Math.cos(x * 0.14 - z * 0.22) * 0.06;
  let kappatagudda = 0;
  if (z < -10) {
    const hillBlend = smoothstep(-10, -24, z);
    kappatagudda =
      hillBlend *
      (1.35 +
        Math.sin(x * 0.19 + 0.6) * 0.65 +
        Math.cos(x * 0.34 - 1.1) * 0.38);
  }

  return furrow + centralMound + rootPocket + undulation + kappatagudda;
}

function createVertisolFieldTextures() {
  const size = 512;
  const rand = mulberry32(31907);

  const albedoCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  [albedoCanvas, bumpCanvas, roughCanvas].forEach((c) => {
    c.width = size;
    c.height = size;
  });

  const aCtx = albedoCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  // Deep Gadag black-cotton Vertisol clay base
  aCtx.fillStyle = '#2B2520';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#868686';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#DFDFDF';
  rCtx.fillRect(0, 0, size, size);

  // Mineral clods and humus crumbs
  for (let i = 0; i < 4200; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 0.8 + rand() * 3.4;
    const shade = rand();
    aCtx.fillStyle =
      shade > 0.72
        ? 'rgba(68, 58, 49, 0.42)'
        : shade < 0.25
        ? 'rgba(20, 17, 15, 0.56)'
        : 'rgba(50, 43, 37, 0.34)';
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    const bv = Math.floor(96 + rand() * 124);
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.55)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.9, 0, Math.PI * 2);
    bCtx.fill();

    const rv = Math.floor(178 + rand() * 68);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.42)`;
    rCtx.fillRect(x, y, rad, rad);
  }

  // Signature Vertisol shrinkage desiccation cracks (tiled wrap-friendly stroke clusters)
  for (let c = 0; c < 34; c += 1) {
    let cx = rand() * size;
    let cy = rand() * size;
    let ang = rand() * Math.PI * 2;
    const segs = 7 + Math.floor(rand() * 7);

    aCtx.strokeStyle = 'rgba(13, 11, 10, 0.82)';
    aCtx.lineWidth = 1.1 + rand() * 1.4;
    bCtx.strokeStyle = 'rgba(18, 18, 18, 0.88)';
    bCtx.lineWidth = aCtx.lineWidth + 0.8;
    rCtx.strokeStyle = 'rgba(248, 248, 248, 0.65)';
    rCtx.lineWidth = aCtx.lineWidth;

    aCtx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    aCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    rCtx.moveTo(cx, cy);

    for (let s = 0; s < segs; s += 1) {
      ang += (rand() - 0.5) * 1.05;
      const step = 11 + rand() * 18;
      cx += Math.cos(ang) * step;
      cy += Math.sin(ang) * step;
      aCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
      rCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 10);
    tex.anisotropy = 4;
    return tex;
  };

  return {
    map: configure(albedoCanvas, true),
    bumpMap: configure(bumpCanvas, false),
    roughnessMap: configure(roughCanvas, false),
  };
}

function createLeafletVenationTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#387240';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, '#295731');
  grad.addColorStop(0.55, '#377040');
  grad.addColorStop(1, '#45824B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Midrib
  ctx.strokeStyle = 'rgba(156, 198, 146, 0.56)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size);
  ctx.lineTo(size * 0.5, 10);
  ctx.stroke();

  // Secondary pinnate veins
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(150, 192, 140, 0.36)';
  for (let i = 1; i <= 7; i += 1) {
    const y = size - (i / 8.2) * size;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y);
      ctx.quadraticCurveTo(size * 0.5 + dir * 48, y - 10, size * 0.5 + dir * 94, y - 28);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createSoftMoteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 246, 224, 1)');
  g.addColorStop(0.55, 'rgba(246, 224, 181, 0.45)');
  g.addColorStop(1, 'rgba(246, 224, 181, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Serrated obovate Cicer arietinum leaflet ShapeGeometry.
 */
function createSerratedLeafletGeometry() {
  const shape = new THREE.Shape();
  const h = 0.095;
  const w = 0.036;
  const steps = 16;

  shape.moveTo(0, 0);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const y = t * h;
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI) * w;
    const tooth = t > 0.25 && t < 0.96 ? (i % 2 === 0 ? 0.0045 : -0.0015) : 0;
    shape.lineTo(env + tooth, y);
  }
  shape.lineTo(0, h * 1.02);
  for (let i = steps; i >= 1; i -= 1) {
    const t = i / steps;
    const y = t * h;
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI) * w;
    const tooth = t > 0.25 && t < 0.96 ? (i % 2 === 0 ? 0.0045 : -0.0015) : 0;
    shape.lineTo(-(env + tooth), y);
  }
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape, 4);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle midrib cup curvature
    const zCurve = -Math.abs(x) * 0.22 - (y * y) * 1.1;
    pos.setZ(i, zCurve);
    uv.setXY(i, THREE.MathUtils.clamp(x / (w * 2.2) + 0.5, 0, 1), THREE.MathUtils.clamp(y / h, 0, 1));
  }
  geom.computeVertexNormals();
  return geom;
}

function createTaperedTube(curve, tubularSegments, radiusStart, radiusEnd, radialSegments = 7) {
  const geom = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const pos = geom.attributes.position;
  const ringVerts = radialSegments + 1;

  for (let i = 0; i <= tubularSegments; i += 1) {
    const t = i / tubularSegments;
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j < ringVerts; j += 1) {
      const idx = i * ringVerts + j;
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const nx = cos * N.x + sin * B.x;
      const ny = cos * N.y + sin * B.y;
      const nz = cos * N.z + sin * B.z;
      pos.setXYZ(idx, center.x + radius * nx, center.y + radius * ny, center.z + radius * nz);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildChickpeaCompoundLeaf(leafletGeom, stemMat, leafletMat) {
  const leafGroup = new THREE.Group();
  const rachisCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.032, 0.065),
    new THREE.Vector3(0, 0.052, 0.145),
    new THREE.Vector3(0, 0.058, 0.22),
  ]);
  const rachisGeom = createTaperedTube(rachisCurve, 8, 0.0042, 0.002, 5);
  const rachisMesh = new THREE.Mesh(rachisGeom, stemMat);
  rachisMesh.castShadow = true;
  leafGroup.add(rachisMesh);

  // Imparipinnate pairs + terminal leaflet
  const pairs = [0.24, 0.45, 0.66, 0.85];
  pairs.forEach((t, idx) => {
    const pt = rachisCurve.getPointAt(t);
    const s = 0.82 + (1 - Math.abs(idx - 1.5) * 0.22) * 0.24;

    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(leafletGeom, leafletMat);
      m.position.copy(pt);
      m.position.x += side * 0.006;
      m.rotation.set(Math.PI * 0.34, side * 0.2, -side * 1.18);
      m.scale.setScalar(s);
      m.castShadow = true;
      m.receiveShadow = true;
      leafGroup.add(m);
    }
  });

  const terminalPt = rachisCurve.getPointAt(1.0);
  const term = new THREE.Mesh(leafletGeom, leafletMat);
  term.position.copy(terminalPt);
  term.rotation.set(Math.PI * 0.42, 0, 0);
  term.scale.setScalar(0.84);
  term.castShadow = true;
  leafGroup.add(term);

  return leafGroup;
}

export function ScrollCropBackground({
  scrollProgressRef,
  paused = false,
  inline = false,
  showRoots = true,
  zoomScale = 1,
  orbitYaw = 0,
  onWebGLUnavailable,
}) {
  const mountRef = useRef(null);
  const pausedRef = useRef(paused);
  const showRootsRef = useRef(showRoots);
  const zoomScaleRef = useRef(zoomScale);
  const orbitYawRef = useRef(orbitYaw);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    showRootsRef.current = showRoots;
  }, [showRoots]);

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
    let roomEnv;
    let envRT;
    let pmrem;
    let rafId = 0;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebGLUnavailable?.();
      return undefined;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const getViewSize = () => ({
      w: inline ? Math.max(container.clientWidth || 320, 260) : window.innerWidth,
      h: inline ? Math.max(container.clientHeight || 320, 240) : window.innerHeight,
    });
    const initSize = getViewSize();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(initSize.w, initSize.h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Subtle PBR environment reflections via PMREMGenerator + RoomEnvironment
    pmrem = new THREE.PMREMGenerator(renderer);
    roomEnv = new RoomEnvironment();
    envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.45;
    roomEnv.dispose();
    roomEnv = null;

    const fogColorMorning = new THREE.Color('#EFECE3');
    const fogColorGolden = new THREE.Color('#F0DEC0');
    const fog = new THREE.FogExp2(fogColorMorning.getHex(), 0.068);
    scene.fog = fog;

    const isPortrait = () => {
      const sz = getViewSize();
      return sz.w < sz.h || sz.w < 768;
    };
    const camera = new THREE.PerspectiveCamera(
      isPortrait() ? 43 : 34,
      initSize.w / initSize.h,
      0.08,
      120
    );
    camera.position.set(...CAMERA_KEYFRAMES[0].pos);
    camera.lookAt(...CAMERA_KEYFRAMES[0].look);

    // ------------------------------------------------------------------
    // Custom GLSL Sunlit Deccan Sky Dome
    // ------------------------------------------------------------------
    const sunDir = new THREE.Vector3(5.5, 7.6, 3.8).normalize();
    const skyUniforms = {
      uTopColor: { value: new THREE.Color('#E3EAE5') },
      uMidColor: { value: new THREE.Color('#EBE8DE') },
      uHorizonColor: { value: new THREE.Color('#EFE6D5') },
      uSunDir: { value: sunDir.clone() },
      uSunColor: { value: new THREE.Color('#FFF3DC') },
    };
    const skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 base = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
          base = mix(base, uTopColor, smoothstep(0.24, 0.88, h));
          float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
          vec3 col = base + uSunColor * pow(sunAmt, 14.0) * 0.38;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(58, 28, 18), skyDomeMat);
    scene.add(skyDome);

    // ------------------------------------------------------------------
    // Natural Daylight + Backlight Rim
    // ------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight('#FFFDF7', '#B9AE9A', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF3DC', 2.0);
    keyLight.position.set(5.5, 7.6, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 26;
    const dShadow = 5.5;
    keyLight.shadow.camera.left = -dShadow;
    keyLight.shadow.camera.right = dShadow;
    keyLight.shadow.camera.top = dShadow;
    keyLight.shadow.camera.bottom = -dShadow;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFE4B3', 0.95);
    rimLight.position.set(-3.5, 3.2, -5.5);
    scene.add(rimLight);

    // ------------------------------------------------------------------
    // Seamless Undulating Gadag Vertisol Field (54x54, 110x110)
    // ------------------------------------------------------------------
    const vertisolMaps = createVertisolFieldTextures();
    const fieldGeom = new THREE.PlaneGeometry(54, 54, 110, 110);
    fieldGeom.rotateX(-Math.PI / 2);
    const fPos = fieldGeom.attributes.position;
    for (let i = 0; i < fPos.count; i += 1) {
      const fx = fPos.getX(i);
      const fz = fPos.getZ(i);
      fPos.setY(i, sampleGadagFieldHeight(fx, fz));
    }
    fieldGeom.computeVertexNormals();

    const fieldMat = new THREE.MeshStandardMaterial({
      map: vertisolMaps.map,
      bumpMap: vertisolMaps.bumpMap,
      bumpScale: 0.045,
      roughnessMap: vertisolMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
    });
    const fieldMesh = new THREE.Mesh(fieldGeom, fieldMat);
    fieldMesh.receiveShadow = true;
    scene.add(fieldMesh);

    // Shared botanical geometries & materials
    const leafTex = createLeafletVenationTexture();
    const leafletGeom = createSerratedLeafletGeometry();
    const baseSeedGeom = new THREE.SphereGeometry(0.036, 16, 12);
    // Slightly pointed chickpea beak silhouette
    {
      const sPos = baseSeedGeom.attributes.position;
      for (let i = 0; i < sPos.count; i += 1) {
        const sx = sPos.getX(i);
        const sy = sPos.getY(i);
        const sz = sPos.getZ(i);
        const beak = sy > 0 ? 1 - (sy / 0.036) * 0.36 : 1;
        sPos.setXYZ(i, sx * beak, sy * 1.18, sz * beak);
      }
      baseSeedGeom.computeVertexNormals();
    }

    const seedMat = new THREE.MeshStandardMaterial({
      color: '#AD7740',
      roughness: 0.78,
      metalness: 0.02,
    });

    const heroStemMat = new THREE.MeshStandardMaterial({
      color: '#2F6538',
      roughness: 0.74,
      metalness: 0.02,
    });

    const heroLeafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      color: '#FFFFFF',
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const inspectedBranchLeafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      color: '#FFFFFF',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const podMat = new THREE.MeshStandardMaterial({
      color: '#6E944D',
      roughness: 0.68,
      metalness: 0.02,
    });

    // ------------------------------------------------------------------
    // Stage 0: Living Sprouting Seed (0.00 - 0.22)
    // ------------------------------------------------------------------
    const seedOriginY = sampleGadagFieldHeight(0, 0.04) + 0.024;
    const livingSeedGroup = new THREE.Group();
    livingSeedGroup.position.set(0, seedOriginY, 0.04);

    const seedMesh = new THREE.Mesh(baseSeedGeom, seedMat);
    seedMesh.rotation.set(0.38, 0.25, -0.2);
    seedMesh.castShadow = true;
    seedMesh.receiveShadow = true;
    livingSeedGroup.add(seedMesh);

    const sproutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.015, 0),
      new THREE.Vector3(0.012, 0.075, 0.015),
      new THREE.Vector3(0.006, 0.145, 0.005),
    ]);
    const sproutStem = new THREE.Mesh(
      createTaperedTube(sproutCurve, 8, 0.007, 0.004, 6),
      heroStemMat
    );
    sproutStem.castShadow = true;
    livingSeedGroup.add(sproutStem);

    for (const sSide of [-1, 1]) {
      const twinLeaf = new THREE.Mesh(leafletGeom, heroLeafMat);
      twinLeaf.position.set(0.006, 0.142, 0.005);
      twinLeaf.rotation.set(0.45, sSide * 0.35, -sSide * 0.95);
      twinLeaf.scale.setScalar(0.95);
      twinLeaf.castShadow = true;
      livingSeedGroup.add(twinLeaf);
    }
    scene.add(livingSeedGroup);

    // ------------------------------------------------------------------
    // Hero Plant (8 curved branches, imparipinnate leaves, blossoms, pods)
    // ------------------------------------------------------------------
    const heroGroundY = sampleGadagFieldHeight(0, 0);
    const heroPlantGroup = new THREE.Group();
    heroPlantGroup.position.set(0, heroGroundY, 0);

    const mainStemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.02, 0.22, -0.01),
      new THREE.Vector3(-0.01, 0.48, 0.02),
      new THREE.Vector3(0.02, 0.72, 0.01),
    ]);
    const mainStemMesh = new THREE.Mesh(
      createTaperedTube(mainStemCurve, 14, 0.022, 0.008, 7),
      heroStemMat
    );
    mainStemMesh.castShadow = true;
    heroPlantGroup.add(mainStemMesh);

    const heroBranches = [];
    const blossoms = [];
    const pods = [];

    const blossomGeom = new THREE.SphereGeometry(0.018, 9, 8);
    const blossomBannerMat = new THREE.MeshStandardMaterial({
      color: '#FAF6FF',
      roughness: 0.56,
    });
    const podGeom = new THREE.SphereGeometry(0.024, 10, 8);
    podGeom.scale(0.84, 1.38, 0.72);

    for (let b = 0; b < 8; b += 1) {
      const attachT = 0.22 + (b / 7) * 0.68;
      const anchorPt = mainStemCurve.getPointAt(attachT);
      const az = b * 2.39996 + 0.35; // golden-angle phyllotaxis
      const reach = 0.22 + (1 - attachT * 0.35) * 0.14;
      const lift = 0.15 + (b % 3) * 0.04;

      const branchPivot = new THREE.Group();
      branchPivot.position.copy(anchorPt);

      const dx = Math.cos(az);
      const dz = Math.sin(az);
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(dx * reach * 0.48, lift * 0.55, dz * reach * 0.48),
        new THREE.Vector3(dx * reach, lift, dz * reach),
      ]);

      const bMesh = new THREE.Mesh(
        createTaperedTube(bCurve, 10, 0.0095, 0.0038, 6),
        heroStemMat
      );
      bMesh.castShadow = true;
      branchPivot.add(bMesh);

      const isInspectTarget = b === 5; // upper right-front branch for Macro XAI Stage 3
      const chosenLeafMat = isInspectTarget ? inspectedBranchLeafMat : heroLeafMat;

      // Attach 2 compound leaves per branch
      [0.45, 0.88].forEach((lt, lIdx) => {
        const lAnchor = bCurve.getPointAt(lt);
        const compoundLeaf = buildChickpeaCompoundLeaf(
          leafletGeom,
          heroStemMat,
          chosenLeafMat
        );
        compoundLeaf.position.copy(lAnchor);
        compoundLeaf.rotation.set(0.18 + lIdx * 0.14, az + (lIdx === 0 ? 0.55 : -0.35), 0);
        branchPivot.add(compoundLeaf);
      });

      // Blossoms on upper branches
      if (b >= 3) {
        const flAnchor = bCurve.getPointAt(0.78);
        const flowerGroup = new THREE.Group();
        flowerGroup.position.copy(flAnchor);
        flowerGroup.position.y += 0.025;
        const banner = new THREE.Mesh(blossomGeom, blossomBannerMat);
        banner.scale.set(1.0, 1.15, 0.72);
        const wing = new THREE.Mesh(blossomGeom, blossomBannerMat);
        wing.position.set(0, -0.01, 0.012);
        wing.scale.set(0.68, 0.72, 0.68);
        flowerGroup.add(banner, wing);
        branchPivot.add(flowerGroup);
        blossoms.push(flowerGroup);
      }

      // Hanging inflated pods beneath branch nodes
      [0.52, 0.82].forEach((pt, pIdx) => {
        if (b % 2 === 1 || pIdx === 0) {
          const pAnchor = bCurve.getPointAt(pt);
          const podMesh = new THREE.Mesh(podGeom, podMat);
          podMesh.position.set(pAnchor.x, pAnchor.y - 0.032, pAnchor.z);
          podMesh.rotation.set(0.24, az, pIdx === 0 ? 0.12 : -0.14);
          podMesh.castShadow = true;
          branchPivot.add(podMesh);
          pods.push(podMesh);
        }
      });

      heroPlantGroup.add(branchPivot);
      heroBranches.push({
        pivot: branchPivot,
        phase: b * 0.85,
        baseRotZ: branchPivot.rotation.z,
      });
    }
    scene.add(heroPlantGroup);

    // ------------------------------------------------------------------
    // 12 Receding Neighboring Field Plants Along Furrows
    // ------------------------------------------------------------------
    const fieldRowsGroup = new THREE.Group();
    const neighborCoords = [
      [0.0, -1.35],
      [0.0, -2.75],
      [0.0, -4.3],
      [0.0, -6.1],
      [-2.51, 0.45],
      [-2.51, -1.05],
      [-2.51, -2.6],
      [-2.51, -4.3],
      [2.51, 0.35],
      [2.51, -1.15],
      [2.51, -2.65],
      [2.51, -4.35],
    ];
    const neighborPlants = [];
    const nStemGeom = createTaperedTube(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.02, 0.28, 0.02),
        new THREE.Vector3(-0.01, 0.56, -0.01),
      ]),
      8,
      0.015,
      0.006,
      5
    );

    neighborCoords.forEach(([nx, nz], idx) => {
      const nGroup = new THREE.Group();
      nGroup.position.set(nx, sampleGadagFieldHeight(nx, nz), nz);
      nGroup.rotation.y = (idx * 1.37) % (Math.PI * 2);

      const nStem = new THREE.Mesh(nStemGeom, heroStemMat);
      nStem.castShadow = true;
      nGroup.add(nStem);

      for (let k = 0; k < 4; k += 1) {
        const leaf = buildChickpeaCompoundLeaf(leafletGeom, heroStemMat, heroLeafMat);
        leaf.position.set(0, 0.18 + k * 0.1, 0);
        leaf.rotation.set(0.24, (k * Math.PI) / 2, 0);
        leaf.scale.setScalar(0.88);
        nGroup.add(leaf);
      }
      fieldRowsGroup.add(nGroup);
      neighborPlants.push(nGroup);
    });
    scene.add(fieldRowsGroup);

    // ------------------------------------------------------------------
    // Subsurface Taproot + 10 Lateral Roots + Rhizobium Nodules (p > 0.13)
    // ------------------------------------------------------------------
    const rootMat = new THREE.MeshStandardMaterial({ color: '#D7C5A0', roughness: 0.84 });
    const noduleMat = new THREE.MeshStandardMaterial({ color: '#E2AC96', roughness: 0.72 });
    const rootGroup = new THREE.Group();
    rootGroup.position.set(0, heroGroundY + 0.01, 0);

    const taprootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.01, -0.14, 0.06),
      new THREE.Vector3(-0.01, -0.28, 0.13),
      new THREE.Vector3(0.015, -0.42, 0.18),
    ]);
    rootGroup.add(new THREE.Mesh(createTaperedTube(taprootCurve, 14, 0.02, 0.005, 6), rootMat));

    const noduleGeom = new THREE.SphereGeometry(0.014, 8, 8);
    const rootRand = mulberry32(9901);
    for (let r = 0; r < 10; r += 1) {
      const rt = 0.2 + (r / 9) * 0.72;
      const origin = taprootCurve.getPointAt(rt);
      const sideSign = r % 2 === 0 ? 1 : -1;
      const latLen = 0.12 + rootRand() * 0.14;
      const latEnd = new THREE.Vector3(
        origin.x + sideSign * latLen,
        origin.y - 0.04 - rootRand() * 0.05,
        origin.z + 0.06 + rootRand() * 0.08
      );
      const latCurve = new THREE.CatmullRomCurve3([
        origin,
        origin.clone().lerp(latEnd, 0.5).add(new THREE.Vector3(0, -0.015, 0.02)),
        latEnd,
      ]);
      rootGroup.add(new THREE.Mesh(createTaperedTube(latCurve, 7, 0.006, 0.002, 5), rootMat));

      const nod = new THREE.Mesh(noduleGeom, noduleMat);
      nod.position.copy(latCurve.getPointAt(0.55));
      nod.scale.setScalar(0.8 + rootRand() * 0.5);
      rootGroup.add(nod);
    }
    scene.add(rootGroup);

    // ------------------------------------------------------------------
    // Stage 4 Harvested Chickpeas Along Central Furrow (0.62 - 0.88)
    // ------------------------------------------------------------------
    const harvestedSeedsGroup = new THREE.Group();
    for (let hs = 0; hs < 10; hs += 1) {
      const hx = (hs % 2 === 0 ? 0.28 : 0.42) + (rootRand() - 0.5) * 0.14;
      const hz = 0.12 + (hs - 4) * 0.065;
      const grain = new THREE.Mesh(baseSeedGeom, seedMat);
      grain.position.set(hx, sampleGadagFieldHeight(hx, hz) + 0.02, hz);
      grain.rotation.set(rootRand() * 2, rootRand() * 2, rootRand() * 2);
      grain.scale.setScalar(0.75);
      grain.castShadow = true;
      harvestedSeedsGroup.add(grain);
    }
    scene.add(harvestedSeedsGroup);

    // ------------------------------------------------------------------
    // Stage 5: Post-Harvest Straw Mulch (48) + Sorghum Shoots (7)
    // ------------------------------------------------------------------
    const mulchMat = new THREE.MeshStandardMaterial({ color: '#CCA96A', roughness: 0.92 });
    const mulchGeom = new THREE.CylinderGeometry(0.005, 0.007, 0.26, 5);
    const mulchGroup = new THREE.Group();
    const mulchRand = mulberry32(4421);

    for (let m = 0; m < 48; m += 1) {
      const mx = (mulchRand() - 0.5) * 3.8;
      const mz = (mulchRand() - 0.5) * 3.8 - 0.35;
      const stalk = new THREE.Mesh(mulchGeom, mulchMat);
      stalk.position.set(mx, sampleGadagFieldHeight(mx, mz) + 0.015, mz);
      stalk.rotation.set(Math.PI * 0.5 + (mulchRand() - 0.5) * 0.18, mulchRand() * Math.PI * 2, 0);
      stalk.receiveShadow = true;
      mulchGroup.add(stalk);
    }
    scene.add(mulchGroup);

    const sorghumMat = new THREE.MeshStandardMaterial({
      color: '#338042',
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.014, 0);
    bladeShape.quadraticCurveTo(0, 0.16, 0.025, 0.28);
    bladeShape.quadraticCurveTo(0.008, 0.15, 0.014, 0);
    bladeShape.closePath();
    const sorghumBladeGeom = new THREE.ShapeGeometry(bladeShape, 5);

    const sorghumGroup = new THREE.Group();
    const sorghumSpots = [
      [-0.55, 0.45],
      [0.58, 0.38],
      [-0.62, -0.42],
      [0.55, -0.5],
      [0.05, -0.78],
      [-1.25, -0.1],
      [1.22, -0.18],
    ];
    sorghumSpots.forEach(([sx, sz], idx) => {
      const cluster = new THREE.Group();
      cluster.position.set(sx, sampleGadagFieldHeight(sx, sz), sz);
      for (let b = 0; b < 4; b += 1) {
        const blade = new THREE.Mesh(sorghumBladeGeom, sorghumMat);
        blade.rotation.set(0.22 + (b % 2) * 0.12, (b * Math.PI) / 2 + idx * 0.5, 0);
        blade.castShadow = true;
        cluster.add(blade);
      }
      sorghumGroup.add(cluster);
    });
    scene.add(sorghumGroup);

    // ------------------------------------------------------------------
    // 65 Warm Sunlit Drifting Pollen Motes (#F6E0B5)
    // ------------------------------------------------------------------
    const moteCount = 65;
    const moteTex = createSoftMoteTexture();
    const motePositions = new Float32Array(moteCount * 3);
    const moteSeeds = new Float32Array(moteCount * 3);
    const mRand = mulberry32(7731);
    for (let i = 0; i < moteCount; i += 1) {
      const x = (mRand() - 0.5) * 6.0;
      const y = 0.18 + mRand() * 1.45;
      const z = (mRand() - 0.5) * 5.2;
      motePositions[i * 3] = x;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = z;
      moteSeeds[i * 3] = mRand() * Math.PI * 2;
      moteSeeds[i * 3 + 1] = 0.4 + mRand() * 0.6;
      moteSeeds[i * 3 + 2] = x;
    }
    const moteGeom = new THREE.BufferGeometry();
    moteGeom.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.042,
      map: moteTex,
      color: '#F6E0B5',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const pollenPoints = new THREE.Points(moteGeom, moteMat);
    scene.add(pollenPoints);

    // ------------------------------------------------------------------
    // Color Targets & Runtime Interpolation State
    // ------------------------------------------------------------------
    const morningTop = new THREE.Color('#E3EAE5');
    const morningHorizon = new THREE.Color('#EFE6D5');
    const goldenTop = new THREE.Color('#EAE1D3');
    const goldenHorizon = new THREE.Color('#F2D6AA');
    const morningLightCol = new THREE.Color('#FFF3DC');
    const goldenLightCol = new THREE.Color('#FFD08C');

    const healthyLeafTint = new THREE.Color('#FFFFFF');
    const harvestLeafTint = new THREE.Color('#E8C87A');
    const xaiCrimson = new THREE.Color('#C83B2B');
    const blackColor = new THREE.Color('#000000');

    const podSage = new THREE.Color('#6E944D');
    const podStraw = new THREE.Color('#CFA860');

    const camPosVec = new THREE.Vector3();
    const camLookVec = new THREE.Vector3();
    const aPos = new THREE.Vector3();
    const bPos = new THREE.Vector3();
    const aLook = new THREE.Vector3();
    const bLook = new THREE.Vector3();

    let dampedProgress = THREE.MathUtils.clamp(scrollProgressRef.current || 0, 0, 1);
    let pointerX = 0;
    let pointerY = 0;
    let dampedPtrX = 0;
    let dampedPtrY = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const handlePointerMove = (e) => {
      if (prefersReducedMotion || pausedRef.current) return;
      pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const handleResize = () => {
      const sz = getViewSize();
      camera.fov = isPortrait() ? 43 : 34;
      camera.aspect = sz.w / sz.h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(sz.w, sz.h);
    };

    const handleContextLost = (e) => {
      e.preventDefault();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) return;
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const targetProgress = THREE.MathUtils.clamp(scrollProgressRef.current || 0, 0, 1);
      dampedProgress = prefersReducedMotion
        ? targetProgress
        : THREE.MathUtils.damp(dampedProgress, targetProgress, 4.5, dt);

      const p = dampedProgress;
      const isPausedOrReduced = prefersReducedMotion || pausedRef.current;

      if (!isPausedOrReduced) {
        elapsed += dt;
        dampedPtrX = THREE.MathUtils.damp(dampedPtrX, pointerX, 4.0, dt);
        dampedPtrY = THREE.MathUtils.damp(dampedPtrY, pointerY, 4.0, dt);
      }

      // 1. Sky, Fog & Golden-Hour Lighting Transition
      const goldenBlend = smoothstep(0.58, 0.85, p);
      skyUniforms.uTopColor.value.lerpColors(morningTop, goldenTop, goldenBlend);
      skyUniforms.uHorizonColor.value.lerpColors(morningHorizon, goldenHorizon, goldenBlend);
      skyUniforms.uSunColor.value.lerpColors(morningLightCol, goldenLightCol, goldenBlend);
      keyLight.color.lerpColors(morningLightCol, goldenLightCol, goldenBlend);
      fog.color.lerpColors(fogColorMorning, fogColorGolden, goldenBlend);

      // 2. Stage 0 Living Sprouting Seed (0.00 - 0.22)
      const seedFadeOut = 1 - smoothstep(0.14, 0.22, p);
      livingSeedGroup.visible = seedFadeOut > 0.02;
      livingSeedGroup.scale.setScalar(Math.max(0.001, seedFadeOut));

      // 3. Hero Plant & Neighbor Field Rows (0.10 - 0.50 growth, 0.85 - 0.96 retreat)
      const growIn = smoothstep(0.1, 0.5, p);
      const retreatOut = 1 - smoothstep(0.85, 0.96, p);
      const plantScale = growIn * retreatOut;
      heroPlantGroup.visible = plantScale > 0.02;
      heroPlantGroup.scale.setScalar(Math.max(0.001, plantScale));

      const neighborScale = smoothstep(0.12, 0.48, p) * retreatOut;
      fieldRowsGroup.visible = neighborScale > 0.02;
      neighborPlants.forEach((np) => np.scale.setScalar(Math.max(0.001, neighborScale)));

      // 4. Subsurface Taproot & Rhizobium Nodules (p > 0.13)
      const rootScale = smoothstep(0.13, 0.36, p) * (1 - smoothstep(0.88, 0.98, p));
      rootGroup.visible = rootScale > 0.02;
      rootGroup.scale.setScalar(Math.max(0.001, rootScale));

      // 5. Blossoms & Clinical XAI Attention (0.46 - 0.74, pulse on 0.50 - 0.68)
      const blossomScale = smoothstep(0.46, 0.54, p) * (1 - smoothstep(0.68, 0.74, p));
      blossoms.forEach((fl) => {
        fl.visible = blossomScale > 0.03;
        fl.scale.setScalar(Math.max(0.001, blossomScale));
      });

      const xaiEnvelope = smoothstep(0.48, 0.53, p) * (1 - smoothstep(0.66, 0.73, p));
      const xaiPulse = isPausedOrReduced
        ? 0.82
        : 0.65 + 0.35 * Math.sin(elapsed * 2.6);
      const xaiAmt = xaiEnvelope * xaiPulse;
      inspectedBranchLeafMat.emissive.lerpColors(blackColor, xaiCrimson, xaiAmt * 0.78);
      inspectedBranchLeafMat.emissiveIntensity = xaiAmt * 0.92;

      // 6. Golden-Hour Foliage & Pods (0.62 - 0.88)
      const harvestWarmth = smoothstep(0.62, 0.86, p);
      heroLeafMat.color.lerpColors(healthyLeafTint, harvestLeafTint, harvestWarmth);
      inspectedBranchLeafMat.color.lerpColors(healthyLeafTint, harvestLeafTint, harvestWarmth);

      const podScale = smoothstep(0.62, 0.75, p) * (1 - smoothstep(0.88, 0.95, p));
      podMat.color.lerpColors(podSage, podStraw, smoothstep(0.66, 0.84, p));
      pods.forEach((pm) => {
        pm.visible = podScale > 0.03;
        pm.scale.setScalar(Math.max(0.001, podScale));
      });

      const seedHarvestScale = smoothstep(0.68, 0.82, p) * (1 - smoothstep(0.9, 0.97, p));
      harvestedSeedsGroup.visible = seedHarvestScale > 0.02;
      harvestedSeedsGroup.scale.setScalar(Math.max(0.001, seedHarvestScale));

      // 7. Post-Harvest Mulch & Sorghum Rotation (0.84 - 1.00)
      const mulchScale = smoothstep(0.84, 0.95, p);
      mulchGroup.visible = mulchScale > 0.02;
      mulchGroup.scale.set(1, Math.max(0.001, mulchScale), 1);

      const sorghumScale = smoothstep(0.87, 0.98, p);
      sorghumGroup.visible = sorghumScale > 0.02;
      sorghumGroup.scale.setScalar(Math.max(0.001, sorghumScale));

      // 8. Gentle Anchored Branch Breeze Sway & Pollen Motes
      if (!isPausedOrReduced) {
        heroBranches.forEach((b) => {
          const sway =
            Math.sin(elapsed * 1.45 + b.phase) * 0.028 +
            Math.cos(elapsed * 2.3 + b.phase * 1.4) * 0.012;
          b.pivot.rotation.z = b.baseRotZ + sway;
          b.pivot.rotation.x = sway * 0.65;
        });

        const posAttr = moteGeom.attributes.position;
        for (let i = 0; i < moteCount; i += 1) {
          const ph = moteSeeds[i * 3];
          const spd = moteSeeds[i * 3 + 1];
          const bx = moteSeeds[i * 3 + 2];
          posAttr.setX(i, bx + Math.sin(elapsed * 0.35 * spd + ph) * 0.22);
          let ny = posAttr.getY(i) + dt * 0.028 * spd;
          if (ny > 1.75) ny = 0.16;
          posAttr.setY(i, ny);
        }
        posAttr.needsUpdate = true;
      }

      // 9. Piecewise Smooth Camera Choreography (6 Keyframes + Pointer Parallax)
      const scaled = p * (CAMERA_KEYFRAMES.length - 1);
      const idx0 = Math.min(CAMERA_KEYFRAMES.length - 2, Math.floor(scaled));
      const idx1 = idx0 + 1;
      const frac = smoothstep(0, 1, scaled - idx0);

      aPos.set(...CAMERA_KEYFRAMES[idx0].pos);
      bPos.set(...CAMERA_KEYFRAMES[idx1].pos);
      camPosVec.lerpVectors(aPos, bPos, frac);

      aLook.set(...CAMERA_KEYFRAMES[idx0].look);
      bLook.set(...CAMERA_KEYFRAMES[idx1].look);
      camLookVec.lerpVectors(aLook, bLook, frac);

      if (!isPausedOrReduced) {
        camPosVec.x += dampedPtrX * 0.085;
        camPosVec.y -= dampedPtrY * 0.045;
      }

      if (inline) {
        rootGroup.visible = showRootsRef.current && p > 0.08;
        const rel = camPosVec.clone().sub(camLookVec);
        const yaw = orbitYawRef.current;
        if (yaw !== 0) {
          rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        }
        rel.multiplyScalar(1 / Math.max(0.5, Math.min(1.8, zoomScaleRef.current)));
        camPosVec.copy(camLookVec).add(rel);
      }

      camera.position.copy(camPosVec);
      camera.lookAt(camLookVec);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer?.domElement?.removeEventListener('webglcontextlost', handleContextLost, false);

      // Thorough Three.js GPU resource disposal on unmount (Strict Scope Lock)
      scene.traverse((obj) => {
        if (obj.geometry) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            ['map', 'bumpMap', 'roughnessMap', 'alphaMap', 'emissiveMap'].forEach((prop) => {
              if (m[prop] && typeof m[prop].dispose === 'function') {
                m[prop].dispose();
              }
            });
            m.dispose();
          });
        }
      });

      if (envRT) envRT.dispose();
      if (pmrem) pmrem.dispose();
      if (roomEnv && typeof roomEnv.dispose === 'function') roomEnv.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement && renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, [scrollProgressRef, onWebGLUnavailable, inline]);

  if (inline) {
    return (
      <div
        ref={mountRef}
        style={{ width: '100%', height: '100%', position: 'relative' }}
        aria-hidden="true"
      />
    );
  }

  return <div ref={mountRef} className="pub-webgl-stage" aria-hidden="true" />;
}

export default ScrollCropBackground;
