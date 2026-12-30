import { useEffect, useMemo, useRef } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeLayerZ, LAYERS, smoothstep } from './layersConfig';
import { sceneRef, syncActiveStage } from '../state/sceneStore';

const ROCKING_CHAIR_URL = '/models/rocking_chair/Rockingchair_01_1k.gltf';
const TV_MODEL_URL = '/models/tv/Television_01_1k.gltf';
useGLTF.preload(ROCKING_CHAIR_URL);
useGLTF.preload(TV_MODEL_URL);

const CRT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CRT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    // Rounded CRT bezel SDF vignette mask so edges dissolve cleanly inside the curved TV cutout
    vec2 centered = vUv * 2.0 - 1.0;
    vec2 b = vec2(0.76, 0.74);
    vec2 q = abs(centered) - b;
    float sdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.18;
    float mask = 1.0 - smoothstep(-0.08, 0.02, sdf);

    // Fine animated phosphor static noise
    float n = hash(floor(vUv * vec2(160.0, 120.0)) + floor(uTime * 24.0) * 1.37);
    float staticBand = mix(0.62, 1.0, n);

    // Subtle horizontal scanlines + slow rolling sync band
    float scan = 0.82 + 0.18 * sin(vUv.y * 210.0);
    float syncY = fract(-uTime * 0.18);
    float syncBand = 0.18 * exp(-pow((vUv.y - syncY) * 9.0, 2.0));

    // Inner tube curvature vignette
    float glowFalloff = 1.0 - smoothstep(0.2, 1.25, length(centered));
    float lum = (staticBand * scan + syncBand) * (0.58 + 0.42 * glowFalloff);

    vec3 deepCyan = vec3(0.369, 0.529, 0.600);  // #5e8799
    vec3 paleIce = vec3(0.800, 0.910, 0.949);   // #cce8f2
    vec3 color = mix(deepCyan, paleIce, smoothstep(0.35, 1.05, lum)) * (0.95 + 0.25 * lum);

    gl_FragColor = vec4(color, mask * 0.94);
  }
`;

function createAshTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(240, 238, 232, 1)');
  grad.addColorStop(0.35, 'rgba(218, 214, 206, 0.7)');
  grad.addColorStop(0.7, 'rgba(180, 178, 172, 0.16)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const VOLUMETRIC_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VOLUMETRIC_FRAGMENT = /* glsl */ `
  uniform float uIntensity;
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    // Soft vertical attenuation from narrow source top (vUv.y = 1) to floor (0)
    float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float topBoost = pow(vUv.y, 1.35) * 0.65 + 0.35;

    // Soft Fresnel edge falloff so shaft feels like diffused cinema air, not a sharp cone
    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float edge = pow(ndv, 3.0);

    // Subtle atmospheric shimmer
    float haze = 0.9 + 0.1 * sin(vUv.y * 14.0 - uTime * 0.45) * cos(vUv.x * 8.0 + uTime * 0.25);

    float alpha = vertical * topBoost * edge * haze * uIntensity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function createPassGateGeometry(width: number, height: number, bracketSize: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const b = bracketSize;
  const verts: number[] = [
    // Subtle full perimeter pass boundary
    -hw, -hh, 0, hw, -hh, 0,
    hw, -hh, 0, hw, hh, 0,
    hw, hh, 0, -hw, hh, 0,
    -hw, hh, 0, -hw, -hh, 0,
    // Corner registration L-brackets (top-left, top-right, bottom-right, bottom-left)
    -hw - 0.04, hh + 0.04, 0, -hw + b, hh + 0.04, 0,
    -hw - 0.04, hh + 0.04, 0, -hw - 0.04, hh - b, 0,
    hw + 0.04, hh + 0.04, 0, hw - b, hh + 0.04, 0,
    hw + 0.04, hh + 0.04, 0, hw + 0.04, hh - b, 0,
    hw + 0.04, -hh - 0.04, 0, hw - b, -hh - 0.04, 0,
    hw + 0.04, -hh - 0.04, 0, hw + 0.04, -hh + b, 0,
    -hw - 0.04, -hh - 0.04, 0, -hw + b, -hh - 0.04, 0,
    -hw - 0.04, -hh - 0.04, 0, -hw - 0.04, -hh + b, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

function createAshParticles(
  count: number,
  spread: [number, number, number],
  yOffset: number
): {
  positions: Float32Array;
  baseY: Float32Array;
  offsetX: Float32Array;
  offsetY: Float32Array;
  speeds: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const baseY = new Float32Array(count);
  const offsetX = new Float32Array(count);
  const offsetY = new Float32Array(count);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const rx = Math.sin(i * 12.9898) * 43758.5453;
    const ry = Math.sin(i * 78.233) * 24634.6345;
    const rz = Math.sin(i * 45.164) * 19191.2134;
    const fx = rx - Math.floor(rx);
    const fy = ry - Math.floor(ry);
    const fz = rz - Math.floor(rz);

    const x = (fx - 0.5) * spread[0];
    const y = fy * spread[1] + yOffset;
    const z = (fz - 0.5) * spread[2];

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    baseY[i] = y;
    offsetX[i] = 0;
    offsetY[i] = 0;
    speeds[i] = 0.08 + (fx * 0.6 + fz * 0.4) * 0.14;
    phases[i] = fy * Math.PI * 2 + i * 0.13;
  }

  return { positions, baseY, offsetX, offsetY, speeds, phases };
}

export function SceneLayers() {
  const bgRef = useRef<THREE.Group>(null);
  const subjectRef = useRef<THREE.Group>(null);
  const fxRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.Group>(null);
  const fgRef = useRef<THREE.Group>(null);

  const rockerRef = useRef<THREE.Group>(null);
  const crtLightRef = useRef<THREE.PointLight>(null);

  const spotTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 0.35, 0.2);
    return obj;
  }, []);

  const ashMap = useMemo(() => createAshTexture(), []);
  useEffect(() => () => ashMap.dispose(), [ashMap]);

  // Real CC0 Poly Haven brick wall PBR maps
  const wallTextures = useTexture({
    map: '/textures/wall/brick_wall_001_diffuse_1k.jpg',
    normalMap: '/textures/wall/brick_wall_001_nor_gl_1k.jpg',
    roughnessMap: '/textures/wall/brick_wall_001_rough_1k.jpg',
  });

  // Real CC0 Poly Haven damaged concrete floor PBR maps
  const floorTextures = useTexture({
    map: '/textures/floor/concrete_floor_damaged_01_diff_1k.jpg',
    normalMap: '/textures/floor/concrete_floor_damaged_01_nor_gl_1k.jpg',
    roughnessMap: '/textures/floor/concrete_floor_damaged_01_rough_1k.jpg',
  });

  useEffect(() => {
    Object.values(wallTextures).forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(6.4, 2.8);
      tex.needsUpdate = true;
    });
    wallTextures.map.colorSpace = THREE.SRGBColorSpace;
  }, [wallTextures]);

  useEffect(() => {
    Object.values(floorTextures).forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3.2, 3.2);
      tex.needsUpdate = true;
    });
    floorTextures.map.colorSpace = THREE.SRGBColorSpace;
  }, [floorTextures]);

  // Real CC0 Poly Haven Rockingchair_01, graded to weathered monochrome ash-wood
  const { scene: rawRockerScene } = useGLTF(ROCKING_CHAIR_URL);
  const { rockerModel, clonedRockerMats } = useMemo(() => {
    const clone = rawRockerScene.clone(true);
    const mats: THREE.Material[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          const origList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const nextList = origList.map((m) => {
            const cloned = m.clone();
            if (cloned instanceof THREE.MeshStandardMaterial) {
              cloned.color.set('#929492');
              cloned.roughness = Math.max(cloned.roughness, 0.56);
              cloned.metalness = Math.min(cloned.metalness, 0.25);
            }
            mats.push(cloned);
            return cloned;
          });
          mesh.material = Array.isArray(mesh.material) ? nextList : nextList[0];
        }
      }
    });
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = size.y > 0.001 ? 1.12 / size.y : 1;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    return { rockerModel: clone, clonedRockerMats: mats };
  }, [rawRockerScene]);

  // Real CC0 Poly Haven Television_01 CRT on the floor beside the rocking chair
  const { scene: rawTvScene } = useGLTF(TV_MODEL_URL);
  const { tvModel, tvScreenPos, tvScreenSize, clonedTvMats } = useMemo(() => {
    const clone = rawTvScene.clone(true);
    const mats: THREE.Material[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          const origList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const nextList = origList.map((m) => {
            const cloned = m.clone();
            if (cloned instanceof THREE.MeshStandardMaterial) {
              cloned.color.set('#787c80');
              cloned.roughness = Math.max(cloned.roughness, 0.5);
              cloned.metalness = Math.min(cloned.metalness, 0.32);
            }
            mats.push(cloned);
            return cloned;
          });
          mesh.material = Array.isArray(mesh.material) ? nextList : nextList[0];
        }
      }
    });
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = size.y > 0.001 ? 0.44 / size.y : 1;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    const normSize = size.multiplyScalar(scale);
    // CRT glass sits up-left of center inside the +Z recessed bezel of Television_01
    const screenPos: [number, number, number] = [
      -normSize.x * 0.145,
      normSize.y * 0.545,
      normSize.z * 0.5 + 0.001,
    ];
    const screenSize: [number, number] = [normSize.x * 0.54, normSize.y * 0.63];
    return {
      tvModel: clone,
      tvScreenPos: screenPos,
      tvScreenSize: screenSize,
      clonedTvMats: mats,
    };
  }, [rawTvScene]);

  const crtScreenMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CRT_VERTEX,
        fragmentShader: CRT_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      clonedRockerMats.forEach((m) => m.dispose());
      clonedTvMats.forEach((m) => m.dispose());
      crtScreenMat.dispose();
    };
  }, [clonedRockerMats, clonedTvMats, crtScreenMat]);

  // Materials we can smoothly fade during solo inspection
  const bgWallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#5a5d60',
        map: wallTextures.map,
        normalMap: wallTextures.normalMap,
        normalScale: new THREE.Vector2(1.85, 1.85),
        roughnessMap: wallTextures.roughnessMap,
        roughness: 0.94,
        metalness: 0.03,
      }),
    [wallTextures]
  );

  const floorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#8c9196',
        map: floorTextures.map,
        normalMap: floorTextures.normalMap,
        normalScale: new THREE.Vector2(2.2, 2.2),
        roughnessMap: floorTextures.roughnessMap,
        roughness: 0.84,
        metalness: 0.08,
      }),
    [floorTextures]
  );

  const groundCatcherMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0e0f10',
        roughness: 0.95,
        metalness: 0.02,
      }),
    []
  );

  const volumetricMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_VERTEX,
        fragmentShader: VOLUMETRIC_FRAGMENT,
        uniforms: {
          uIntensity: { value: 0.15 },
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#dce6e2') },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const coreVolumetricMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_VERTEX,
        fragmentShader: VOLUMETRIC_FRAGMENT,
        uniforms: {
          uIntensity: { value: 0.07 },
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#eef4f1') },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const ashData = useMemo(() => createAshParticles(180, [8.6, 5.0, 3.6], -0.2), []);
  const ashGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(ashData.positions, 3));
    return geo;
  }, [ashData]);

  const ashMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: ashMap,
        size: 0.068,
        color: '#d8d4cb',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [ashMap]
  );

  const fgAshData = useMemo(() => createAshParticles(36, [6.6, 4.4, 1.4], -0.1), []);
  const fgAshGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fgAshData.positions, 3));
    return geo;
  }, [fgAshData]);

  const fgAshMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: ashMap,
        size: 0.21,
        color: '#ccc8bf',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [ashMap]
  );

  const gateGeoBg = useMemo(() => createPassGateGeometry(5.6, 2.34, 0.34), []);
  const gateGeoSub = useMemo(() => createPassGateGeometry(3.4, 1.42, 0.24), []);
  const gateGeoFx = useMemo(() => createPassGateGeometry(4.2, 1.76, 0.28), []);
  const gateGeoLight = useMemo(() => createPassGateGeometry(3.8, 1.6, 0.26), []);

  const gateMatBg = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#c8d6dc', transparent: true, opacity: 0, depthWrite: false }),
    []
  );
  const gateMatSub = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#d8e6ec', transparent: true, opacity: 0, depthWrite: false }),
    []
  );
  const gateMatFx = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#d2d8da', transparent: true, opacity: 0, depthWrite: false }),
    []
  );
  const gateMatLight = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#e6eff2', transparent: true, opacity: 0, depthWrite: false }),
    []
  );

  useEffect(() => {
    return () => {
      bgWallMat.dispose();
      floorMat.dispose();
      groundCatcherMat.dispose();
      volumetricMat.dispose();
      coreVolumetricMat.dispose();
      ashGeo.dispose();
      ashMat.dispose();
      fgAshGeo.dispose();
      fgAshMat.dispose();
      gateGeoBg.dispose();
      gateGeoSub.dispose();
      gateGeoFx.dispose();
      gateGeoLight.dispose();
      gateMatBg.dispose();
      gateMatSub.dispose();
      gateMatFx.dispose();
      gateMatLight.dispose();
    };
  }, [
    bgWallMat,
    floorMat,
    groundCatcherMat,
    volumetricMat,
    coreVolumetricMat,
    ashGeo,
    ashMat,
    fgAshGeo,
    fgAshMat,
    gateGeoBg,
    gateGeoSub,
    gateGeoFx,
    gateGeoLight,
    gateMatBg,
    gateMatSub,
    gateMatFx,
    gateMatLight,
  ]);

  // Ref for layer lights to smoothly adjust during soloing / plate focus
  const wallLightRef = useRef<THREE.PointLight>(null);
  const spotLightRef = useRef<THREE.SpotLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    // Smooth global progress with heavy cinematic inertia
    const prev = sceneRef.smoothProgress;
    const lerpAlpha = 1 - Math.exp(-5.8 * dt);
    sceneRef.smoothProgress = prev + (sceneRef.targetProgress - prev) * lerpAlpha;
    sceneRef.velocity = (sceneRef.smoothProgress - prev) / Math.max(dt, 0.001);

    // Subtle recoil shake on slam (no white screen flash)
    const p = sceneRef.smoothProgress;
    if (sceneRef.wasBelowSlam && p >= 0.92) {
      sceneRef.shake = 0.75;
      sceneRef.wasBelowSlam = false;
    } else if (p < 0.85) {
      sceneRef.wasBelowSlam = true;
    }
    sceneRef.shake = Math.max(0, sceneRef.shake - dt * 5.2);

    // Sync discrete stage only (zero React re-renders during smooth scroll)
    syncActiveStage(p);

    // Compute per-layer target Z from sequential scroll tour
    const groups = [bgRef.current, subjectRef.current, fxRef.current, lightRef.current, fgRef.current];
    LAYERS.forEach((cfg, idx) => {
      const grp = groups[idx];
      if (!grp) return;
      const targetZ = computeLayerZ(cfg.id, p);
      // Convert per-frame mass into frame-rate independent smoothing
      const damp = 1 - Math.exp(-cfg.mass * 60 * dt);
      grp.position.z += (targetZ - grp.position.z) * damp;
      sceneRef.layerZ[cfg.id] = grp.position.z;
    });

    // Subtle idle life for the hero subject + Frame 0 eerie rocking motion
    const tourWeight = p > 0.1 && p < 0.9 ? 1 : 0;
    if (subjectRef.current) {
      subjectRef.current.rotation.y = Math.sin(t * 0.25) * 0.015 + tourWeight * 0.04;
    }
    if (rockerRef.current) {
      rockerRef.current.rotation.x = Math.sin(t * 0.85) * 0.018;
    }

    // Wind-blown horizontal ash drift with gentle cursor repulsion
    const velBoost = Math.min(Math.abs(sceneRef.velocity) * 0.5, 0.65);
    const cursorX = sceneRef.pointer.x * 3.4;
    const cursorY = sceneRef.pointer.y * 1.9 + 1.15;
    const repelRadius = 1.35;
    const dampBack = Math.exp(-3.2 * dt);

    const updateWindParticles = (
      geo: THREE.BufferGeometry,
      data: typeof ashData,
      wrapHalfX: number,
      speedMult: number,
      waveAmp: number
    ) => {
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < data.speeds.length; i++) {
        // Recover underlying wind-stream X by removing previous frame's offset
        let streamX = arr[i * 3] - data.offsetX[i];
        streamX += (data.speeds[i] * speedMult + velBoost * 0.9) * dt;
        if (streamX > wrapHalfX) streamX = -wrapHalfX;

        const streamY = data.baseY[i] + Math.sin(t * 0.8 + data.phases[i]) * waveAmp;

        // Smoothly damp previous cursor offset back to zero
        data.offsetX[i] *= dampBack;
        data.offsetY[i] *= dampBack;

        // Push gently away from pointer in world-plane space
        const px = streamX + data.offsetX[i];
        const py = streamY + data.offsetY[i];
        const dx = px - cursorX;
        const dy = py - cursorY;
        const distSq = dx * dx + dy * dy;
        if (distSq < repelRadius * repelRadius && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = (1 - dist / repelRadius) * 2.6 * dt;
          data.offsetX[i] += (dx / dist) * push;
          data.offsetY[i] += (dy / dist) * push;
        }

        arr[i * 3] = streamX + data.offsetX[i];
        arr[i * 3 + 1] = streamY + data.offsetY[i];
      }
      attr.needsUpdate = true;
    };

    updateWindParticles(ashGeo, ashData, 4.6, 2.2, 0.14);
    updateWindParticles(fgAshGeo, fgAshData, 4.0, 2.9, 0.18);

    // Animate CRT static shader + subtle analog CRT hum pulse (not harsh flashing)
    crtScreenMat.uniforms.uTime.value = t;
    if (crtLightRef.current) {
      crtLightRef.current.intensity = 2.5 + 0.25 * Math.sin(t * 6.3) * Math.cos(t * 2.7);
    }

    // Update volumetric shader time (steady beam, zero flicker)
    volumetricMat.uniforms.uTime.value = t;
    coreVolumetricMat.uniforms.uTime.value = t;

    // Stage-focused dynamic lighting envelopes
    const chairFocus = smoothstep(0.14, 0.21, p) * (1 - smoothstep(0.32, 0.38, p));
    const bgFocus = smoothstep(0.35, 0.41, p) * (1 - smoothstep(0.51, 0.57, p));
    const lightFocus = smoothstep(0.55, 0.60, p) * (1 - smoothstep(0.70, 0.76, p));
    const fxFocus = smoothstep(0.73, 0.78, p) * (1 - smoothstep(0.86, 0.91, p));

    // Smooth stage-focused transitions
    const fadeSpeed = 1 - Math.exp(-9 * dt);
    const targetAshOp = 0.65 + fxFocus * 0.31;
    ashMat.opacity += (targetAshOp - ashMat.opacity) * fadeSpeed;
    const targetVol = 0.15 + lightFocus * 0.25;
    volumetricMat.uniforms.uIntensity.value +=
      (targetVol - volumetricMat.uniforms.uIntensity.value) * fadeSpeed;
    const targetCoreVol = 0.07 + lightFocus * 0.21;
    coreVolumetricMat.uniforms.uIntensity.value +=
      (targetCoreVol - coreVolumetricMat.uniforms.uIntensity.value) * fadeSpeed;
    const targetFgAshOp = 0.34 + fxFocus * 0.34;
    fgAshMat.opacity += (targetFgAshOp - fgAshMat.opacity) * fadeSpeed;

    // Mid-scroll 3D VFX pass-gate brackets (strictly invisible at 0% and 100%)
    const gateEnv = smoothstep(0.11, 0.18, p) * (1 - smoothstep(0.86, 0.91, p));
    const gateBase = 0.13;
    const gateBoost = 0.23; // 0.13 + 0.23 = 0.36 on focused pass
    gateMatBg.opacity = gateEnv * (gateBase + bgFocus * gateBoost);
    gateMatSub.opacity = gateEnv * (gateBase + chairFocus * gateBoost);
    gateMatLight.opacity = gateEnv * (gateBase + lightFocus * gateBoost);
    gateMatFx.opacity = gateEnv * (gateBase + fxFocus * gateBoost);

    // Keep spotlight target locked directly onto the chair's live Z position
    spotTarget.position.z = sceneRef.layerZ[2];

    if (wallLightRef.current) {
      // Keep brick wall eerily illuminated; boost strongly on Background focus
      const targetWall = 3.2 - chairFocus * 0.9 + bgFocus * 5.0;
      wallLightRef.current.intensity += (targetWall - wallLightRef.current.intensity) * fadeSpeed;
    }
    if (spotLightRef.current) {
      const targetSpot = 44 + chairFocus * 38 + lightFocus * 28;
      spotLightRef.current.intensity += (targetSpot - spotLightRef.current.intensity) * fadeSpeed;
    }
    if (rimLightRef.current) {
      const targetRim = 1.8 + chairFocus * 1.6;
      rimLightRef.current.intensity += (targetRim - rimLightRef.current.intensity) * fadeSpeed;
      // Codrops-inspired pointer-reactive rim sheen across the chair & damp wall
      const rx = -3.2 + sceneRef.pointer.x * 2.4;
      const ry = 2.6 + sceneRef.pointer.y * 0.9;
      rimLightRef.current.position.x += (rx - rimLightRef.current.position.x) * (1 - Math.exp(-4.5 * dt));
      rimLightRef.current.position.y += (ry - rimLightRef.current.position.y) * (1 - Math.exp(-4.5 * dt));
    }
  });

  return (
    <group name="LOAF_ROOT">
      {/* Single cheap hemisphere fill for subtle top/bottom studio bounce (0 extra passes) */}
      <hemisphereLight args={['#3b4a58', '#08090a', 0.48]} />
      <ambientLight intensity={0.1} color="#8693a1" />

      {/* Fixed continuous dark floor shadow-catcher so floor never slices off when L01 moves back */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 3.0]} receiveShadow material={groundCatcherMat}>
        <planeGeometry args={[30, 30]} />
      </mesh>

      {/* L01_BG: Cold damp brick wall + wide continuous concrete floor */}
      <group ref={bgRef} name="L01_BG">
        <pointLight ref={wallLightRef} position={[0, 1.85, 0.85]} intensity={3.2} distance={13} decay={1.5} color="#aab6b4" />
        <mesh position={[0, 3.4, -1.65]} receiveShadow material={bgWallMat}>
          <planeGeometry args={[38, 12]} />
        </mesh>
        {/* Subtle stone ledge skirting at base of wall */}
        <mesh position={[0, 0.08, -1.52]} receiveShadow material={floorMat}>
          <boxGeometry args={[38, 0.16, 0.24]} />
        </mesh>
        {/* Wide concrete floor slab */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4.5]} receiveShadow material={floorMat}>
          <planeGeometry args={[28, 28]} />
        </mesh>
        {/* Mid-scroll VFX pass-gate frame */}
        <lineSegments position={[0, 1.45, -1.55]} geometry={gateGeoBg} material={gateMatBg} />
      </group>

      {/* L02_SUBJECT: CC0 Rockingchair_01 + glowing Television_01 CRT on the floor */}
      <group ref={subjectRef} name="L02_SUBJECT" position={[0, 0, 0]}>
        <group ref={rockerRef} position={[-0.28, 0, 0]} rotation={[0, 0.34, 0]}>
          <primitive object={rockerModel} />
        </group>

        <group position={[0.54, 0, 0.24]} rotation={[0, -0.42, 0]}>
          <primitive object={tvModel} />
          <mesh position={tvScreenPos} material={crtScreenMat}>
            <planeGeometry args={tvScreenSize} />
          </mesh>
          <pointLight
            ref={crtLightRef}
            position={[tvScreenPos[0], tvScreenPos[1], tvScreenPos[2] + 0.18]}
            color="#7fb4c9"
            intensity={2.6}
            distance={2.9}
            decay={2.0}
          />
        </group>
        {/* Mid-scroll VFX pass-gate frame */}
        <lineSegments position={[0.05, 0.72, 0.12]} geometry={gateGeoSub} material={gateMatSub} />
      </group>

      {/* L03_FX: Wind-blown fallout ash shifted closer toward camera */}
      <group ref={fxRef} name="L03_FX" position={[0, 0, 0.8]}>
        <points geometry={ashGeo} material={ashMat} />
        {/* Mid-scroll VFX pass-gate frame */}
        <lineSegments position={[0, 1.15, 0.0]} geometry={gateGeoFx} material={gateMatFx} />
      </group>

      {/* L04_LIGHT: Overhead key spotlight, rim light, and volumetric haze cone */}
      <group ref={lightRef} name="L04_LIGHT">
        <primitive object={spotTarget} />
        <spotLight
          ref={spotLightRef}
          position={[0.35, 4.75, 1.35]}
          target={spotTarget}
          intensity={44}
          angle={0.56}
          penumbra={0.92}
          decay={1.5}
          distance={18}
          color="#dde6e2"
          castShadow
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
          shadow-bias={-0.0004}
          shadow-radius={3}
        />
        {/* Sculpted cold slate rim/key light carving every chair contour */}
        <directionalLight ref={rimLightRef} position={[-3.2, 2.6, 1.2]} intensity={1.8} color="#b8cde0" />
        {/* Overhead lamp housing + glowing downward lens disk */}
        <mesh position={[0.06, 4.55, 0.18]}>
          <cylinderGeometry args={[0.14, 0.26, 0.12, 16]} />
          <meshBasicMaterial color="#1d2022" />
        </mesh>
        <mesh position={[0.06, 4.48, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.21, 20]} />
          <meshBasicMaterial color="#f4f7f5" />
        </mesh>
        {/* Outer wide-top diffused volumetric haze shaft */}
        <mesh position={[0.06, 2.15, 0.18]} material={volumetricMat}>
          <cylinderGeometry args={[0.55, 3.1, 5.4, 32, 1, true]} />
        </mesh>
        {/* Tighter inner core Fresnel beam descending directly from the lens */}
        <mesh position={[0.06, 1.95, 0.18]} material={coreVolumetricMat}>
          <cylinderGeometry args={[0.16, 1.35, 5.2, 24, 1, true]} />
        </mesh>
        {/* Mid-scroll VFX pass-gate frame */}
        <lineSegments position={[0.06, 1.38, 0.18]} geometry={gateGeoLight} material={gateMatLight} />
      </group>

      {/* L05_FG: Large near-camera out-of-focus wind-blown ash */}
      <group ref={fgRef} name="L05_FG" position={[0, 0, 2.8]}>
        <points geometry={fgAshGeo} material={fgAshMat} />
      </group>
    </group>
  );
}
