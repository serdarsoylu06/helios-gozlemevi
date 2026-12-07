import * as THREE from 'three';

export const TEXTURE_URLS = {
  milkyWay4k: './textures/eso_milky_way_4k.jpg',
  earthDay: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/textures/planets/earth_atmos_2048.jpg',
  earthNormal: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/textures/planets/earth_normal_2048.jpg',
  earthSpecular: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/textures/planets/earth_specular_2048.jpg',
  earthClouds: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/textures/planets/earth_clouds_1024.png',
  earthLights: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/textures/planets/earth_lights_2048.png',
  moon: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/textures/planets/moon_1024.jpg',
  mercury: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/mercurymap.jpg',
  venus: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/venusmap.jpg',
  mars: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/marsmap1k.jpg',
  jupiter: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/jupitermap.jpg',
  saturn: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/saturnmap.jpg',
  uranus: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/uranusmap.jpg',
  neptune: 'https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/neptunemap.jpg',
};

export function createCoronaGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0.0, 'rgba(255, 251, 235, 0.95)');
  grad.addColorStop(0.18, 'rgba(253, 224, 71, 0.65)');
  grad.addColorStop(0.42, 'rgba(249, 115, 22, 0.24)');
  grad.addColorStop(0.7, 'rgba(220, 38, 38, 0.06)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(canvas);
}

export function createEarthFallbackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const ocean = ctx.createLinearGradient(0, 0, 0, 512);
  ocean.addColorStop(0, '#cbd5e1');
  ocean.addColorStop(0.12, '#0c4a6e');
  ocean.addColorStop(0.5, '#075985');
  ocean.addColorStop(0.88, '#0c4a6e');
  ocean.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 1024, 512);

  const lands: [number, number, number, number, string][] = [
    [210, 150, 75, 50, '#2f6f4e'],
    [295, 315, 45, 65, '#256141'],
    [515, 145, 50, 35, '#3b7a57'],
    [530, 265, 55, 75, '#a18a52'],
    [685, 155, 105, 55, '#5a7d52'],
    [830, 355, 42, 32, '#9c6b43'],
  ];
  lands.forEach(([x, y, rx, ry, c]) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.15, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural NASA-Black-Marble-inspired continental city lights map
 * aligned with equirectangular Earth coordinates (lon -180..+180 -> x 0..1024, lat +90..-90 -> y 0..512).
 */
export function createEarthNightLightsTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 1024, 512);

  const latLonToXY = (lat: number, lon: number): [number, number] => [
    ((lon + 180) / 360) * 1024,
    ((90 - lat) / 180) * 512,
  ];

  // Major metropolitan & dense population corridors [lat, lon, radiusPx, density]
  const hubs: [number, number, number, number][] = [
    [41.0, 29.0, 16, 26],   // İstanbul & Marmara
    [39.9, 32.8, 12, 16],   // Ankara & Anadolu
    [48.8, 2.3, 28, 55],    // Western Europe
    [51.5, -0.1, 20, 40],   // UK
    [45.5, 11.5, 22, 42],   // Italy / Central Europe
    [55.7, 37.6, 22, 32],   // Moscow
    [30.0, 31.2, 14, 34],   // Nile Delta / Cairo
    [25.2, 55.3, 14, 24],   // Persian Gulf
    [28.6, 77.2, 36, 70],   // Northern India / Ganges
    [19.0, 72.8, 22, 40],   // Western India
    [31.2, 121.5, 34, 75],  // Eastern China
    [39.9, 116.4, 28, 55],  // Beijing / North China
    [35.7, 139.7, 22, 65],  // Japan / Korea
    [40.7, -74.0, 32, 70],  // US East Coast
    [41.8, -87.6, 26, 45],  // US Midwest
    [34.0, -118.2, 22, 42], // California
    [19.4, -99.1, 16, 26],  // Mexico City
    [-23.5, -46.6, 20, 32], // São Paulo / Rio
    [-34.6, -58.4, 14, 22], // Buenos Aires
    [-33.8, 151.2, 14, 22], // Sydney / SE Australia
    [-26.2, 28.0, 14, 20],  // Johannesburg
    [6.5, 3.4, 14, 22],     // Lagos / West Africa
  ];

  hubs.forEach(([lat, lon, spread, count], hIdx) => {
    const [cx, cy] = latLonToXY(lat, lon);
    // Soft regional glow
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, spread);
    glow.addColorStop(0, 'rgba(255, 205, 110, 0.55)');
    glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.18)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, spread, 0, Math.PI * 2);
    ctx.fill();

    // Individual sparkling city dots
    for (let i = 0; i < count; i++) {
      const seed = hIdx * 100 + i;
      const a = ((Math.sin(seed * 12.9898) * 43758.5453) % 1 + 1) % 1 * Math.PI * 2;
      const r = Math.pow(((Math.sin(seed * 78.233) * 24634.6345) % 1 + 1) % 1, 0.65) * spread;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.72;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 244, 200, 0.95)' : 'rgba(251, 191, 36, 0.75)';
      ctx.fillRect(px, py, 1.8, 1.8);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCalendarDialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const cx = 512;
  const cy = 512;

  // CircleGeometry rotated -PI/2 around X maps canvas angle 0 (+X) -> world +X (March 21)
  // and angle -PI/2 (12 o'clock, +Y) -> world -Z (June 21, +90° CCW orbit).
  const dayToAngle = (d: number) => -(d / 365.25) * Math.PI * 2;

  // Transparent background for sleek holographic glass ring
  ctx.clearRect(0, 0, 1024, 1024);

  // Subtle smoked obsidian ring backdrop (hollow center)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 502, 0, Math.PI * 2);
  ctx.arc(cx, cy, 286, 0, Math.PI * 2, true);
  const ringBg = ctx.createRadialGradient(cx, cy, 286, cx, cy, 502);
  ringBg.addColorStop(0, 'rgba(5, 9, 20, 0.25)');
  ringBg.addColorStop(0.55, 'rgba(6, 11, 24, 0.56)');
  ringBg.addColorStop(1, 'rgba(10, 16, 34, 0.72)');
  ctx.fillStyle = ringBg;
  ctx.fill();
  ctx.restore();

  // Concentric hairline golden rings
  const ringRadii: [number, string, number][] = [
    [500, 'rgba(232, 184, 90, 0.78)', 2.5],
    [470, 'rgba(232, 184, 90, 0.22)', 1.2],
    [388, 'rgba(232, 184, 90, 0.34)', 1.5],
    [290, 'rgba(232, 184, 90, 0.52)', 1.8],
  ];
  ringRadii.forEach(([r, col, lw]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.stroke();
  });

  // 144 fine ecliptic degree ticks around outer bezel
  for (let i = 0; i < 144; i++) {
    const angle = (i / 144) * Math.PI * 2;
    const isMajor = i % 12 === 0;
    const isMid = i % 3 === 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(isMajor ? 470 : isMid ? 480 : 488, 0);
    ctx.lineTo(498, 0);
    ctx.strokeStyle = isMajor
      ? 'rgba(232, 184, 90, 0.85)'
      : isMid
        ? 'rgba(203, 213, 225, 0.35)'
        : 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.stroke();
    ctx.restore();
  }

  // Delicate luminous season arcs (no heavy solid pie fills)
  const seasons = [
    { name: 'İLKBAHAR', accent: 'rgba(74, 222, 128, 0.78)', tint: 'rgba(74, 222, 128, 0.08)', startDay: 0, endDay: 92 },
    { name: 'YAZ', accent: 'rgba(251, 191, 36, 0.82)', tint: 'rgba(251, 191, 36, 0.09)', startDay: 92, endDay: 186 },
    { name: 'SONBAHAR', accent: 'rgba(251, 146, 60, 0.78)', tint: 'rgba(251, 146, 60, 0.08)', startDay: 186, endDay: 275 },
    { name: 'KIŞ', accent: 'rgba(56, 189, 248, 0.78)', tint: 'rgba(56, 189, 248, 0.08)', startDay: 275, endDay: 365.25 },
  ];

  seasons.forEach((s) => {
    const aStart = dayToAngle(s.startDay);
    const aEnd = dayToAngle(s.endDay);

    // Whisper-thin translucent tint band
    ctx.beginPath();
    ctx.arc(cx, cy, 386, aEnd, aStart);
    ctx.arc(cx, cy, 292, aStart, aEnd, true);
    ctx.closePath();
    ctx.fillStyle = s.tint;
    ctx.fill();

    // Crisp luminous outer arc line
    ctx.beginPath();
    ctx.arc(cx, cy, 386, aEnd + 0.015, aStart - 0.015);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = s.accent;
    ctx.stroke();

    // Cardinal equinox / solstice divider ray
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aStart);
    ctx.beginPath();
    ctx.moveTo(290, 0);
    ctx.lineTo(498, 0);
    ctx.strokeStyle = 'rgba(232, 184, 90, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Season label
    const midAngle = dayToAngle((s.startDay + s.endDay) / 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(midAngle + Math.PI / 2);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.font = '600 18px Space Grotesk, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.name, 0, -332);
    ctx.restore();
  });

  const monthSectors = [
    { name: 'NİS', start: 11, end: 41 },
    { name: 'MAY', start: 41, end: 72 },
    { name: 'HAZ', start: 72, end: 102 },
    { name: 'TEM', start: 102, end: 133 },
    { name: 'AĞU', start: 133, end: 164 },
    { name: 'EYL', start: 164, end: 194 },
    { name: 'EKİ', start: 194, end: 225 },
    { name: 'KAS', start: 225, end: 255 },
    { name: 'ARA', start: 255, end: 286 },
    { name: 'OCA', start: 286, end: 317 },
    { name: 'ŞUB', start: 317, end: 345 },
    { name: 'MAR', start: 345, end: 376.25 },
  ];

  monthSectors.forEach((m) => {
    const angle = dayToAngle(m.start);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(390, 0);
    ctx.lineTo(468, 0);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    const midAngle = dayToAngle((m.start + m.end) / 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(midAngle + Math.PI / 2);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
    ctx.font = '500 20px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(m.name, 0, -422);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLensFlareTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  // Soft golden core
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 180);
  core.addColorStop(0.0, 'rgba(255, 253, 240, 0.72)');
  core.addColorStop(0.2, 'rgba(253, 224, 71, 0.25)');
  core.addColorStop(0.55, 'rgba(249, 115, 22, 0.06)');
  core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal anamorphic streak
  const streak = ctx.createLinearGradient(0, cy, 512, cy);
  streak.addColorStop(0.0, 'rgba(251, 191, 36, 0)');
  streak.addColorStop(0.32, 'rgba(253, 224, 71, 0.14)');
  streak.addColorStop(0.5, 'rgba(255, 251, 235, 0.45)');
  streak.addColorStop(0.68, 'rgba(253, 224, 71, 0.14)');
  streak.addColorStop(1.0, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, cy - 3, 512, 6);

  // 4 delicate diffraction spikes
  [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].forEach((ang, idx) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const len = idx < 2 ? 220 : 125;
    const g = ctx.createLinearGradient(-len, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, idx < 2 ? 'rgba(255,250,220,0.32)' : 'rgba(253,224,71,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-len, -1.5, len * 2, 3);
    ctx.restore();
  });

  return new THREE.CanvasTexture(canvas);
}

/**
 * Rich Deep-Space Milky Way Galactic Band, Glowing Amber/Magenta Core, Dark Dust Rifts & Distant Spiral Galaxies
 */
export function createMilkyWaySkyboxTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian space base with subtle warm-indigo depth gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 2048, 1024);
  baseGrad.addColorStop(0, '#020308');
  baseGrad.addColorStop(0.5, '#040611');
  baseGrad.addColorStop(1, '#010206');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 2048, 1024);

  let rng = 4242;
  const nextRand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  const bandY = (t: number) => 512 + Math.sin(t * Math.PI * 2 + 0.55) * 215;

  // 1. Outer soft indigo/violet & warm amber nebula clouds along the galactic plane
  for (let i = 0; i < 320; i++) {
    const t = i / 320;
    const x = t * 2048;
    const spread = (nextRand() + nextRand() - 1) * 145;
    const y = bandY(t) + spread;
    const r = 75 + nextRand() * 155;

    const coreProximity = Math.max(0, 1 - Math.abs(t - 0.53) / 0.24);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);

    if (coreProximity > 0.25 && i % 2 === 0) {
      // Bright amber-orange & rose galactic bulge (like IMG_8688.PNG)
      const a = (0.08 + coreProximity * 0.16).toFixed(3);
      g.addColorStop(0, `rgba(245, 148, 66, ${a})`);
      g.addColorStop(0.42, `rgba(190, 75, 130, ${(Number(a) * 0.52).toFixed(3)})`);
      g.addColorStop(0.75, 'rgba(49, 46, 129, 0.035)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (i % 4 === 0) {
      g.addColorStop(0, 'rgba(168, 85, 247, 0.095)');
      g.addColorStop(0.5, 'rgba(59, 130, 246, 0.048)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(234, 138, 68, 0.075)');
      g.addColorStop(0.55, 'rgba(88, 28, 135, 0.04)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      g.addColorStop(0, 'rgba(96, 165, 250, 0.075)');
      g.addColorStop(0.5, 'rgba(30, 41, 88, 0.045)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Concentrated glowing star-forming knots inside the Milky Way band
  for (let i = 0; i < 85; i++) {
    const t = nextRand();
    const x = t * 2048;
    const y = bandY(t) + (nextRand() - 0.5) * 68;
    const r = 14 + nextRand() * 34;
    const isWarm = Math.abs(t - 0.53) < 0.22 || i % 3 === 0;
    const knot = ctx.createRadialGradient(x, y, 0, x, y, r);
    knot.addColorStop(0, isWarm ? 'rgba(255, 210, 140, 0.28)' : 'rgba(191, 219, 254, 0.24)');
    knot.addColorStop(0.45, isWarm ? 'rgba(234, 88, 12, 0.11)' : 'rgba(147, 51, 234, 0.1)');
    knot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = knot;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Dense unresolved galactic starlight dust speckles (4,800 fine stars)
  for (let i = 0; i < 4800; i++) {
    const t = nextRand();
    const offsetNorm = nextRand() + nextRand() - 1;
    const x = t * 2048;
    const y = bandY(t) + offsetNorm * 155;
    const size = i % 11 === 0 ? 1.6 : 0.9;
    const alpha = 0.08 + (1 - Math.abs(offsetNorm)) * 0.28;
    const paletteRoll = i % 5;
    ctx.fillStyle =
      paletteRoll === 0
        ? `rgba(255, 228, 175, ${alpha.toFixed(2)})`
        : paletteRoll === 1
          ? `rgba(244, 180, 210, ${(alpha * 0.85).toFixed(2)})`
          : `rgba(210, 230, 255, ${alpha.toFixed(2)})`;
    ctx.fillRect(x, y, size, size);
  }

  // 4. Dramatic Dark Cosmic Dust Filaments (Great Rift) carving contrast through the bright core
  for (let i = 0; i < 150; i++) {
    const t = i / 150;
    const x = t * 2048;
    const y = bandY(t) + Math.sin(i * 1.45) * 18 + (nextRand() - 0.5) * 16;
    const rx = 26 + nextRand() * 48;
    const ry = 12 + nextRand() * 24;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.cos(t * Math.PI * 2 + 0.55) * 0.42);
    const d = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    d.addColorStop(0, 'rgba(2, 3, 8, 0.74)');
    d.addColorStop(0.55, 'rgba(3, 5, 12, 0.34)');
    d.addColorStop(1, 'rgba(2, 3, 8, 0)');
    ctx.fillStyle = d;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Distant Background Spiral Galaxies (Andromeda / Triangulum style tilted discs)
  const distantGalaxies: [number, number, number, number, string][] = [
    [340, 215, 34, -0.45, 'rgba(253, 224, 171, 0.65)'],
    [1560, 770, 42, 0.38, 'rgba(244, 212, 178, 0.72)'],
    [1790, 240, 26, -0.62, 'rgba(191, 219, 254, 0.55)'],
    [680, 825, 30, 0.52, 'rgba(233, 213, 255, 0.58)'],
    [1180, 185, 24, 0.24, 'rgba(254, 215, 170, 0.52)'],
  ];
  distantGalaxies.forEach(([gx, gy, gr, rot, coreCol]) => {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rot);
    ctx.scale(1, 0.38);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
    halo.addColorStop(0, 'rgba(255, 250, 235, 0.92)');
    halo.addColorStop(0.25, coreCol);
    halo.addColorStop(0.65, 'rgba(147, 197, 253, 0.14)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Subtle Golden Protoplanetary / Zodiacal Solar Dust Swirl Disc Texture (inspired by IMG_8688.PNG)
 */
export function createEclipticDustDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const cx = 512;
  const cy = 512;

  ctx.clearRect(0, 0, 1024, 1024);

  // Soft warm golden zodiacal glow + delicate gossamer dust wisps (inspired by IMG_8688.PNG)
  const radial = ctx.createRadialGradient(cx, cy, 28, cx, cy, 500);
  radial.addColorStop(0.0, 'rgba(251, 191, 36, 0.28)');
  radial.addColorStop(0.18, 'rgba(234, 138, 46, 0.14)');
  radial.addColorStop(0.45, 'rgba(180, 105, 55, 0.055)');
  radial.addColorStop(0.75, 'rgba(96, 125, 190, 0.02)');
  radial.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 1024, 1024);

  // Soft wide gossamer dust bands instead of sharp rings
  for (let i = 0; i < 18; i++) {
    const r = 74 + i * 22;
    ctx.beginPath();
    ctx.arc(cx, cy, r, (i * 1.1) % (Math.PI * 2), (i * 1.1) % (Math.PI * 2) + Math.PI * 1.25);
    ctx.strokeStyle =
      i < 7
        ? 'rgba(251, 191, 36, 0.045)'
        : i < 13
          ? 'rgba(217, 149, 82, 0.03)'
          : 'rgba(148, 163, 184, 0.018)';
    ctx.lineWidth = 10 + (i % 4) * 3;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Photorealistic Deep-Field Edge-On / Inclined Spiral Galaxy Texture (Andromeda M31 / Sombrero M104 style):
 * - Pinpoint bright stellar nucleus, soft gossamer elliptical stellar disc, and delicate dark equatorial dust lane
 * - No cartoonish thick S-arms
 */
export function createSpiralGalaxySpriteTexture(warmTint = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  ctx.clearRect(0, 0, 256, 256);

  // 1. Inclined elliptical galactic disc (aspect 1 : 0.26 like distant Andromeda in IMG_8688.PNG)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.0, 0.26);

  const outerDisc = ctx.createRadialGradient(0, 0, 2, 0, 0, 118);
  outerDisc.addColorStop(0.0, 'rgba(255, 250, 238, 0.92)');
  outerDisc.addColorStop(0.18, warmTint ? 'rgba(251, 207, 145, 0.58)' : 'rgba(191, 219, 254, 0.56)');
  outerDisc.addColorStop(0.48, warmTint ? 'rgba(180, 140, 195, 0.16)' : 'rgba(125, 165, 235, 0.16)');
  outerDisc.addColorStop(0.82, 'rgba(71, 85, 135, 0.04)');
  outerDisc.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = outerDisc;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();

  // Subtle concentric star-forming ring glow
  ctx.strokeStyle = warmTint ? 'rgba(253, 224, 171, 0.16)' : 'rgba(186, 230, 253, 0.18)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle dark dust lane silhouette along the near edge
  const dustLane = ctx.createLinearGradient(0, 4, 0, 24);
  dustLane.addColorStop(0, 'rgba(2, 4, 10, 0)');
  dustLane.addColorStop(0.5, 'rgba(2, 4, 10, 0.42)');
  dustLane.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = dustLane;
  ctx.fillRect(-76, 4, 152, 18);
  ctx.restore();

  // 2. Crisp spherical central galactic bulge (pinpoint bright core)
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 24);
  core.addColorStop(0.0, 'rgba(255, 255, 250, 0.98)');
  core.addColorStop(0.3, warmTint ? 'rgba(253, 215, 150, 0.55)' : 'rgba(219, 234, 254, 0.55)');
  core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createUranusRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(103, 232, 249, 0)');
  grad.addColorStop(0.18, 'rgba(165, 243, 252, 0.25)');
  grad.addColorStop(0.24, 'rgba(165, 243, 252, 0.04)');
  grad.addColorStop(0.45, 'rgba(103, 232, 249, 0.32)');
  grad.addColorStop(0.52, 'rgba(103, 232, 249, 0.04)');
  grad.addColorStop(0.82, 'rgba(207, 250, 254, 0.48)');
  grad.addColorStop(0.89, 'rgba(207, 250, 254, 0.12)');
  grad.addColorStop(1.0, 'rgba(103, 232, 249, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlanetBumpTexture(key: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 1024, 512);

  const count = key === 'mercury' || key === 'moon' ? 220 : 120;
  for (let i = 0; i < count; i++) {
    const x = ((i * 173.3) % 980) + 22;
    const y = ((i * 91.7) % 450) + 31;
    const r = 4 + (i % 24);
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(30,30,30,0.65)');
    g.addColorStop(0.75, 'rgba(215,215,215,0.55)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (key === 'mars') {
    // Valles Marineris canyon scar
    ctx.strokeStyle = 'rgba(20, 20, 20, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(390, 275);
    ctx.quadraticCurveTo(460, 288, 540, 272);
    ctx.stroke();
  }

  return new THREE.CanvasTexture(canvas);
}

export function createDetailedPlanetTexture(key: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<string, string[]> = {
    mercury: ['#52525b', '#8c8a84', '#a8a29e', '#3f3f46'],
    venus: ['#9a5b13', '#d49a45', '#f3d18c', '#b46c1c'],
    mars: ['#6b2714', '#b84623', '#d96b38', '#8a3419'],
    jupiter: ['#7c4a21', '#c78c52', '#f3dfc1', '#a65c2e'],
    saturn: ['#92743b', '#d4b46a', '#f2e0ad', '#b3904c'],
    uranus: ['#1e7c8c', '#67d4e0', '#a5edf5', '#2c9aa8'],
    neptune: ['#162c6e', '#2452b8', '#4178e8', '#1b3d8f'],
    moon: ['#64748b', '#94a3b8', '#cbd5e1', '#475569'],
  };
  const pal = palettes[key] || palettes.moon;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, pal[0]);
  grad.addColorStop(0.22, pal[1]);
  grad.addColorStop(0.5, pal[2]);
  grad.addColorStop(0.78, pal[1]);
  grad.addColorStop(1, pal[0]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Turbulent atmospheric jet streams for gas & ice giants + Venus
  if (['jupiter', 'saturn', 'venus', 'uranus', 'neptune'].includes(key)) {
    const bandCount = key === 'jupiter' ? 34 : key === 'saturn' ? 24 : 16;
    for (let i = 0; i < bandCount; i++) {
      const yBase = (i / bandCount) * 512;
      const h = 512 / bandCount;
      ctx.beginPath();
      ctx.moveTo(0, yBase);
      for (let x = 0; x <= 1024; x += 32) {
        const wave = Math.sin((x / 1024) * Math.PI * 4 + i * 1.1) * (key === 'jupiter' ? 5.5 : 2.5);
        ctx.lineTo(x, yBase + wave);
      }
      ctx.lineTo(1024, yBase + h);
      ctx.lineTo(0, yBase + h);
      ctx.closePath();
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 250, 235, 0.16)'
          : i % 3 === 1
            ? 'rgba(15, 23, 42, 0.15)'
            : 'rgba(180, 90, 30, 0.12)';
      ctx.fill();
    }
  }

  // Surface features: craters / dark basalt plains / atmospheric storms
  const featureCount = key === 'mercury' || key === 'moon' ? 180 : key === 'mars' ? 95 : 42;
  for (let i = 0; i < featureCount; i++) {
    const x = ((i * 137.5) % 980) + 22;
    const y = ((i * 73.1) % 440) + 36;
    const rx = 6 + (i % 26);
    const ry = key === 'jupiter' || key === 'saturn' ? rx * 0.28 : rx * 0.85;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    if (i % 2 === 0) {
      g.addColorStop(0, 'rgba(10, 12, 20, 0.28)');
      g.addColorStop(1, 'rgba(10, 12, 20, 0)');
    } else {
      g.addColorStop(0, 'rgba(255, 250, 240, 0.22)');
      g.addColorStop(1, 'rgba(255, 250, 240, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (key === 'mars') {
    // Dark Syrtis Major & Valles Marineris rift + polar ice caps
    ctx.strokeStyle = 'rgba(58, 18, 10, 0.65)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(390, 275);
    ctx.quadraticCurveTo(460, 288, 540, 272);
    ctx.stroke();

    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.fillRect(0, 0, 1024, 22);
    ctx.fillRect(0, 492, 1024, 20);
  }

  if (key === 'jupiter') {
    // Great Red Spot with swirling inner vortex
    const spot = ctx.createRadialGradient(520, 325, 6, 520, 325, 72);
    spot.addColorStop(0, '#7f1d1d');
    spot.addColorStop(0.45, '#dc2626');
    spot.addColorStop(0.78, '#ea580c');
    spot.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.ellipse(520, 325, 72, 40, -0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  if (key === 'neptune') {
    // Great Dark Spot + bright methane cirrus streaks
    const darkSpot = ctx.createRadialGradient(420, 290, 4, 420, 290, 42);
    darkSpot.addColorStop(0, 'rgba(15, 23, 66, 0.85)');
    darkSpot.addColorStop(1, 'rgba(15, 23, 66, 0)');
    ctx.fillStyle = darkSpot;
    ctx.beginPath();
    ctx.ellipse(420, 290, 42, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.fillRect(405, 266, 48, 4);
    ctx.fillRect(680, 195, 72, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createSaturnRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, 'rgba(202, 138, 4, 0.0)');
  grad.addColorStop(0.12, 'rgba(217, 179, 106, 0.35)');
  grad.addColorStop(0.28, 'rgba(253, 230, 138, 0.88)');
  grad.addColorStop(0.54, 'rgba(234, 179, 8, 0.82)');
  grad.addColorStop(0.60, 'rgba(15, 23, 42, 0.05)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.05)');
  grad.addColorStop(0.70, 'rgba(245, 208, 130, 0.72)');
  grad.addColorStop(0.92, 'rgba(217, 179, 106, 0.42)');
  grad.addColorStop(1.0, 'rgba(217, 179, 106, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
