import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/** Tiny seeded PRNG so painted details are identical every load. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  paint(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Irregular torn-paper ash flake (not a round bokeh dot). */
export function createFlakeTexture(): THREE.CanvasTexture {
  const r = rng(91);
  return canvasTexture(64, 64, (ctx) => {
    ctx.translate(32, 32);
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rad = 9 + r() * 15;
      const x = Math.cos(a) * rad * (0.6 + r() * 0.6);
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 24);
    g.addColorStop(0, 'rgba(236,232,224,0.95)');
    g.addColorStop(0.7, 'rgba(200,196,188,0.55)');
    g.addColorStop(1, 'rgba(150,148,142,0.1)');
    ctx.fillStyle = g;
    ctx.fill();
  });
}

/** Water streaks + one peeling plaster patch, painted over the brick plate (14 x 7 units). */
function createWallStainTexture(): THREE.CanvasTexture {
  const r = rng(7);
  return canvasTexture(1024, 512, (ctx) => {
    // Water streaks running down from the ceiling line
    for (let i = 0; i < 15; i++) {
      const x = r() * 1024;
      const w = 16 + r() * 48;
      const len = 150 + r() * 320;
      const y0 = r() * 40;
      const a = 0.1 + r() * 0.16;
      for (let k = 0; k < 4; k++) {
        const ww = w * (1 - k * 0.22);
        const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
        g.addColorStop(0, `rgba(6,8,7,${a / 2})`);
        g.addColorStop(0.55, `rgba(8,9,8,${a / 3})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y0 + len / 2, ww / 2, len / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Damp bloom low on the wall
    const damp = ctx.createLinearGradient(0, 512, 0, 340);
    damp.addColorStop(0, 'rgba(4,6,5,0.38)');
    damp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, 340, 1024, 172);

    // Peeling plaster patch (world x ~ 2.6, y ~ 2.4)
    const cx = 702;
    const cy = 336;
    const poly = (scale: number, jitter: number, seed: number) => {
      const rr = rng(seed);
      const pts: Array<[number, number]> = [];
      const n = 13;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rad = 70 * scale * (1 - jitter + rr() * jitter * 2);
        pts.push([cx + Math.cos(a) * rad * 0.9, cy + Math.sin(a) * rad * 1.15]);
      }
      return pts;
    };
    const draw = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
    };
    draw(poly(1.0, 0.32, 21));
    ctx.fillStyle = 'rgba(96,94,88,0.42)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(16,14,12,0.3)';
    ctx.stroke();
    draw(poly(0.62, 0.4, 33));
    ctx.fillStyle = 'rgba(30,18,14,0.4)';
    ctx.fill();
    // curling flap
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 70);
    ctx.lineTo(cx + 34, cy - 60);
    ctx.lineTo(cx + 6, cy - 16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(140,137,128,0.4)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,9,8,0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // drip below the patch
    const drip = ctx.createLinearGradient(0, cy + 70, 0, cy + 230);
    drip.addColorStop(0, 'rgba(8,8,7,0.5)');
    drip.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = drip;
    ctx.fillRect(cx - 7, cy + 70, 14, 160);
  });
}

export function WallDetails() {
  const map = useMemo(() => createWallStainTexture(), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        roughness: 1,
        metalness: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [map]
  );
  const frameMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#242625', roughness: 0.92, metalness: 0.02 }),
    []
  );
  const voidMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#000000' }), []);
  useEffect(
    () => () => {
      map.dispose();
      mat.dispose();
      frameMat.dispose();
      voidMat.dispose();
    },
    [map, mat, frameMat, voidMat]
  );

  // Wall plane sits at z = -1.65 in the parent group
  return (
    <group>
      <mesh position={[0, 3.5, -1.64]} material={mat} receiveShadow>
        <planeGeometry args={[14, 7]} />
      </mesh>
      {/* Dark doorway */}
      <group position={[-2.85, 0, -1.63]}>
        <mesh position={[0, 1.25, 0]} material={voidMat}>
          <planeGeometry args={[1.25, 2.5]} />
        </mesh>
        <mesh position={[-0.7, 1.3, 0.03]} material={frameMat} receiveShadow>
          <boxGeometry args={[0.15, 2.6, 0.1]} />
        </mesh>
        <mesh position={[0.7, 1.3, 0.03]} material={frameMat} receiveShadow>
          <boxGeometry args={[0.15, 2.6, 0.1]} />
        </mesh>
        <mesh position={[0, 2.57, 0.03]} material={frameMat} receiveShadow>
          <boxGeometry args={[1.55, 0.15, 0.1]} />
        </mesh>
      </group>
    </group>
  );
}

/** Scrapes under the rockers, wet footprints and a drag smear. Plane covers x -4..4, z -2..6. */
function createFloorTexture(): THREE.CanvasTexture {
  const r = rng(13);
  const S = 128; // px per world unit
  const px = (x: number) => (x + 4) * S;
  const pz = (z: number) => (z + 2) * S;
  return canvasTexture(1024, 1024, (ctx) => {
    ctx.lineCap = 'round';

    // Drag smear from the blanket toward the chair
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(px(-2.7), pz(1.3));
    ctx.bezierCurveTo(px(-2.2), pz(1.0), px(-1.8), pz(0.7), px(-1.35), pz(0.55));
    ctx.stroke();
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.stroke();

    // Scrape marks under the rockers (chair at -0.45, -0.45, yaw 0.44)
    const yaw = 0.44;
    const dir = [Math.sin(yaw), Math.cos(yaw)];
    const perp = [Math.cos(yaw), -Math.sin(yaw)];
    for (const off of [-0.24, 0.24]) {
      for (let k = 0; k < 4; k++) {
        const j = (r() - 0.5) * 0.05;
        const a = 0.55 + r() * 0.2;
        const x0 = -0.45 + perp[0] * (off + j) - dir[0] * a;
        const z0 = -0.45 + perp[1] * (off + j) - dir[1] * a;
        const x1 = -0.45 + perp[0] * (off + j) + dir[0] * (a + 0.1);
        const z1 = -0.45 + perp[1] * (off + j) + dir[1] * (a + 0.1);
        ctx.strokeStyle = `rgba(205,210,210,${0.1 + r() * 0.16})`;
        ctx.lineWidth = 1 + r() * 1.4;
        ctx.beginPath();
        ctx.moveTo(px(x0), pz(z0));
        ctx.lineTo(px(x1), pz(z1));
        ctx.stroke();
      }
    }
    // one hard skid where the chair was shoved
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px(-0.1), pz(-0.95));
    ctx.lineTo(px(-0.7), pz(0.2));
    ctx.stroke();

    // Wet footprints leading from the doorway (-2.85, -1.4) to the chair
    const from = [-2.85, -1.2];
    const to = [-0.95, -0.05];
    const dx = to[0] - from[0];
    const dz = to[1] - from[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const steps = Math.floor(len / 0.44);
    for (let i = 0; i <= steps; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = from[0] + ux * i * 0.44 - uz * 0.1 * side;
      const z = from[1] + uz * i * 0.44 + ux * 0.1 * side;
      const ang = Math.atan2(uz, ux);
      const fresh = 0.35 + (i / steps) * 0.4;
      ctx.save();
      ctx.translate(px(x), pz(z));
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(0,0,0,${fresh})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-17, 0, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

export function FloorDecals() {
  const map = useMemo(() => createFloorTexture(), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        roughness: 0.22,
        metalness: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    [map]
  );
  useEffect(
    () => () => {
      map.dispose();
      mat.dispose();
    },
    [map, mat]
  );
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 2]} material={mat} receiveShadow>
      <planeGeometry args={[8, 8]} />
    </mesh>
  );
}

/** Crumpled blanket dragged across the floor next to the chair. */
export function Blanket({ position }: { position: [number, number, number] }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.15, 0.8, 24, 16);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const edge = Math.min(1, (0.575 - Math.abs(x)) * 5, (0.4 - Math.abs(z)) * 5);
      const folds =
        Math.sin(x * 11 + 1.3) * Math.cos(z * 8) * 0.035 +
        Math.sin(x * 5 - z * 9) * 0.03 +
        Math.cos(z * 17 + x * 3) * 0.012;
      pos.setY(i, 0.012 + Math.max(0, folds + 0.03) * edge);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#2d302b', roughness: 1, metalness: 0, side: THREE.DoubleSide }),
    []
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  return <mesh geometry={geo} material={mat} position={position} rotation={[0, 0.55, 0]} castShadow receiveShadow />;
}

/** Power cable trailing from the back of the toppled TV (lives in the TV's local space). */
export function TvCable({ floorX }: { floorX: number }) {
  const geo = useMemo(() => {
    const r = floorX - 0.01;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, -0.02, -0.2),
      new THREE.Vector3(0.12, -0.04, -0.3),
      new THREE.Vector3(r, -0.07, -0.44),
      new THREE.Vector3(r, 0.1, -0.72),
      new THREE.Vector3(r, -0.09, -1.08),
      new THREE.Vector3(r, 0.07, -1.5),
      new THREE.Vector3(r, 0.0, -2.0),
    ]);
    return new THREE.TubeGeometry(curve, 48, 0.009, 6, false);
  }, [floorX]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: 0.7 }), []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  return <mesh geometry={geo} material={mat} castShadow />;
}
