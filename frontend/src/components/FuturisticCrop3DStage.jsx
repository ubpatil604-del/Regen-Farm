import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Real-time Three.js 3D Bengal Gram (Cicer arietinum) Growth Stage Digital Twin.
 * Supports 360° drag orbit, wheel/button zoom, auto-orbit, X-ray soil transparency,
 * glowing holographic base ring, ambient particles, and 9 distinct botanical stages.
 */
export default function FuturisticCrop3DStage({
  stageIndex = 0,
  autoRotate = true,
  xraySoil = false,
  zoomFactor = 1.0,
  resetNonce = 0,
  onWebGLFailed,
}) {
  const hostRef = useRef(null);
  const stateRef = useRef({
    stageIndex,
    autoRotate,
    xraySoil,
    zoomFactor,
    rotY: 0.45,
    rotX: 0.24,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });
  const rebuildRef = useRef(null);

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    stateRef.current.xraySoil = xraySoil;
  }, [xraySoil]);

  useEffect(() => {
    stateRef.current.zoomFactor = zoomFactor;
  }, [zoomFactor]);

  useEffect(() => {
    stateRef.current.rotY = 0.45;
    stateRef.current.rotX = 0.24;
  }, [resetNonce]);

  useEffect(() => {
    stateRef.current.stageIndex = stageIndex;
    if (typeof rebuildRef.current === 'function') {
      rebuildRef.current(stageIndex);
    }
  }, [stageIndex]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      if (onWebGLFailed) onWebGLFailed();
      return undefined;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 320);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(0, 1.85, 6.2);

    // Cinematic 3-point lighting
    const hemi = new THREE.HemisphereLight(0xd9f9e6, 0x1b2e22, 1.1);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6dd, 2.1);
    keyLight.position.set(4, 7, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 1.35);
    rimLight.position.set(-4.5, 3.2, -4);
    scene.add(rimLight);

    const rootGlow = new THREE.PointLight(0xf472b6, 0.85, 4.5);
    rootGlow.position.set(0, -1.0, 0.8);
    scene.add(rootGlow);

    // Master world group rotated by pointer
    const world = new THREE.Group();
    scene.add(world);

    // Holographic pedestal ring & subtle grid
    const holoGrid = new THREE.GridHelper(6.6, 16, 0x34d399, 0x134e35);
    holoGrid.position.y = -2.02;
    const gridMats = Array.isArray(holoGrid.material) ? holoGrid.material : [holoGrid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
    });
    world.add(holoGrid);

    const ringGeo = new THREE.RingGeometry(1.78, 1.9, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = -1.98;
    world.add(baseRing);

    const outerPulseRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.16, 64),
      new THREE.MeshBasicMaterial({
        color: 0xf2b84b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
      })
    );
    outerPulseRing.rotation.x = -Math.PI / 2;
    outerPulseRing.position.y = -1.97;
    world.add(outerPulseRing);

    // 3D Cutaway Cylindrical Soil Pedestal (3 strata layers)
    const soilGroup = new THREE.Group();
    const topsoilMat = new THREE.MeshStandardMaterial({
      color: 0x3b2a1d,
      roughness: 0.92,
      metalness: 0.04,
      transparent: true,
      opacity: 0.94,
    });
    const subsoilMat = new THREE.MeshStandardMaterial({
      color: 0x523925,
      roughness: 0.95,
      metalness: 0.03,
      transparent: true,
      opacity: 0.92,
    });
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0x2c221b,
      roughness: 0.98,
      metalness: 0.05,
      transparent: true,
      opacity: 0.95,
    });

    const topsoil = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.58, 0.55, 48), topsoilMat);
    topsoil.position.y = -0.28;
    topsoil.receiveShadow = true;
    soilGroup.add(topsoil);

    const subsoil = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.5, 0.72, 48), subsoilMat);
    subsoil.position.y = -0.92;
    soilGroup.add(subsoil);

    const clay = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.4, 0.62, 48), clayMat);
    clay.position.y = -1.6;
    soilGroup.add(clay);

    // Glowing soil surface rim
    const surfaceRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.62, 0.022, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.65 })
    );
    surfaceRim.rotation.x = Math.PI / 2;
    surfaceRim.position.y = -0.01;
    soilGroup.add(surfaceRim);

    world.add(soilGroup);

    // Ambient floating bio-particles (pollen / moisture motes)
    const pCount = 70;
    const pPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 2.4;
      pPositions[i * 3] = Math.cos(a) * r;
      pPositions[i * 3 + 1] = -1.6 + Math.random() * 4.4;
      pPositions[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa7f3d0,
      size: 0.055,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(pGeo, pMat);
    world.add(particles);

    // Dynamic plant + root container
    const plantGroup = new THREE.Group();
    world.add(plantGroup);

    function clearGroup(grp) {
      while (grp.children.length > 0) {
        const obj = grp.children[0];
        grp.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
        if (obj.children && obj.children.length) clearGroup(obj);
      }
    }

    function addCompoundLeaf(parent, origin, dir, leafletCount, leafColor, scale = 1.0) {
      const leafMat = new THREE.MeshStandardMaterial({
        color: leafColor,
        roughness: 0.58,
        metalness: 0.04,
      });
      const petioleMat = new THREE.MeshStandardMaterial({ color: 0x3b8c52, roughness: 0.7 });
      const group = new THREE.Group();
      group.position.copy(origin);
      group.lookAt(origin.clone().add(dir));

      const length = (0.34 + leafletCount * 0.06) * scale;
      const petiole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011 * scale, 0.016 * scale, length, 6),
        petioleMat
      );
      petiole.rotation.x = Math.PI / 2;
      petiole.position.z = length * 0.5;
      group.add(petiole);

      const pairs = Math.max(2, Math.floor(leafletCount / 2));
      for (let i = 0; i < pairs; i += 1) {
        const z = ((i + 0.7) / (pairs + 0.6)) * length;
        [-1, 1].forEach((side) => {
          const lf = new THREE.Mesh(new THREE.SphereGeometry(0.065 * scale, 10, 8), leafMat);
          lf.scale.set(0.75, 0.24, 1.35);
          lf.position.set(side * 0.08 * scale, 0.01 * scale, z);
          lf.rotation.y = side * 0.75;
          group.add(lf);
        });
      }
      // Terminal leaflet
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.068 * scale, 10, 8), leafMat);
      tip.scale.set(0.75, 0.24, 1.35);
      tip.position.set(0, 0.012 * scale, length + 0.03 * scale);
      group.add(tip);

      parent.add(group);
    }

    function addRoots(parent, depthFactor, showNodules) {
      const rootMat = new THREE.MeshStandardMaterial({
        color: 0xe6d5b8,
        roughness: 0.72,
        emissive: 0x3b2a14,
        emissiveIntensity: 0.2,
      });
      const noduleMat = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xec4899,
        emissiveIntensity: 0.85,
        roughness: 0.35,
      });

      const tapPts = [
        new THREE.Vector3(0, -0.02, 0),
        new THREE.Vector3(0.04, -0.35 * depthFactor, 0.02),
        new THREE.Vector3(-0.05, -0.82 * depthFactor, -0.03),
        new THREE.Vector3(0.02, -1.32 * depthFactor, 0.04),
        new THREE.Vector3(0, -1.68 * depthFactor, 0),
      ];
      const tapCurve = new THREE.CatmullRomCurve3(tapPts);
      const tapMesh = new THREE.Mesh(
        new THREE.TubeGeometry(tapCurve, 24, 0.032 * Math.max(0.65, depthFactor), 8, false),
        rootMat
      );
      parent.add(tapMesh);

      const branchCount = Math.floor(3 + depthFactor * 7);
      for (let i = 0; i < branchCount; i += 1) {
        const angle = (i / branchCount) * Math.PI * 2 + i * 0.45;
        const startY = -0.18 - (i / branchCount) * (1.2 * depthFactor);
        const reach = (0.35 + (1 - i / branchCount) * 0.65) * depthFactor;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, startY, 0),
          new THREE.Vector3(Math.cos(angle) * reach * 0.55, startY - 0.14, Math.sin(angle) * reach * 0.55),
          new THREE.Vector3(Math.cos(angle) * reach, startY - 0.34, Math.sin(angle) * reach),
        ]);
        parent.add(
          new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.015, 6, false), rootMat)
        );
        if (showNodules && i % 2 === 0) {
          const nod = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), noduleMat);
          nod.position.set(
            Math.cos(angle) * reach * 0.48,
            startY - 0.12,
            Math.sin(angle) * reach * 0.48
          );
          parent.add(nod);
        }
      }
    }

    let stageAnimProgress = 1.0;

    function buildStage(idx) {
      clearGroup(plantGroup);
      stageAnimProgress = 0.0;

      const stage = Math.max(0, Math.min(8, Number(idx) || 0));
      const isMature = stage >= 7;
      const stemColor = isMature ? 0xc29c52 : stage === 8 ? 0x9a7a42 : 0x2f855a;
      const leafColor = stage === 7 ? 0xd9ad4e : stage >= 6 ? 0x6ca844 : 0x3ea362;
      const stemMat = new THREE.MeshStandardMaterial({ color: stemColor, roughness: 0.65 });

      // Stage 1: Seed Preparation & Sowing (crystal clear inside translucent soil)
      if (stage === 0) {
        const seedMat = new THREE.MeshStandardMaterial({
          color: 0xe6b566,
          emissive: 0xa16207,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        });
        const seed = new THREE.Mesh(new THREE.SphereGeometry(0.32, 28, 22), seedMat);
        seed.scale.set(1.18, 0.94, 1.0);
        seed.position.set(0, -0.32, 0);
        plantGroup.add(seed);

        // Glowing hydration ring around seed
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.024, 12, 56),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.set(0, -0.32, 0);
        plantGroup.add(halo);
        return;
      }

      // Stage 2: Germination & Emergence (bold visible seed + glowing root + tall curved shoot)
      if (stage === 1) {
        const brightRootMat = new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xd97706,
          emissiveIntensity: 0.35,
          roughness: 0.45,
        });
        const radicleCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.26, 0),
          new THREE.Vector3(0.08, -0.58, 0.04),
          new THREE.Vector3(-0.06, -0.98, -0.02),
          new THREE.Vector3(0.04, -1.32, 0.04),
        ]);
        plantGroup.add(
          new THREE.Mesh(new THREE.TubeGeometry(radicleCurve, 26, 0.055, 10, false), brightRootMat)
        );
        // Tiny side rootlets
        [-1, 1].forEach((side) => {
          const lat = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.04 * side, -0.62, 0),
            new THREE.Vector3(0.32 * side, -0.82, 0.06),
          ]);
          plantGroup.add(
            new THREE.Mesh(new THREE.TubeGeometry(lat, 12, 0.028, 8, false), brightRootMat)
          );
        });

        const seed = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 24, 20),
          new THREE.MeshStandardMaterial({
            color: 0xe6b566,
            emissive: 0x92400e,
            emissiveIntensity: 0.4,
            roughness: 0.38,
          })
        );
        seed.scale.set(1.15, 0.92, 0.98);
        seed.position.set(0, -0.26, 0);
        plantGroup.add(seed);

        const brightShootMat = new THREE.MeshStandardMaterial({
          color: 0x4ade80,
          emissive: 0x16a34a,
          emissiveIntensity: 0.45,
          roughness: 0.38,
        });
        const shootCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.2, 0),
          new THREE.Vector3(-0.02, 0.25, 0.02),
          new THREE.Vector3(0.06, 0.72, 0.0),
          new THREE.Vector3(0.28, 0.62, 0.06),
        ]);
        plantGroup.add(
          new THREE.Mesh(new THREE.TubeGeometry(shootCurve, 24, 0.052, 10, false), brightShootMat)
        );
        // Emerging cotyledon / first tiny leaflets
        addCompoundLeaf(
          plantGroup,
          new THREE.Vector3(0.18, 0.66, 0.04),
          new THREE.Vector3(0.6, 0.4, 0.1),
          4,
          0x4ade80,
          1.1
        );
        return;
      }

      // Stage 9: Post-Harvest & Soil Restoration
      if (stage === 8) {
        addRoots(plantGroup, 0.95, true);
        // Cut stubble + straw mulch pieces
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.28, 8), stemMat);
          stub.position.set(Math.cos(a) * 0.28, 0.12, Math.sin(a) * 0.28);
          stub.rotation.z = Math.cos(a) * 0.18;
          plantGroup.add(stub);
        }
        const mulchMat = new THREE.MeshStandardMaterial({ color: 0xd4a957, roughness: 0.9 });
        for (let i = 0; i < 36; i += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = 0.2 + Math.random() * 1.15;
          const straw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.032), mulchMat);
          straw.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
          straw.rotation.y = Math.random() * Math.PI;
          plantGroup.add(straw);
        }
        return;
      }

      // Stages 3..8: Progressive Branching Bengal Gram Plant
      const heightMap = { 2: 0.85, 3: 1.45, 4: 1.75, 5: 1.9, 6: 2.0, 7: 1.95 };
      const branchMap = { 2: 2, 3: 5, 4: 7, 5: 8, 6: 8, 7: 8 };
      const rootDepthMap = { 2: 0.55, 3: 0.78, 4: 0.92, 5: 0.98, 6: 1.0, 7: 0.95 };

      const H = heightMap[stage] || 1.5;
      const branches = branchMap[stage] || 5;
      addRoots(plantGroup, rootDepthMap[stage] || 0.8, stage >= 3);

      // Central stem
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.05, H * 0.45, -0.02),
        new THREE.Vector3(-0.04, H * 0.82, 0.03),
        new THREE.Vector3(0, H, 0),
      ]);
      plantGroup.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 20, 0.042, 8, false), stemMat));

      const flowerMat = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xdb2777,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      });
      const podColor = stage === 7 ? 0xd9a84e : stage === 6 ? 0x7db844 : 0x56ab52;
      const podMat = new THREE.MeshStandardMaterial({
        color: podColor,
        roughness: 0.48,
        emissive: stage === 7 ? 0x785012 : 0x123d1e,
        emissiveIntensity: 0.15,
      });

      for (let i = 0; i < branches; i += 1) {
        const t = 0.24 + (i / branches) * 0.68;
        const basePt = stemCurve.getPoint(t);
        const angle = i * 2.39996; // golden angle phyllotaxis
        const reach = (0.48 + (1 - t) * 0.38) * (stage === 2 ? 0.6 : 1.0);
        const tipPt = new THREE.Vector3(
          basePt.x + Math.cos(angle) * reach,
          basePt.y + 0.28 + (1 - t) * 0.18,
          basePt.z + Math.sin(angle) * reach
        );
        const bCurve = new THREE.CatmullRomCurve3([
          basePt,
          basePt.clone().lerp(tipPt, 0.5).add(new THREE.Vector3(0, 0.09, 0)),
          tipPt,
        ]);
        plantGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bCurve, 12, 0.022, 6, false), stemMat));

        const dir = tipPt.clone().sub(basePt).normalize();
        const leafScale = stage === 2 ? 0.8 : 1.0;
        addCompoundLeaf(plantGroup, bCurve.getPoint(0.55), dir.clone().add(new THREE.Vector3(0, 0.4, 0)), 8, leafColor, leafScale);
        addCompoundLeaf(plantGroup, tipPt, dir.clone().add(new THREE.Vector3(0, 0.25, 0)), 10, leafColor, leafScale * 0.92);

        // Stage 5: Flowering blossoms
        if (stage === 4 || stage === 5) {
          const flPos = bCurve.getPoint(0.75).add(new THREE.Vector3(0, 0.08, 0));
          const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.062, 0), flowerMat);
          flower.position.copy(flPos);
          plantGroup.add(flower);
        }

        // Stages 6..8: Developing / Plump / Mature Golden Pods
        if (stage >= 5) {
          const podCount = stage === 5 ? 1 : 2;
          const podScale = stage === 5 ? 0.78 : stage === 6 ? 1.08 : 1.02;
          for (let p = 0; p < podCount; p += 1) {
            const pPos = bCurve.getPoint(0.45 + p * 0.3).add(new THREE.Vector3(0, -0.09, 0));
            const pod = new THREE.Mesh(new THREE.SphereGeometry(0.088 * podScale, 12, 10), podMat);
            pod.scale.set(0.85, 1.35, 0.72);
            pod.position.copy(pPos);
            pod.rotation.z = Math.cos(angle) * 0.45;
            plantGroup.add(pod);
          }
        }
      }
    }

    rebuildRef.current = buildStage;
    buildStage(stateRef.current.stageIndex);

    // Pointer drag orbit & wheel zoom
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e) => {
      stateRef.current.dragging = true;
      stateRef.current.lastX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
      stateRef.current.lastY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
      dom.style.cursor = 'grabbing';
    };
    const onMove = (e) => {
      if (!stateRef.current.dragging) return;
      const x = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
      const y = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
      const dx = x - stateRef.current.lastX;
      const dy = y - stateRef.current.lastY;
      stateRef.current.lastX = x;
      stateRef.current.lastY = y;
      stateRef.current.rotY += dx * 0.009;
      stateRef.current.rotX = Math.max(-0.15, Math.min(0.85, stateRef.current.rotX + dy * 0.007));
    };
    const onUp = () => {
      stateRef.current.dragging = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const nw = Math.max(container.clientWidth, 300);
      const nh = Math.max(container.clientHeight, 320);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    function animate() {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (stateRef.current.autoRotate && !stateRef.current.dragging) {
        stateRef.current.rotY += 0.0038;
      }
      world.rotation.y += (stateRef.current.rotY - world.rotation.y) * 0.1;
      world.rotation.x += (stateRef.current.rotX - world.rotation.x) * 0.1;

      // Smooth zoom
      const targetZ = 6.2 / Math.max(0.65, Math.min(1.65, stateRef.current.zoomFactor));
      camera.position.z += (targetZ - camera.position.z) * 0.1;

      // Auto-reveal soil cross-section during Seed (0) & Germination (1) stages
      const autoRevealSoil = stateRef.current.stageIndex <= 1;
      const targetOpacity = stateRef.current.xraySoil ? 0.16 : autoRevealSoil ? 0.24 : 0.94;
      topsoilMat.opacity += (targetOpacity - topsoilMat.opacity) * 0.08;
      subsoilMat.opacity += (targetOpacity - subsoilMat.opacity) * 0.08;
      clayMat.opacity += (targetOpacity - clayMat.opacity) * 0.08;

      // Gentle breathing / wind sway + stage entry scale
      stageAnimProgress = Math.min(1, stageAnimProgress + 0.045);
      const ease = 1 - Math.pow(1 - stageAnimProgress, 3);
      plantGroup.scale.setScalar(0.3 + ease * 0.7);
      plantGroup.rotation.z = Math.sin(elapsed * 1.15) * 0.018;

      // Holographic ring pulse & floating particles
      outerPulseRing.scale.setScalar(1 + Math.sin(elapsed * 1.8) * 0.035);
      particles.rotation.y = elapsed * 0.06;
      particles.position.y = Math.sin(elapsed * 0.6) * 0.08;

      renderer.render(scene, camera);
    }
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      clearGroup(plantGroup);
      renderer.dispose();
      rebuildRef.current = null;
    };
  }, [onWebGLFailed]);

  return (
    <div
      ref={hostRef}
      style={{
        width: '100%',
        height: '100%',
        minHeight: 380,
      }}
    />
  );
}
