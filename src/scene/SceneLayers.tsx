import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeLayerZ, LAYERS, smoothstep } from './layersConfig';
import { createProceduralTextures } from './proceduralTextures';
import { sceneRef, syncHudProgress, type LayerId } from '../state/sceneStore';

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

  // Materials we can smoothly fade during solo inspection
  const bgWallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.brickMap,
        bumpMap: textures.brickBump,
        bumpScale: 0.045,
        roughness: 0.92,
        metalness: 0.05,
        transparent: true,
        opacity: 1,
      }),
    [textures]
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

  const chairMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d8d5cc',
        roughness: 0.56,
        metalness: 0.04,
        transparent: true,
        opacity: 1,
      }),
    []
  );

  const chairShadowAccentMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#b8b4aa',
        roughness: 0.68,
        metalness: 0.06,
        transparent: true,
        opacity: 1,
      }),
    []
  );

  const volumetricMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_VERTEX,
        fragmentShader: VOLUMETRIC_FRAGMENT,
        uniforms: {
          uIntensity: { value: 0.17 },
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#b9c5c0') },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const ashData = useMemo(() => createAshParticles(460, [8.6, 5.2, 2.4], -0.2), []);
  const ashGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(ashData.positions, 3));
    return geo;
  }, [ashData]);

  const ashMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: textures.ashMap,
        size: 0.068,
        color: '#e5e0d4',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    [textures]
  );

  const fgAshData = useMemo(() => createAshParticles(42, [7.2, 4.4, 1.1], -0.1), []);
  const fgAshGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fgAshData.positions, 3));
    return geo;
  }, [fgAshData]);

  const fgAshMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: textures.ashMap,
        size: 0.19,
        color: '#c9c4ba',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [textures]
  );

  useEffect(() => {
    return () => {
      bgWallMat.dispose();
      floorMat.dispose();
      chairMat.dispose();
      chairShadowAccentMat.dispose();
      volumetricMat.dispose();
      ashGeo.dispose();
      ashMat.dispose();
      fgAshGeo.dispose();
      fgAshMat.dispose();
    };
  }, [
    bgWallMat,
    floorMat,
    chairMat,
    chairShadowAccentMat,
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

    // Smooth opacity transitions for layer soloing
    const fadeSpeed = 1 - Math.exp(-9 * dt);
    const op1 = targetOpacity(1, soloLayer);
    const op2 = targetOpacity(2, soloLayer);
    const op3 = targetOpacity(3, soloLayer);
    const op4 = targetOpacity(4, soloLayer);
    const op5 = targetOpacity(5, soloLayer);

    bgWallMat.opacity += (op1 - bgWallMat.opacity) * fadeSpeed;
    floorMat.opacity += (op1 - floorMat.opacity) * fadeSpeed;
    chairMat.opacity += (op2 - chairMat.opacity) * fadeSpeed;
    chairShadowAccentMat.opacity += (op2 - chairShadowAccentMat.opacity) * fadeSpeed;
    ashMat.opacity += ((soloLayer === 3 ? 0.98 : 0.72 * op3) - ashMat.opacity) * fadeSpeed;
    const targetVol = (soloLayer === 4 ? 0.34 : 0.17 * op4) * flicker;
    volumetricMat.uniforms.uIntensity.value +=
      (targetVol - volumetricMat.uniforms.uIntensity.value) * fadeSpeed;
    fgAshMat.opacity += ((soloLayer === 5 ? 0.65 : 0.28 * op5) - fgAshMat.opacity) * fadeSpeed;

    if (wallLightRef.current) {
      // Smooth bell boost only while the background masonry plate is in focus (0.34 -> 0.56)
      const bgFocus =
        smoothstep(0.32, 0.43, p) * (1 - smoothstep(0.49, 0.58, p));
      const targetWall = 1.55 + bgFocus * 2.15;
      wallLightRef.current.intensity += (targetWall - wallLightRef.current.intensity) * fadeSpeed;
    }
    if (spotLightRef.current) {
      const targetSpot = (soloLayer === null || soloLayer === 2 || soloLayer === 4 ? 19 : 7) * flicker;
      spotLightRef.current.intensity += (targetSpot - spotLightRef.current.intensity) * fadeSpeed;
    }
    if (rimLightRef.current) {
      const targetRim = soloLayer === null || soloLayer === 2 ? 0.55 : 0.18;
      rimLightRef.current.intensity += (targetRim - rimLightRef.current.intensity) * fadeSpeed;
    }
  });

  return (
    <group name="LOAF_ROOT">
      {/* Cold low ambient fill for deep eerie shadow contrast */}
      <ambientLight intensity={0.07} color="#7c8b99" />

      {/* L01_BG: Weathered brick & stone backdrop wall + concrete floor */}
      <group ref={bgRef} name="L01_BG">
        <pointLight ref={wallLightRef} position={[0, 2.2, -0.35]} intensity={1.55} distance={6.8} decay={1.8} color="#96a3a8" />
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

      {/* L02_SUBJECT: Procedural Monobloc Chair */}
      <group ref={subjectRef} name="L02_SUBJECT" position={[0, 0, 0]} rotation={[0, 0.22, 0]}>
        {/* Seat pan */}
        <mesh position={[0, 0.46, 0]} castShadow receiveShadow material={chairMat}>
          <boxGeometry args={[0.56, 0.055, 0.54]} />
        </mesh>
        {/* Rounded front seat lip */}
        <mesh
          position={[0, 0.452, 0.265]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
          material={chairMat}
        >
          <cylinderGeometry args={[0.028, 0.028, 0.558, 12]} />
        </mesh>

        {/* Slightly reclined backrest frame */}
        <group position={[0, 0.48, -0.25]} rotation={[-0.14, 0, 0]}>
          {/* Outer vertical stiles */}
          <mesh position={[-0.255, 0.34, 0]} castShadow receiveShadow material={chairMat}>
            <boxGeometry args={[0.05, 0.68, 0.045]} />
          </mesh>
          <mesh position={[0.255, 0.34, 0]} castShadow receiveShadow material={chairMat}>
            <boxGeometry args={[0.05, 0.68, 0.045]} />
          </mesh>
          {/* Top crest rail */}
          <mesh position={[0, 0.65, 0]} castShadow receiveShadow material={chairMat}>
            <boxGeometry args={[0.56, 0.095, 0.05]} />
          </mesh>
          {/* Bottom rail */}
          <mesh position={[0, 0.04, 0]} castShadow receiveShadow material={chairShadowAccentMat}>
            <boxGeometry args={[0.51, 0.05, 0.042]} />
          </mesh>
          {/* 3 vertical backrest slats (iconic monobloc silhouette) */}
          {[-0.125, 0, 0.125].map((x) => (
            <mesh key={x} position={[x, 0.33, 0.004]} castShadow receiveShadow material={chairMat}>
              <boxGeometry args={[0.068, 0.56, 0.026]} />
            </mesh>
          ))}
        </group>

        {/* Armrests */}
        {[-0.275, 0.275].map((side) => (
          <group key={side}>
            <mesh position={[side, 0.68, -0.02]} castShadow receiveShadow material={chairMat}>
              <boxGeometry args={[0.052, 0.036, 0.48]} />
            </mesh>
            <mesh position={[side, 0.565, 0.2]} rotation={[0.08, 0, 0]} castShadow receiveShadow material={chairShadowAccentMat}>
              <boxGeometry args={[0.042, 0.22, 0.042]} />
            </mesh>
          </group>
        ))}

        {/* 4 tapered splayed legs */}
        {[
          { x: -0.24, z: 0.22, rx: 0.07, rz: -0.055 },
          { x: 0.24, z: 0.22, rx: 0.07, rz: 0.055 },
          { x: -0.24, z: -0.22, rx: -0.08, rz: -0.055 },
          { x: 0.24, z: -0.22, rx: -0.08, rz: 0.055 },
        ].map((leg, i) => (
          <mesh
            key={i}
            position={[leg.x, 0.228, leg.z]}
            rotation={[leg.rx, 0, leg.rz]}
            castShadow
            receiveShadow
            material={chairShadowAccentMat}
          >
            <cylinderGeometry args={[0.024, 0.017, 0.465, 8]} />
          </mesh>
        ))}
      </group>

      {/* L03_FX: Drifting fallout ash particles */}
      <group ref={fxRef} name="L03_FX">
        <points geometry={ashGeo} material={ashMat} />
      </group>

      {/* L04_LIGHT: Overhead key spotlight, rim light, and volumetric haze cone */}
      <group ref={lightRef} name="L04_LIGHT">
        <primitive object={spotTarget} />
        <spotLight
          ref={spotLightRef}
          position={[0.15, 4.4, 0.55]}
          target={spotTarget}
          intensity={19}
          angle={0.34}
          penumbra={0.85}
          decay={2.0}
          distance={12}
          color="#cdd6cf"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0004}
        />
        {/* Cold eerie rim light from behind-left to carve out the chair edges */}
        <directionalLight ref={rimLightRef} position={[-3.2, 2.6, -2.5]} intensity={0.55} color="#5e7794" />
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

      {/* L05_FG: Large near out-of-focus wind-blown ash */}
      <group ref={fgRef} name="L05_FG">
        <points geometry={fgAshGeo} material={fgAshMat} />
      </group>
    </group>
  );
}
