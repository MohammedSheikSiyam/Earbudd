import * as THREE from 'three';

export const COLOR_VARIANTS = {
  white: {
    id: 'white',
    label: 'Cream White',
    swatch: '#f2ede2',
    bodyColor: '#f3efe6',
    innerColor: '#e8e3d7',
    siliconeColor: '#f7f4ed',
    metalAccent: '#c4c9d0',
    contactMetal: '#d9b45a',
    grilleColor: '#23262b',
    cavityDark: '#16181c',
    seamColor: '#d8d2c5',
  },
  mint: {
    id: 'mint',
    label: 'Mint Green',
    swatch: '#a8d5be',
    bodyColor: '#b7dcc9',
    innerColor: '#a3ceb8',
    siliconeColor: '#cce7d9',
    metalAccent: '#cbd3d0',
    contactMetal: '#d9b45a',
    grilleColor: '#222b27',
    cavityDark: '#18201d',
    seamColor: '#96bfa9',
  },
  gray: {
    id: 'gray',
    label: 'Dark Gray',
    swatch: '#343840',
    bodyColor: '#31343b',
    innerColor: '#25282e',
    siliconeColor: '#282b31',
    metalAccent: '#636975',
    contactMetal: '#ddb65e',
    grilleColor: '#121417',
    cavityDark: '#0e1013',
    seamColor: '#1e2025',
  },
};

function createMicroGrainTexture(size = 256) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  // Deterministic pseudo-random subtle bead-blasted polymer grain
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(118 + rand() * 36);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  return texture;
}

function createSpeakerGrilleTextures(size = 512) {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  cCtx.fillStyle = '#2c2f36';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#e8e8e8';
  bCtx.fillRect(0, 0, size, size);

  // Hexagonal micro-perforated mesh
  const spacing = 22;
  const rowH = spacing * Math.sqrt(3) * 0.5;
  const holeR = 6.8;

  for (let row = -1; row < size / rowH + 2; row++) {
    const y = row * rowH;
    const xOffset = (row % 2) * (spacing * 0.5);
    for (let col = -1; col < size / spacing + 2; col++) {
      const x = col * spacing + xOffset;

      // Dark acoustic cavity inside each micro-hole
      cCtx.beginPath();
      cCtx.arc(x, y, holeR, 0, Math.PI * 2);
      cCtx.fillStyle = '#090a0c';
      cCtx.fill();

      // Subtle rim highlight around perforation
      cCtx.beginPath();
      cCtx.arc(x, y, holeR + 1.1, 0, Math.PI * 2);
      cCtx.strokeStyle = 'rgba(255,255,255,0.08)';
      cCtx.lineWidth = 1;
      cCtx.stroke();

      // Bump map depression
      const grad = bCtx.createRadialGradient(x, y, 0, x, y, holeR + 1.5);
      grad.addColorStop(0, '#080808');
      grad.addColorStop(0.75, '#181818');
      grad.addColorStop(1, '#e8e8e8');
      bCtx.beginPath();
      bCtx.arc(x, y, holeR + 1.5, 0, Math.PI * 2);
      bCtx.fillStyle = grad;
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(3.5, 3.5);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.5, 3.5);

  return { map, bumpMap };
}

function createUsbCTongueTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, 256, 64);

  // 12 fine gold contact pins along the USB-C tongue
  ctx.fillStyle = '#d6b057';
  const pinCount = 12;
  const margin = 24;
  const usable = 256 - margin * 2;
  const step = usable / (pinCount - 1);
  for (let i = 0; i < pinCount; i++) {
    const px = margin + i * step - 4;
    ctx.fillRect(px, 8, 8, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProductMaterials(initialVariantId = 'white') {
  const variant = COLOR_VARIANTS[initialVariantId] || COLOR_VARIANTS.white;
  const microGrain = createMicroGrainTexture();
  const grilleTextures = createSpeakerGrilleTextures();
  const usbCTexture = createUsbCTongueTexture();

  // Matte cream-white / mint / dark-gray polymer shell
  const mattePlastic = new THREE.MeshPhysicalMaterial({
    name: 'MattePlasticShell',
    color: new THREE.Color(variant.bodyColor),
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
    bumpMap: microGrain,
    bumpScale: 0.0025,
    reflectivity: 0.35,
  });

  // Slightly deeper matte liner for inside wells and lid pockets
  const innerPlastic = new THREE.MeshPhysicalMaterial({
    name: 'InnerMatteLiner',
    color: new THREE.Color(variant.innerColor),
    roughness: 0.54,
    metalness: 0.0,
    clearcoat: 0.04,
    clearcoatRoughness: 0.65,
    bumpMap: microGrain,
    bumpScale: 0.002,
  });

  // Soft-touch translucent matte silicone ear tips
  const siliconeTip = new THREE.MeshPhysicalMaterial({
    name: 'SiliconeEarTip',
    color: new THREE.Color(variant.siliconeColor),
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#ffffff'),
    transmission: 0.06,
    thickness: 0.35,
    ior: 1.41,
  });

  // Brushed aluminum/steel for hinge, USB-C bezel, and side accent
  const brushedMetal = new THREE.MeshStandardMaterial({
    name: 'BrushedMetalAccent',
    color: new THREE.Color(variant.metalAccent),
    metalness: 0.88,
    roughness: 0.28,
    bumpMap: microGrain,
    bumpScale: 0.0015,
  });

  // Gold PVD charging contacts on earbud stems & inside case pogo pins
  const chargingContact = new THREE.MeshStandardMaterial({
    name: 'GoldChargingContact',
    color: new THREE.Color(variant.contactMetal),
    metalness: 0.94,
    roughness: 0.2,
  });

  // Fine perforated speaker grille mesh
  const speakerGrille = new THREE.MeshStandardMaterial({
    name: 'FineSpeakerGrille',
    color: new THREE.Color(variant.grilleColor),
    map: grilleTextures.map,
    bumpMap: grilleTextures.bumpMap,
    bumpScale: 0.015,
    metalness: 0.65,
    roughness: 0.42,
  });

  // Deep dark recess inside USB-C cavity and nozzle interior
  const darkRecess = new THREE.MeshStandardMaterial({
    name: 'DarkRecess',
    color: new THREE.Color(variant.cavityDark),
    roughness: 0.85,
    metalness: 0.1,
  });

  // USB-C internal contact tongue
  const usbCTongue = new THREE.MeshStandardMaterial({
    name: 'UsbCTongue',
    color: usbCTexture ? new THREE.Color('#ffffff') : new THREE.Color('#23262c'),
    map: usbCTexture,
    metalness: 0.55,
    roughness: 0.35,
  });

  // Front LED status indicator diffuser
  const indicatorLed = new THREE.MeshStandardMaterial({
    name: 'IndicatorLED',
    color: new THREE.Color('#d9f5e4'),
    emissive: new THREE.Color('#34d399'),
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.0,
  });

  // Subtle seam ring / dielectric insulator
  const dielectricRing = new THREE.MeshStandardMaterial({
    name: 'DielectricSeam',
    color: new THREE.Color(variant.seamColor),
    roughness: 0.55,
    metalness: 0.05,
  });

  const all = {
    mattePlastic,
    innerPlastic,
    siliconeTip,
    brushedMetal,
    chargingContact,
    speakerGrille,
    darkRecess,
    usbCTongue,
    indicatorLed,
    dielectricRing,
  };

  function setVariant(variantId) {
    const next = COLOR_VARIANTS[variantId];
    if (!next) return;
    mattePlastic.color.set(next.bodyColor);
    innerPlastic.color.set(next.innerColor);
    siliconeTip.color.set(next.siliconeColor);
    brushedMetal.color.set(next.metalAccent);
    chargingContact.color.set(next.contactMetal);
    speakerGrille.color.set(next.grilleColor);
    darkRecess.color.set(next.cavityDark);
    dielectricRing.color.set(next.seamColor);
  }

  return { materials: all, setVariant };
}
