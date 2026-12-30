import * as THREE from 'three';

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export interface ProceduralTextureSet {
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  ashMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates dark weathered brick/stone, concrete floor, and soft ash particle
 * textures procedurally on offscreen canvases (zero external image downloads).
 */
export function createProceduralTextures(): ProceduralTextureSet {
  const size = 512;

  // --- Brick / Stone Wall Albedo & Bump ---
  const brickCanvas = document.createElement('canvas');
  brickCanvas.width = size;
  brickCanvas.height = size;
  const bCtx = brickCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const mCtx = bumpCanvas.getContext('2d')!;

  // Mortar base
  bCtx.fillStyle = '#1b1b1d';
  bCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#181818';
  mCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const mortar = 4;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? colW * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const n = hash2D(c + 13, r + 7);
      const n2 = hash2D(c * 3.1, r * 5.7);
      const x = c * colW + offset + mortar * 0.5;
      const y = r * rowH + mortar * 0.5;
      const w = colW - mortar + (n - 0.5) * 2;
      const h = rowH - mortar;

      // Weathered stone-charcoal palette with visible brick contrast under raking spotlight
      const base = Math.round(52 + n * 38);
      const warm = Math.round((n2 - 0.5) * 8);
      bCtx.fillStyle = `rgb(${base + warm}, ${base + Math.round(warm * 0.45)}, ${base - Math.round(warm * 0.35)})`;
      bCtx.fillRect(x, y, w, h);

      // Subtle bevel/shadow line inside each block
      bCtx.fillStyle = `rgba(255, 255, 255, ${(0.06 + n * 0.06).toFixed(3)})`;
      bCtx.fillRect(x, y, w, 2);
      bCtx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      bCtx.fillRect(x, y + h - 3, w, 3);

      // Fine mineral pitting
      for (let p = 0; p < 16; p++) {
        const px = x + hash2D(c * 17 + p, r * 11) * w;
        const py = y + hash2D(c * 23, r * 19 + p) * h;
        const pr = 1 + hash2D(p, c + r) * 3.2;
        const shade = hash2D(px, py) > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.18)';
        bCtx.fillStyle = shade;
        bCtx.fillRect(px, py, pr, pr * 0.7);
      }

      // Bump height
      const bv = Math.round(145 + n * 75);
      mCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      mCtx.fillRect(x, y, w, h);
    }
  }

  // Subtle vertical water/soot streaking
  const streakGrad = bCtx.createLinearGradient(0, 0, 0, size);
  streakGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
  streakGrad.addColorStop(0.35, 'rgba(0,0,0,0.05)');
  streakGrad.addColorStop(0.75, 'rgba(0,0,0,0.12)');
  streakGrad.addColorStop(1, 'rgba(0,0,0,0.55)');
  bCtx.fillStyle = streakGrad;
  bCtx.fillRect(0, 0, size, size);

  const brickMap = new THREE.CanvasTexture(brickCanvas);
  brickMap.wrapS = THREE.RepeatWrapping;
  brickMap.wrapT = THREE.RepeatWrapping;
  brickMap.repeat.set(2.8, 1.8);
  brickMap.colorSpace = THREE.SRGBColorSpace;

  const brickBump = new THREE.CanvasTexture(bumpCanvas);
  brickBump.wrapS = THREE.RepeatWrapping;
  brickBump.wrapT = THREE.RepeatWrapping;
  brickBump.repeat.set(2.8, 1.8);

  // --- Concrete Floor Texture ---
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = size;
  floorCanvas.height = size;
  const fCtx = floorCanvas.getContext('2d')!;

  const floorBumpCanvas = document.createElement('canvas');
  floorBumpCanvas.width = size;
  floorBumpCanvas.height = size;
  const fbCtx = floorBumpCanvas.getContext('2d')!;

  fCtx.fillStyle = '#121213';
  fCtx.fillRect(0, 0, size, size);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = hash2D(i * 1.3, 9.7) * size;
    const y = hash2D(4.2, i * 2.1) * size;
    const w = 1 + hash2D(i, 3.3) * 4.5;
    const a = hash2D(x, y);
    fCtx.fillStyle = a > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.18)';
    fCtx.fillRect(x, y, w, w);
    fbCtx.fillStyle = a > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    fbCtx.fillRect(x, y, w, w);
  }

  // Faint expansion joint seams
  fCtx.strokeStyle = 'rgba(0,0,0,0.55)';
  fCtx.lineWidth = 2;
  fCtx.beginPath();
  fCtx.moveTo(0, size * 0.5);
  fCtx.lineTo(size, size * 0.5);
  fCtx.moveTo(size * 0.5, 0);
  fCtx.lineTo(size * 0.5, size);
  fCtx.stroke();

  const floorMap = new THREE.CanvasTexture(floorCanvas);
  floorMap.wrapS = THREE.RepeatWrapping;
  floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(3, 3);
  floorMap.colorSpace = THREE.SRGBColorSpace;

  const floorBump = new THREE.CanvasTexture(floorBumpCanvas);
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(3, 3);

  // --- Soft Radial Fallout Ash Speck ---
  const ashCanvas = document.createElement('canvas');
  ashCanvas.width = 64;
  ashCanvas.height = 64;
  const aCtx = ashCanvas.getContext('2d')!;
  const grad = aCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(240, 238, 232, 1)');
  grad.addColorStop(0.35, 'rgba(218, 214, 206, 0.72)');
  grad.addColorStop(0.7, 'rgba(180, 178, 172, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, 64, 64);

  const ashMap = new THREE.CanvasTexture(ashCanvas);

  return {
    brickMap,
    brickBump,
    floorMap,
    floorBump,
    ashMap,
    dispose: () => {
      brickMap.dispose();
      brickBump.dispose();
      floorMap.dispose();
      floorBump.dispose();
      ashMap.dispose();
    },
  };
}
