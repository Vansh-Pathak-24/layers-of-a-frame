import { useEffect, useMemo, useRef } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeLayerZ, LAYERS, smoothstep } from './layersConfig';
import { createProceduralTextures } from './proceduralTextures';
import { sceneRef, syncHudProgress, type LayerId } from '../state/sceneStore';

const CHAIR_MODEL_URL = '/models/chair/SchoolChair_01_1k.gltf';
useGLTF.preload(CHAIR_MODEL_URL);

interface SceneLayersProps {
  soloLayer: LayerId | null;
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

    // Fresnel edge falloff so cone feels like hazy air, not plastic
    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float edge = pow(ndv, 1.85);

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

function targetOpacity(layerId: LayerId, soloLayer: LayerId | null): number {
  if (soloLayer === null) return 1;
  return soloLayer === layerId ? 1 : 0.09;
}

export function SceneLayers({ soloLayer }: SceneLayersProps) {
  const bgRef = useRef<THREE.Group>(null);
  const subjectRef = useRef<THREE.Group>(null);
  const fxRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.Group>(null);
  const fgRef = useRef<THREE.Group>(null);

  const spotTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, 0.55, 0);
    return obj;
  }, []);

  const textures = useMemo(() => createProceduralTextures(), []);
  useEffect(() => () => textures.dispose(), [textures]);

  // Real CC0 Poly Haven brick wall PBR maps
  const wallTextures = useTexture({
    map: '/textures/wall/brick_wall_001_diffuse_1k.jpg',
    normalMap: '/textures/wall/brick_wall_001_nor_gl_1k.jpg',
    roughnessMap: '/textures/wall/brick_wall_001_rough_1k.jpg',
  });

  useEffect(() => {
    Object.values(wallTextures).forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3.2, 1.8);
      tex.needsUpdate = true;
    });
    wallTextures.map.colorSpace = THREE.SRGBColorSpace;
  }, [wallTextures]);

  // Real CC0 Poly Haven 3D chair model
  const { scene: rawChairScene } = useGLTF(CHAIR_MODEL_URL);
  const chairModel = useMemo(() => {
    const clone = rawChairScene.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    // Measure raw bounds and normalize to ~1.15m height, centered in X/Z, grounded on y=0
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = size.y > 0.001 ? 1.15 / size.y : 1;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    return clone;
  }, [rawChairScene]);

  // Materials we can smoothly fade during solo inspection
  const bgWallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#9e9c98',
        map: wallTextures.map,
        normalMap: wallTextures.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        roughnessMap: wallTextures.roughnessMap,
        roughness: 0.92,
        metalness: 0.04,
        transparent: true,
        opacity: 1,
      }),
    [wallTextures]
  );

  const floorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.floorMap,
        bumpMap: textures.floorBump,
        bumpScale: 0.015,
        roughness: 0.78,
        metalness: 0.12,
        transparent: true,
        opacity: 1,
      }),
    [textures]
  );

  const volumetricMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_VERTEX,
        fragmentShader: VOLUMETRIC_FRAGMENT,
        uniforms: {
          uIntensity: { value: 0.22 },
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#c8d2cc') },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const ashData = useMemo(() => createAshParticles(460, [8.6, 5.0, 3.6], -0.2), []);
  const ashGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(ashData.positions, 3));
    return geo;
  }, [ashData]);

  const ashMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: textures.ashMap,
        size: 0.082,
        color: '#ebe6da',
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [textures]
  );

  const fgAshData = useMemo(() => createAshParticles(85, [6.6, 4.4, 1.4], -0.1), []);
  const fgAshGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fgAshData.positions, 3));
    return geo;
  }, [fgAshData]);

  const fgAshMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: textures.ashMap,
        size: 0.24,
        color: '#d8d3c8',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [textures]
  );

  useEffect(() => {
    return () => {
      bgWallMat.dispose();
      floorMat.dispose();
      volumetricMat.dispose();
      ashGeo.dispose();
      ashMat.dispose();
      fgAshGeo.dispose();
      fgAshMat.dispose();
    };
  }, [
    bgWallMat,
    floorMat,
    volumetricMat,
    ashGeo,
    ashMat,
    fgAshGeo,
    fgAshMat,
  ]);

  // Ref for layer lights to smoothly adjust during soloing / plate focus
  const wallLightRef = useRef<THREE.PointLight>(null);
  const spotLightRef = useRef<THREE.SpotLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    // Smooth global progress & compute scroll velocity
    const prev = sceneRef.smoothProgress;
    const lerpAlpha = 1 - Math.exp(-8.5 * dt);
    sceneRef.smoothProgress = prev + (sceneRef.targetProgress - prev) * lerpAlpha;
    sceneRef.velocity = (sceneRef.smoothProgress - prev) / Math.max(dt, 0.001);

    // Detect crossing the slam threshold (0.92) for optical flash & micro-shake
    const p = sceneRef.smoothProgress;
    if (sceneRef.wasBelowSlam && p >= 0.92) {
      sceneRef.slamFlash = 1.0;
      sceneRef.shake = 1.0;
      sceneRef.wasBelowSlam = false;
    } else if (p < 0.85) {
      sceneRef.wasBelowSlam = true;
    }
    sceneRef.slamFlash = Math.max(0, sceneRef.slamFlash - dt * 3.8);
    sceneRef.shake = Math.max(0, sceneRef.shake - dt * 5.2);

    // Sync low-frequency React UI
    syncHudProgress(p);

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

    // Subtle idle life for the hero chair during tour
    const tourWeight = p > 0.1 && p < 0.9 ? 1 : 0;
    if (subjectRef.current) {
      subjectRef.current.rotation.y = Math.sin(t * 0.25) * 0.015 + tourWeight * 0.04;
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

    // Update volumetric shader time & slower unsettling fluorescent flicker
    const flicker = 0.88 + 0.08 * Math.sin(t * 2.9) + 0.04 * Math.sin(t * 11.3) * Math.sin(t * 0.7);
    volumetricMat.uniforms.uTime.value = t;

    // Stage-focused dynamic lighting envelopes
    const chairFocus = smoothstep(0.14, 0.24, p) * (1 - smoothstep(0.30, 0.39, p));
    const bgFocus = smoothstep(0.34, 0.43, p) * (1 - smoothstep(0.49, 0.58, p));
    const lightFocus = smoothstep(0.54, 0.61, p) * (1 - smoothstep(0.67, 0.75, p));
    const fxFocus = smoothstep(0.70, 0.77, p) * (1 - smoothstep(0.83, 0.90, p));

    // Smooth opacity transitions for layer soloing + particle focus
    const fadeSpeed = 1 - Math.exp(-9 * dt);
    const op1 = targetOpacity(1, soloLayer);
    const op2 = targetOpacity(2, soloLayer);
    const op3 = targetOpacity(3, soloLayer);
    const op4 = targetOpacity(4, soloLayer);
    const op5 = targetOpacity(5, soloLayer);

    bgWallMat.opacity += (op1 - bgWallMat.opacity) * fadeSpeed;
    floorMat.opacity += (op1 - floorMat.opacity) * fadeSpeed;
    const targetAshOp = soloLayer === 3 ? 0.98 : (0.78 + fxFocus * 0.2) * op3;
    ashMat.opacity += (targetAshOp - ashMat.opacity) * fadeSpeed;
    // Unused helper suppression when soloing is disabled
    void op2;
    const targetVol = (soloLayer === 4 ? 0.44 : (0.22 + lightFocus * 0.22) * op4) * flicker;
    volumetricMat.uniforms.uIntensity.value +=
      (targetVol - volumetricMat.uniforms.uIntensity.value) * fadeSpeed;
    const targetFgAshOp = soloLayer === 5 ? 0.72 : (0.42 + fxFocus * 0.3) * op5;
    fgAshMat.opacity += (targetFgAshOp - fgAshMat.opacity) * fadeSpeed;

    if (wallLightRef.current) {
      // Keep brick wall always visibly illuminated; boost strongly on Background focus
      const targetWall = 3.8 - chairFocus * 1.4 + bgFocus * 5.2;
      wallLightRef.current.intensity += (targetWall - wallLightRef.current.intensity) * fadeSpeed;
    }
    if (spotLightRef.current) {
      const baseSpot = 42 + chairFocus * 22 + lightFocus * 13;
      const targetSpot = (soloLayer === null || soloLayer === 2 || soloLayer === 4 ? baseSpot : 14) * flicker;
      spotLightRef.current.intensity += (targetSpot - spotLightRef.current.intensity) * fadeSpeed;
    }
    if (rimLightRef.current) {
      const baseRim = 1.35 + chairFocus * 1.05;
      const targetRim = soloLayer === null || soloLayer === 2 ? baseRim : 0.4;
      rimLightRef.current.intensity += (targetRim - rimLightRef.current.intensity) * fadeSpeed;
    }
  });

  return (
    <group name="LOAF_ROOT">
      {/* Subtle ambient lift so brick & chair stay readable while shadows stay dramatic */}
      <ambientLight intensity={0.22} color="#9aa7b3" />

      {/* L01_BG: Realistic brick wall + concrete floor */}
      <group ref={bgRef} name="L01_BG">
        <pointLight ref={wallLightRef} position={[0, 2.3, 0.6]} intensity={3.8} distance={11} decay={1.45} color="#c5cec9" />
        <mesh position={[0, 2.35, -1.65]} receiveShadow material={bgWallMat}>
          <planeGeometry args={[12.5, 6.4]} />
        </mesh>
        {/* Subtle stone ledge skirting at base of wall */}
        <mesh position={[0, 0.08, -1.52]} receiveShadow material={floorMat}>
          <boxGeometry args={[12.5, 0.16, 0.24]} />
        </mesh>
        {/* Concrete floor slab */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.4]} receiveShadow material={floorMat}>
          <planeGeometry args={[13, 9.5]} />
        </mesh>
      </group>

      {/* L02_SUBJECT: CC0 Poly Haven SchoolChair_01 */}
      <group ref={subjectRef} name="L02_SUBJECT" position={[0, 0, 0]} rotation={[0, 0.32, 0]}>
        <primitive object={chairModel} />
      </group>

      {/* L03_FX: Wind-blown fallout ash shifted closer toward camera */}
      <group ref={fxRef} name="L03_FX" position={[0, 0, 0.8]}>
        <points geometry={ashGeo} material={ashMat} />
      </group>

      {/* L04_LIGHT: Overhead key spotlight, rim light, and volumetric haze cone */}
      <group ref={lightRef} name="L04_LIGHT">
        <primitive object={spotTarget} />
        <spotLight
          ref={spotLightRef}
          position={[0.35, 4.5, 1.25]}
          target={spotTarget}
          intensity={42}
          angle={0.44}
          penumbra={0.65}
          decay={1.6}
          distance={16}
          color="#e4ebe5"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-bias={-0.00025}
          shadow-radius={3}
        />
        {/* Crisp front-left rim/key light to sculpt the chair silhouette */}
        <directionalLight ref={rimLightRef} position={[-3.2, 2.6, 1.2]} intensity={1.35} color="#7b96b5" />
        {/* Tiny overhead lamp fixture silhouette */}
        <mesh position={[0.08, 4.25, 0.15]}>
          <cylinderGeometry args={[0.12, 0.22, 0.12, 16]} />
          <meshBasicMaterial color="#cbd4cd" />
        </mesh>
        {/* Translucent volumetric cone */}
        <mesh position={[0.06, 2.1, 0.08]} material={volumetricMat}>
          <coneGeometry args={[2.15, 4.35, 32, 1, true]} />
        </mesh>
      </group>

      {/* L05_FG: Large near-camera out-of-focus wind-blown ash */}
      <group ref={fgRef} name="L05_FG" position={[0, 0, 2.6]}>
        <points geometry={fgAshGeo} material={fgAshMat} />
      </group>
    </group>
  );
}
