import * as THREE from 'three';

export interface ProceduralTextureSet {
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  sahurWoodMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Dark forest floor (damp moss, soil, pine needles)
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 512;
  groundCanvas.height = 512;
  const gctx = groundCanvas.getContext('2d')!;
  gctx.fillStyle = '#181e15';
  gctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 4;
    const shade = Math.random();
    if (shade < 0.4) {
      gctx.fillStyle = 'rgba(18, 28, 16, 0.55)';
    } else if (shade < 0.75) {
      gctx.fillStyle = 'rgba(42, 34, 24, 0.45)';
    } else {
      gctx.fillStyle = 'rgba(28, 42, 24, 0.35)';
    }
    gctx.beginPath();
    gctx.arc(x, y, r, 0, Math.PI * 2);
    gctx.fill();
  }
  // Fallen pine needles
  gctx.strokeStyle = 'rgba(54, 42, 26, 0.5)';
  gctx.lineWidth = 1;
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = Math.random() * Math.PI * 2;
    gctx.beginPath();
    gctx.moveTo(x, y);
    gctx.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
    gctx.stroke();
  }

  const groundMap = new THREE.CanvasTexture(groundCanvas);
  groundMap.wrapS = THREE.RepeatWrapping;
  groundMap.wrapT = THREE.RepeatWrapping;
  groundMap.repeat.set(36, 36);
  groundMap.colorSpace = THREE.SRGBColorSpace;
  groundMap.anisotropy = maxAnisotropy;

  // Ground bump map (linear space)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 90 + Math.floor(Math.random() * 90);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const groundBump = new THREE.CanvasTexture(bumpCanvas);
  groundBump.wrapS = THREE.RepeatWrapping;
  groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(36, 36);

  // 2. Pine Bark Texture
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 256;
  barkCanvas.height = 256;
  const kctx = barkCanvas.getContext('2d')!;
  kctx.fillStyle = '#241a13';
  kctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const w = 2 + Math.random() * 5;
    kctx.fillStyle = Math.random() > 0.5 ? '#150e0a' : '#35261b';
    kctx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 240; i++) {
    kctx.fillStyle = 'rgba(10, 8, 6, 0.45)';
    kctx.fillRect(Math.random() * 256, Math.random() * 256, 10, 2);
  }
  const barkMap = new THREE.CanvasTexture(barkCanvas);
  barkMap.wrapS = THREE.RepeatWrapping;
  barkMap.wrapT = THREE.RepeatWrapping;
  barkMap.colorSpace = THREE.SRGBColorSpace;
  barkMap.anisotropy = maxAnisotropy;

  // 3. Tung Tung Sahur Carved Wooden Drum / Log Texture
  const sahurCanvas = document.createElement('canvas');
  sahurCanvas.width = 512;
  sahurCanvas.height = 512;
  const sctx = sahurCanvas.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#8d5b34');
  grad.addColorStop(0.25, '#a87143');
  grad.addColorStop(0.5, '#7e4e2a');
  grad.addColorStop(0.75, '#9f693d');
  grad.addColorStop(1, '#8d5b34');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 512, 512);

  // Fine vertical wood grain & carved rings
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 512;
    sctx.fillStyle = Math.random() > 0.5 ? 'rgba(54, 30, 14, 0.28)' : 'rgba(196, 144, 92, 0.16)';
    sctx.fillRect(x, 0, 1 + Math.random() * 2.5, 512);
  }
  // Horizontal carved kentongan bands near top/bottom
  sctx.fillStyle = 'rgba(42, 22, 10, 0.45)';
  sctx.fillRect(0, 42, 512, 10);
  sctx.fillRect(0, 452, 512, 10);

  const sahurWoodMap = new THREE.CanvasTexture(sahurCanvas);
  sahurWoodMap.colorSpace = THREE.SRGBColorSpace;
  sahurWoodMap.anisotropy = maxAnisotropy;

  return {
    groundMap,
    groundBump,
    barkMap,
    sahurWoodMap,
    dispose: () => {
      groundMap.dispose();
      groundBump.dispose();
      barkMap.dispose();
      sahurWoodMap.dispose();
    },
  };
}
