import { useEffect, useMemo, useRef } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { computeLayerZ, LAYERS, smoothstep } from './layersConfig';
import { sceneRef, syncActiveStage } from '../state/sceneStore';
import { Blanket, createFlakeTexture, FloorDecals, TvCable, WallDetails } from './details';

/** Yaw of the toppled TV: screen faces towards the chair side and the TV camera. */
const TV_YAW = -1.3;
/** Extra yaw applied to the rocking chair in the final frame so it faces the viewer. */
const CHAIR_TURN = -0.44;

const ROCKING_CHAIR_URL = '/models/rocking_chair/Rockingchair_01_1k.gltf';
const TV_MODEL_URL = '/models/tv/Television_01_1k.gltf';
useGLTF.preload(ROCKING_CHAIR_URL);
useGLTF.preload(TV_MODEL_URL);

const CRT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Match Television_01's bulged CRT glass curvature cleanly without clipping
    vec2 c = uv * 2.0 - 1.0;
    float curveZ = -0.011 * dot(c, c);
    vec3 displaced = vec3(position.x, position.y, position.z + curveZ);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const CRT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFlash;
  uniform float uFigure;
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

    // Brief horizontal signal tear during voltage surges
    float tearAmt = step(1.05, uFlash) * (sin(vUv.y * 42.0 + uTime * 35.0) * 0.035);
    vec2 uv = vec2(vUv.x + tearAmt, vUv.y);

    // Fine animated phosphor static noise
    float n = hash(floor(uv * vec2(160.0, 120.0)) + floor(uTime * 28.0) * 1.37);
    float staticBand = mix(0.56, 1.0, n);

    // Subtle horizontal scanlines + slow rolling sync band
    float scan = 0.8 + 0.2 * sin(uv.y * 210.0);
    float syncY = fract(-uTime * 0.22);
    float syncBand = 0.22 * exp(-pow((uv.y - syncY) * 8.5, 2.0));

    // Inner tube curvature vignette scaled by irregular dying-CRT flash signal
    float glowFalloff = 1.0 - smoothstep(0.2, 1.25, length(centered));
    float lum = (staticBand * scan + syncBand) * (0.58 + 0.42 * glowFalloff);

    vec3 deepCyan = vec3(0.320, 0.490, 0.570);  // moody deep phosphor
    vec3 paleIce = vec3(0.840, 0.940, 0.985);   // stark surge flash
    vec3 baseColor = mix(deepCyan, paleIce, smoothstep(0.3, 1.0, lum)) * (0.9 + 0.3 * lum);
    // Dark dropout dips and bright surge flashes
    float intensity = mix(0.08, 1.35, clamp(uFlash / 1.35, 0.0, 1.25));
    vec3 color = baseColor * intensity * 0.72;

    // Someone sitting in the static (the set is on its side, so so is the figure)
    vec2 fp = vec2((vUv.x - 0.5) * 1.146, vUv.y - 0.5);
    float head = 1.0 - smoothstep(0.075, 0.09, length(fp - vec2(0.0, 0.12)));
    float torso = 1.0 - smoothstep(0.16, 0.18, length((fp - vec2(0.0, -0.06)) * vec2(1.0, 1.5)));
    float fig = clamp(head + torso, 0.0, 1.0);
    float figFlick = 0.75 + 0.25 * step(0.35, hash(vec2(floor(uTime * 9.0), 3.0)));
    color = mix(color, vec3(0.008, 0.012, 0.016), fig * uFigure * figFlick);

    // Cracked glass radiating from an impact point
    vec2 cd = vUv - vec2(0.68, 0.36);
    float ca = atan(cd.y, cd.x);
    float cr = length(cd);
    float crack = smoothstep(0.018, 0.0, abs(sin(ca * 5.0 + sin(cr * 22.0) * 0.5)) * cr) * (1.0 - smoothstep(0.25, 0.62, cr));
    crack += smoothstep(0.014, 0.0, abs(sin(ca * 9.0 + cr * 6.0)) * cr) * (1.0 - smoothstep(0.1, 0.32, cr)) * 0.7;
    color += vec3(0.5, 0.62, 0.68) * crack * 0.6;

    gl_FragColor = vec4(color, mask * mix(0.86, 0.98, clamp(uFlash, 0.0, 1.0)));
  }
`;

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
    float vertical = smoothstep(0.08, 0.4, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
    float topBoost = pow(vUv.y, 1.35) * 0.65 + 0.35;

    // Soft Fresnel edge falloff so shaft feels like diffused cinema air, not a sharp cone
    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float edge = pow(ndv, 4.5);

    // Subtle atmospheric shimmer
    float haze = 0.9 + 0.1 * sin(vUv.y * 14.0 - uTime * 0.45) * cos(vUv.x * 8.0 + uTime * 0.25);

    float alpha = vertical * topBoost * edge * haze * uIntensity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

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
  const { size } = useThree();
  const isPortrait = size.width / Math.max(size.height, 1) < 0.85;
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

  const ashMap = useMemo(() => createFlakeTexture(), []);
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
              cloned.color.set('#858784');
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
  const { tvModel, tvScreenPos, tvScreenSize, tvRestingY, clonedTvMats } = useMemo(() => {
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
              cloned.color.set('#46494c');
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
    // Center TV at bounding-box midpoint so rotating onto its side grounds cleanly on y=0
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

    const normSize = size.multiplyScalar(scale);
    const restingY = normSize.x * 0.5 - 0.015;
    // Exact curved glass bounds measured from Television_01.bin (+3.5mm proud to clear glass dome)
    const screenPos: [number, number, number] = [-0.087, 0.03, 0.2125];
    const screenSize: [number, number] = [0.33, 0.288];
    return {
      tvModel: clone,
      tvScreenPos: screenPos,
      tvScreenSize: screenSize,
      tvRestingY: restingY,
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
          uFlash: { value: 0.78 },
          uFigure: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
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
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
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
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const ashData = useMemo(() => createAshParticles(70, [8.6, 5.0, 3.6], -0.2), []);
  const ashGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(ashData.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ashData.positions.length).fill(0.1), 3));
    return geo;
  }, [ashData]);

  const ashMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: ashMap,
        size: 0.034,
        vertexColors: true,
        color: '#d8d4cb',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [ashMap]
  );

  const fgAshData = useMemo(() => createAshParticles(16, [6.6, 4.4, 1.4], -0.1), []);
  const fgAshGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fgAshData.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(fgAshData.positions.length).fill(0.16), 3));
    return geo;
  }, [fgAshData]);

  const fgAshMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: ashMap,
        size: 0.13,
        vertexColors: true,
        color: '#ccc8bf',
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [ashMap]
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
  ]);

  // Lights animated per story beat
  const wallLightRef = useRef<THREE.PointLight>(null);
  const spotLightRef = useRef<THREE.SpotLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const chairRimRef = useRef<THREE.SpotLight>(null);
  const chairRimTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(-0.45, 0.6, -0.45);
    return obj;
  }, []);
  const rock = useRef({ phase: 0 });

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    // Smooth global progress with heavy cinematic inertia
    const prev = sceneRef.smoothProgress;
    const lerpAlpha = 1 - Math.exp(-5.8 * dt);
    sceneRef.smoothProgress = prev + (sceneRef.targetProgress - prev) * lerpAlpha;
    sceneRef.velocity = (sceneRef.smoothProgress - prev) / Math.max(dt, 0.001);

    // Recoil shake when the layers slam shut out of the blackout
    const p = sceneRef.smoothProgress;
    if (sceneRef.wasBelowSlam && p >= 0.93) {
      sceneRef.shake = 0.8;
      sceneRef.wasBelowSlam = false;
    } else if (p < 0.85) {
      sceneRef.wasBelowSlam = true;
    }
    sceneRef.shake = Math.max(0, sceneRef.shake - dt * 4.5);

    syncActiveStage(p);

    // Per-layer target Z
    const groups = [bgRef.current, subjectRef.current, fxRef.current, lightRef.current, fgRef.current];
    LAYERS.forEach((cfg, idx) => {
      const grp = groups[idx];
      if (!grp) return;
      const targetZ = computeLayerZ(cfg.id, p);
      const damp = 1 - Math.exp(-cfg.mass * 60 * dt);
      grp.position.z += (targetZ - grp.position.z) * damp;
      sceneRef.layerZ[cfg.id] = grp.position.z;
    });

    // ---- Story envelopes --------------------------------------------------
    const lit = smoothstep(0.06, 0.2, p); // key light rises out of the dark
    const chairFocus = smoothstep(0.1, 0.18, p) * (1 - smoothstep(0.32, 0.4, p));
    const tvFocus = smoothstep(0.3, 0.38, p) * (1 - smoothstep(0.46, 0.52, p));
    const splitFocus = smoothstep(0.5, 0.56, p) * (1 - smoothstep(0.73, 0.745, p));
    const finale = smoothstep(0.93, 0.99, p);

    // ---- Chair: uneven, dying, then suddenly moving again ----------------
    if (subjectRef.current) {
      subjectRef.current.rotation.y = Math.sin(t * 0.25) * 0.012;
    }
    if (rockerRef.current) {
      const cycle = 19;
      const ct = t % cycle;
      const kick = 0.55 + 0.45 * Math.abs(Math.sin(Math.floor(t / cycle) * 2.7 + 1.0));
      const energy = kick * Math.exp(-ct / 4.2) * (1 - finale);
      rock.current.phase += (1.45 + 0.95 * energy + 0.22 * Math.sin(t * 0.7)) * dt;
      const ph = rock.current.phase;
      rockerRef.current.rotation.x =
        energy * 0.17 * (Math.sin(ph) + 0.35 * Math.sin(ph * 2.3 + 1.7)) +
        0.006 * Math.sin(t * 0.9) * (1 - finale);
      // Final frame: the chair has turned to face the viewer
      rockerRef.current.rotation.y = 0.44 + finale * CHAIR_TURN;
    }

    // ---- Wind ash with cursor repulsion; flakes glow only inside the beam --
    const velBoost = Math.min(Math.abs(sceneRef.velocity) * 0.5, 0.65);
    const cursorX = sceneRef.pointer.x * 3.4;
    const cursorY = sceneRef.pointer.y * 1.9 + 1.15;
    const repelRadius = 1.35;
    const dampBack = Math.exp(-3.2 * dt);
    const beamX = 0.06;
    const beamZ = 0.18 + (lightRef.current?.position.z ?? 0);

    const updateWindParticles = (
      geo: THREE.BufferGeometry,
      data: typeof ashData,
      wrapHalfX: number,
      speedMult: number,
      waveAmp: number,
      groupZ: number,
      floorGlow: number
    ) => {
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const carr = col.array as Float32Array;
      for (let i = 0; i < data.speeds.length; i++) {
        let streamX = arr[i * 3] - data.offsetX[i];
        streamX += (data.speeds[i] * speedMult + velBoost * 0.9) * dt;
        if (streamX > wrapHalfX) streamX = -wrapHalfX;

        const streamY = data.baseY[i] + Math.sin(t * 0.8 + data.phases[i]) * waveAmp;

        data.offsetX[i] *= dampBack;
        data.offsetY[i] *= dampBack;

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

        arr[i * 3] = px;
        arr[i * 3 + 1] = py;

        const bx = px - beamX;
        const bz = arr[i * 3 + 2] + groupZ - beamZ;
        const inBeam = Math.exp(-(bx * bx + bz * bz) / 1.5) * (0.45 + 0.55 * Math.min(1, Math.max(0, py / 2.4)));
        const b = (floorGlow + (1 - floorGlow) * inBeam) * (0.2 + 0.8 * lit);
        carr[i * 3] = b;
        carr[i * 3 + 1] = b;
        carr[i * 3 + 2] = b;
      }
      attr.needsUpdate = true;
      col.needsUpdate = true;
    };

    updateWindParticles(ashGeo, ashData, 4.6, 2.2, 0.14, fxRef.current?.position.z ?? 0, 0.1);
    updateWindParticles(fgAshGeo, fgAshData, 4.0, 2.9, 0.18, fgRef.current?.position.z ?? 0, 0.16);

    // ---- CRT: dying signal, figure in the static, cracked glass ------------
    crtScreenMat.uniforms.uTime.value = t;
    const baseWave = 0.78 + 0.22 * Math.sin(t * 7.3) * Math.sin(t * 2.9);
    const surgeGate = Math.sin(t * 1.9 + Math.sin(t * 0.67) * 2.4);
    const surge = surgeGate > 0.86 ? (surgeGate - 0.86) * 5.2 : 0;
    const dropoutGate = Math.sin(t * 1.35 + Math.cos(t * 0.43) * 3.1);
    const dropout = dropoutGate < -0.78 ? (dropoutGate + 0.78) * 3.4 : 0;
    const crtSignal = Math.max(0.12, Math.min(1.55, baseWave + surge + dropout));
    crtScreenMat.uniforms.uFlash.value = crtSignal;
    const figureWindow = smoothstep(0.34, 0.4, p) * (1 - smoothstep(0.56, 0.64, p));
    crtScreenMat.uniforms.uFigure.value = Math.max(figureWindow, finale);
    if (crtLightRef.current) {
      // Low spill: it is the only light in the opening dark, then it steps back behind the key
      crtLightRef.current.intensity = (0.15 + crtSignal * 1.2) * (1 + 1.4 * (1 - lit)) * (1 + 0.5 * tvFocus);
    }

    // ---- Key light: rare flicker only --------------------------------------
    const fph = t % 13.7;
    const flick = fph > 12.9 && fph < 13.3 ? (Math.sin(fph * 95) > 0.1 ? 0.85 : 0.18) : 1;
    volumetricMat.uniforms.uTime.value = t;
    coreVolumetricMat.uniforms.uTime.value = t;
    volumetricMat.uniforms.uIntensity.value = (0.07 + splitFocus * 0.08 + chairFocus * 0.02) * lit * flick;
    coreVolumetricMat.uniforms.uIntensity.value = (0.035 + splitFocus * 0.05 + chairFocus * 0.015) * lit * flick;

    ashMat.opacity = 0.7 + splitFocus * 0.2;
    fgAshMat.opacity = 0.26 + splitFocus * 0.1;

    spotTarget.position.z = sceneRef.layerZ[2];

    const fade = 1 - Math.exp(-9 * dt);
    const ease = (cur: number, target: number) => cur + (target - cur) * fade;

    // Corners are allowed to go black; only the key, the chair rim and the TV speak.
    if (hemiRef.current) hemiRef.current.intensity = ease(hemiRef.current.intensity, 0.04 + 0.3 * splitFocus + 0.03 * tvFocus);
    if (ambientRef.current) ambientRef.current.intensity = ease(ambientRef.current.intensity, 0.01 + 0.18 * splitFocus);
    if (wallLightRef.current) {
      wallLightRef.current.intensity = ease(
        wallLightRef.current.intensity,
        (0.25 + 0.7 * lit) * (1 - 0.5 * tvFocus) + splitFocus * 2.6
      );
    }
    if (spotLightRef.current) {
      spotLightRef.current.intensity = ease(
        spotLightRef.current.intensity,
        48 * (0.03 + 0.97 * lit) * (1 - 0.62 * tvFocus) * (1 + 0.2 * chairFocus) * flick
      );
    }
    if (chairRimRef.current) {
      chairRimRef.current.intensity = ease(chairRimRef.current.intensity, 34 * lit * (1 + 0.7 * chairFocus) * (1 - 0.5 * tvFocus));
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = ease(rimLightRef.current.intensity, 0.55 * lit + 0.5 * splitFocus);
      const rx = -3.2 + sceneRef.pointer.x * 2.4;
      const ry = 2.6 + sceneRef.pointer.y * 0.9;
      rimLightRef.current.position.x += (rx - rimLightRef.current.position.x) * (1 - Math.exp(-4.5 * dt));
      rimLightRef.current.position.y += (ry - rimLightRef.current.position.y) * (1 - Math.exp(-4.5 * dt));
    }
  });

  return (
    <group name="LOAF_ROOT">
      <hemisphereLight ref={hemiRef} args={['#3b4a58', '#050607', 0.04]} />
      <ambientLight ref={ambientRef} intensity={0.01} color="#8693a1" />

      {/* Fixed continuous dark floor shadow-catcher so floor never slices off when L01 moves back */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 3.0]} receiveShadow material={groundCatcherMat}>
        <planeGeometry args={[30, 30]} />
      </mesh>

      {/* L01_BG: damp brick wall with stains, peeling plaster and a dark doorway + concrete floor */}
      <group ref={bgRef} name="L01_BG">
        <pointLight ref={wallLightRef} position={[0, 1.85, 0.85]} intensity={0.25} distance={13} decay={1.5} color="#aab6b4" />
        <mesh position={[0, 3.4, -1.65]} receiveShadow material={bgWallMat}>
          <planeGeometry args={[38, 12]} />
        </mesh>
        <WallDetails />
        <mesh position={[0, 0.08, -1.52]} receiveShadow material={floorMat}>
          <boxGeometry args={[38, 0.16, 0.24]} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4.5]} receiveShadow material={floorMat}>
          <planeGeometry args={[28, 28]} />
        </mesh>
      </group>

      {/* L02_SUBJECT: rocking chair, toppled CRT, blanket, prints and scrapes */}
      <group ref={subjectRef} name="L02_SUBJECT" position={[0, 0, 0]}>
        <FloorDecals />
        <Blanket position={[-1.35, 0, 0.55]} />

        <group ref={rockerRef} position={[-0.45, 0, -0.45]} rotation={[0, 0.44, 0]}>
          <primitive object={rockerModel} />
        </group>

        {/* Narrow cold rim light that carves the chair out of the dark */}
        <primitive object={chairRimTarget} />
        <spotLight
          ref={chairRimRef}
          position={[-2.1, 2.3, -1.7]}
          target={chairRimTarget}
          intensity={0}
          angle={0.3}
          penumbra={0.7}
          decay={1.6}
          distance={9}
          color="#9cc6dc"
        />

        <group position={[isPortrait ? 0.5 : 0.78, tvRestingY, isPortrait ? 1.2 : 1.48]} rotation={[0.04, TV_YAW, -Math.PI / 2 + 0.03]}>
          <primitive object={tvModel} />
          <mesh position={tvScreenPos} material={crtScreenMat}>
            <planeGeometry args={[tvScreenSize[0], tvScreenSize[1], 10, 10]} />
          </mesh>
          <TvCable floorX={tvRestingY} />
          <pointLight
            ref={crtLightRef}
            position={[tvScreenPos[0], tvScreenPos[1], tvScreenPos[2] + 0.18]}
            color="#7fb4c9"
            intensity={1.2}
            distance={3.2}
            decay={1.9}
          />
        </group>
      </group>

      {/* L03_FX: sparse irregular ash */}
      <group ref={fxRef} name="L03_FX" position={[0, 0, 0.8]}>
        <points geometry={ashGeo} material={ashMat} />
      </group>

      {/* L04_LIGHT: overhead key, rim, soft volumetric haze */}
      <group ref={lightRef} name="L04_LIGHT">
        <primitive object={spotTarget} />
        <spotLight
          ref={spotLightRef}
          position={[0.35, 4.75, 1.35]}
          target={spotTarget}
          intensity={1}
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
        <directionalLight ref={rimLightRef} position={[-3.2, 2.6, 1.2]} intensity={0} color="#b8cde0" />
        <mesh position={[0.06, 4.55, 0.18]}>
          <cylinderGeometry args={[0.14, 0.26, 0.12, 16]} />
          <meshBasicMaterial color="#1d2022" />
        </mesh>
        <mesh position={[0.06, 4.48, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.21, 20]} />
          <meshBasicMaterial color="#f4f7f5" />
        </mesh>
        <mesh position={[0.06, 2.15, 0.18]} material={volumetricMat}>
          <cylinderGeometry args={[0.55, 3.1, 5.4, 32, 1, true]} />
        </mesh>
        <mesh position={[0.06, 1.95, 0.18]} material={coreVolumetricMat}>
          <cylinderGeometry args={[0.16, 1.35, 5.2, 24, 1, true]} />
        </mesh>
      </group>

      {/* L05_FG: a few large out-of-focus flakes near the lens */}
      <group ref={fgRef} name="L05_FG" position={[0, 0, 2.8]}>
        <points geometry={fgAshGeo} material={fgAshMat} />
      </group>
    </group>
  );
}
