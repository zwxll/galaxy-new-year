const FINALE = 6.8;
const LAUNCH = 0.78;
const TEXT_SECONDS = 4;
const TAU = Math.PI * 2;
const GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;
const unit = (value) => Math.max(0, Math.min(1, value));
const clean = (value, max) => Array.from((value || '').trim().replace(/\s+/g, ' ')).slice(0, max).join('');

// 8 HDR-inspired pyrotechnic palettes adapted from cccwinp/flight-to-2027 (CC-BY-NC-SA-4.0)
const PYRO_PALETTES = {
  kamuroGold:    { core: '#fffef6', head: '#ffe6a6', tail: '#e8751a' },
  crimsonGold:   { core: '#fff2ee', head: '#ff4a5e', tail: '#d97706' },
  sapphireCyan:  { core: '#e8fffe', head: '#42eedc', tail: '#2563eb' },
  sakuraRose:    { core: '#fff2f8', head: '#ff84bc', tail: '#e11d6e' },
  amethystGold:  { core: '#faf2ff', head: '#c27dfc', tail: '#ee8e18' },
  emeraldGold:   { core: '#ecfdf5', head: '#4ee896', tail: '#ee8e18' },
  emeraldJade:   { core: '#f2fff8', head: '#3cf578', tail: '#12a84a' },
  royalViolet:   { core: '#fff2ff', head: '#e45cff', tail: '#8b2cf5' },
  amberCopper:   { core: '#fff4d6', head: '#ffa442', tail: '#c83d10' },
  titaniumWhite: { core: '#ffffff', head: '#fff6e2', tail: '#dc9440' },
};

const PALETTE_KEYS = Object.keys(PYRO_PALETTES);
const GOLD = PYRO_PALETTES.kamuroGold.head;
const IVORY = PYRO_PALETTES.titaniumWhite.head;

// Module-level scratch buffers for zero-allocation batched rendering
const DEPTH_ALPHA = [0.55, 0.85, 1.18];
const DEPTH_WIDTH = [0.72, 1.0, 1.32];
const TEXT_PASS_ALPHA = [0.55, 0.82, 1.0];
const _headBatches = new Map();
const _tailBatches = new Map();
const _streakBuf = [];
const _textBuckets = [[], [], []];

function getBucketGroup(map, color) {
  let group = map.get(color);
  if (!group) {
    group = [[], [], []];
    map.set(color, group);
  }
  return group;
}

// One audible cue per volley, including the synchronized final barrage.
export function planShow(compact) {
  const shells = [];
  const add = (start, x, y, size, style, paletteKey, pistilKey, big = false) => {
    const pal = PYRO_PALETTES[paletteKey] || PYRO_PALETTES.kamuroGold;
    const pis = PYRO_PALETTES[pistilKey] || PYRO_PALETTES.titaniumWhite;
    const audible = !shells.some(s => s.start === start);
    shells.push({
      start,
      x,
      y,
      size: compact ? size * 0.90 : size,
      style,
      palette: paletteKey,
      pistil: pistilKey,
      color: pal.head,
      core: pis.head,
      audible,
      big,
    });
  };

  // Opening pair: crisp white/violet chrysanthemum + crimson Saturn ring + emerald chrysanthemum
  add(0.76, 0.28, 0.36, 0.37, 'chrysanthemum', 'titaniumWhite', 'royalViolet');
  add(0.76, 0.74, 0.30, 0.34, 'saturnRing', 'crimsonGold', 'titaniumWhite');
  add(1.42, 0.50, 0.25, 0.36, 'chrysanthemum', 'emeraldJade', 'kamuroGold');

  // Sweeping multi-color arc featuring heart, star, senrin, and willow patterns
  const arcStyles = ['heartBurst', 'starburst', 'senrin', 'kamuroWillow', 'heartBurst'];
  const arcPals = ['amethystGold', 'crimsonGold', 'kamuroGold', 'emeraldJade', 'sapphireCyan'];
  for (let i = 0; i < 5; i++) {
    add(
      1.95 + 0.20 * i,
      0.10 + i * 0.20,
      0.56 - 0.14 * Math.sin((i * Math.PI) / 4),
      0.28,
      arcStyles[i],
      arcPals[i],
      PALETTE_KEYS[(i + 3) % PALETTE_KEYS.length]
    );
  }

  // Mid-show grand 3-shell volley
  add(3.22, 0.50, 0.33, 0.44, 'kamuroWillow', 'kamuroGold', 'crimsonGold', true);
  add(3.22, 0.16, 0.39, 0.33, 'chrysanthemum', 'emeraldJade', 'sapphireCyan');
  add(3.22, 0.84, 0.39, 0.33, 'saturnRing', 'crimsonGold', 'kamuroGold');

  // Twin sweeping 3D bouquet & heart bursts
  add(4.02, 0.32, 0.24, 0.34, 'senrin', 'sapphireCyan', 'titaniumWhite');
  add(4.20, 0.68, 0.26, 0.34, 'heartBurst', 'sakuraRose', 'kamuroGold');

  // Clean rising buildup + solo bridge shell (14 audible volleys total)
  for (let i = 0; i < 2; i++) {
    const start = 4.92 + i * 0.46;
    const y = 0.50 - i * 0.16;
    add(start, 0.18 + i * 0.12, y, 0.30 + i * 0.03, i === 0 ? 'crackle' : 'starburst', ['crimsonGold', 'emeraldJade'][i], 'kamuroGold');
    add(start, 0.82 - i * 0.12, y, 0.30 + i * 0.03, i === 0 ? 'kamuroWillow' : 'chrysanthemum', ['sapphireCyan', 'royalViolet'][i], 'titaniumWhite');
  }
  add(5.84, 0.50, 0.22, 0.31, 'crackle', 'amberCopper', 'titaniumWhite');

  // Grand synchronized 3D barrage with colossal center grandCorona covering the entire blessing text
  add(FINALE, 0.50, 0.49, 0.76, 'grandCorona', 'kamuroGold', 'royalViolet', true);
  for (const side of [-1, 1]) {
    const left = side < 0;
    add(FINALE, 0.5 + side * 0.36, 0.27, 0.36, left ? 'chrysanthemum' : 'senrin', left ? 'emeraldJade' : 'titaniumWhite', left ? 'kamuroGold' : 'royalViolet');
    add(FINALE, 0.5 + side * 0.38, 0.65, 0.34, left ? 'saturnRing' : 'starburst', left ? 'crimsonGold' : 'sapphireCyan', 'titaniumWhite');
  }
  const fans = compact ? 4 : 5;
  const fanPals = ['sakuraRose', 'kamuroGold', 'emeraldJade', 'royalViolet', 'sapphireCyan'];
  for (let i = 0; i < fans; i++) {
    add(FINALE, (i + 0.5) / fans, 0.99, 0.35, 'fan', fanPals[i % fanPals.length], 'titaniumWhite');
  }
  return shells;
}

function makeGlowSprite(color, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.12, IVORY);
  glow.addColorStop(0.26, color);
  glow.addColorStop(0.52, color + '44');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function spark(ctx, sprite, x, y, r) {
  ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
}

function rotate3D(vx, vy, vz, ax, ay, az) {
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const y1 = vy * cx - vz * sx;
  const z1 = vy * sx + vz * cx;
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const x2 = vx * cy + z1 * sy;
  const z2 = -vx * sy + z1 * cy;
  const cz = Math.cos(az), sz = Math.sin(az);
  return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
}

function starsFor(shell, compact) {
  const { style, size, start } = shell;
  const pal = PYRO_PALETTES[shell.palette] || PYRO_PALETTES.kamuroGold;
  const pis = PYRO_PALETTES[shell.pistil] || PYRO_PALETTES.titaniumWhite;
  const density = (compact ? 0.72 : 1.0) * 0.85;
  const stars = [];
  const pushStar = (vx, vy, vz, p, extra = {}) => {
    const seed = Math.random();
    stars.push({
      vx,
      vy,
      vz,
      ox: extra.ox || 0,
      oy: extra.oy || 0,
      oz: extra.oz || 0,
      delay: extra.delay || 0,
      seed,
      headColor: p.head,
      tailColor: p.tail,
      coreColor: p.core,
      strobe: Boolean(extra.strobe),
      sizeMul: extra.sizeMul ?? 1.0,
      life: extra.life ?? ((1.20 + Math.random() * 0.62) + (start === FINALE ? 0.42 : 0)),
      split: extra.split || 0,
    });
  };

  if (style === 'fan') {
    const count = Math.round(58 * density * (size / 0.35));
    const branches = 7;
    for (let i = 0; i < count; i++) {
      const b = i % branches;
      const angle = -Math.PI / 2 + (b - 3) * 0.28 + (Math.random() - 0.5) * 0.08;
      const sp = 0.64 + Math.random() * 0.62;
      const vz = (Math.random() - 0.5) * 0.42;
      pushStar(Math.cos(angle) * sp, Math.sin(angle) * sp, vz, i % 4 === 0 ? pis : pal, {
        life: 1.25 + Math.random() * 0.58 + (start === FINALE ? 0.35 : 0),
        strobe: i % 5 === 0,
        sizeMul: 0.94,
      });
    }
  } else if (style === 'kamuroWillow') {
    const count = Math.round(125 * density * Math.min(1.22, size / 0.38));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / Math.max(1, count - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO + (Math.random() - 0.5) * 0.14;
      const inner = i % 4 === 0;
      const sp = inner ? 0.46 + Math.random() * 0.16 : 0.84 + Math.random() * 0.22;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, inner ? pis : pal, {
        life: 1.75 + Math.random() * 0.60 + (start === FINALE ? 0.45 : 0),
        strobe: i % 3 === 0,
        sizeMul: inner ? 0.88 : 1.08,
      });
    }
  } else if (style === 'grandCorona') {
    // Layer 1: Colossal outer kamuro/white canopy sweeping past the entire finale text
    const outerN = Math.round(132 * density);
    for (let i = 0; i < outerN; i++) {
      const y = 1 - (i / Math.max(1, outerN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO + (Math.random() - 0.5) * 0.08;
      const sp = 0.94 + Math.random() * 0.20;
      const pOuter = i % 3 === 0 ? PYRO_PALETTES.titaniumWhite : pal;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, pOuter, {
        life: 2.45 + Math.random() * 0.70,
        strobe: i % 3 === 0,
        split: i % 5 === 0 ? 1.15 + Math.random() * 0.40 : 0,
        sizeMul: 1.18,
      });
    }
    // Layer 2: Crisp mid-ring multi-color chrysanthemum halo
    const midPals = [PYRO_PALETTES.emeraldJade, PYRO_PALETTES.sakuraRose, PYRO_PALETTES.sapphireCyan];
    const midN = Math.round(76 * density);
    for (let i = 0; i < midN; i++) {
      const y = 1 - (i / Math.max(1, midN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO;
      const sp = 0.68 + Math.random() * 0.08;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, midPals[i % midPals.length], {
        life: 2.10 + Math.random() * 0.55,
        sizeMul: 1.08,
      });
    }
    // Layer 3: Vivid inner violet/white pistil sphere
    const innerN = Math.round(48 * density);
    for (let i = 0; i < innerN; i++) {
      const y = 1 - (i / Math.max(1, innerN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO;
      const sp = 0.38 + Math.random() * 0.08;
      const pIn = i % 2 === 0 ? pis : PYRO_PALETTES.titaniumWhite;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, pIn, {
        life: 1.95 + Math.random() * 0.45,
        strobe: i % 2 === 0,
        sizeMul: 0.96,
      });
    }
    // Layer 4: Tilted equatorial golden-crimson Saturn ring
    const ringN = Math.round(48 * density);
    for (let i = 0; i < ringN; i++) {
      const a = (i / Math.max(1, ringN)) * TAU;
      const sp = 0.86;
      const [vx, vy, vz] = rotate3D(Math.cos(a) * sp, (Math.random() - 0.5) * 0.025, Math.sin(a) * sp, 0.42, 0.25, -0.32);
      pushStar(vx, vy, vz, i % 2 === 0 ? PYRO_PALETTES.crimsonGold : pal, {
        life: 2.15 + Math.random() * 0.45,
        sizeMul: 1.10,
      });
    }
  } else if (style === 'chrysanthemum') {
    const outerN = Math.round(108 * density * Math.min(1.22, size / 0.36));
    for (let i = 0; i < outerN; i++) {
      const y = 1 - (i / Math.max(1, outerN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO + (Math.random() - 0.5) * 0.05;
      const sp = 0.95 + Math.random() * 0.06;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, pal, {
        life: 1.38 + Math.random() * 0.48 + (start === FINALE ? 0.40 : 0),
        sizeMul: 1.08,
      });
    }
    const innerN = Math.round(52 * density);
    for (let i = 0; i < innerN; i++) {
      const y = 1 - (i / Math.max(1, innerN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO + (Math.random() - 0.5) * 0.12;
      const sp = 0.46 + Math.random() * 0.08;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, pis, {
        life: 1.28 + Math.random() * 0.42 + (start === FINALE ? 0.35 : 0),
        strobe: i % 3 === 0,
        sizeMul: 0.94,
      });
    }
  } else if (style === 'saturnRing') {
    const ax = 0.44 + (Math.random() - 0.5) * 0.55;
    const ay = (Math.random() - 0.5) * 0.9;
    const az = (Math.random() - 0.5) * 0.85;
    const ringN = Math.round(80 * density);
    for (let i = 0; i < ringN; i++) {
      const a = (i / Math.max(1, ringN)) * TAU;
      const sp = 0.96 + (Math.random() - 0.5) * 0.03;
      const [vx, vy, vz] = rotate3D(Math.cos(a) * sp, (Math.random() - 0.5) * 0.04, Math.sin(a) * sp, ax, ay, az);
      pushStar(vx, vy, vz, pal, {
        life: 1.42 + Math.random() * 0.42 + (start === FINALE ? 0.40 : 0),
        sizeMul: 1.06,
      });
    }
    const coreN = Math.round(52 * density);
    for (let i = 0; i < coreN; i++) {
      const y = 1 - (i / Math.max(1, coreN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO;
      const sp = 0.44 + Math.random() * 0.14;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, pis, {
        life: 1.38 + Math.random() * 0.42 + (start === FINALE ? 0.40 : 0),
        strobe: i % 3 === 0,
        sizeMul: 0.94,
      });
    }
  } else if (style === 'heartBurst') {
    const tiltY = (Math.random() - 0.5) * 0.48;
    const tiltZ = (Math.random() - 0.5) * 0.25;
    const outerN = Math.round(76 * density);
    for (let i = 0; i < outerN; i++) {
      const t = (i / Math.max(1, outerN)) * TAU;
      const hx = 16 * Math.pow(Math.sin(t), 3) / 16.5;
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16.5;
      const hz = (Math.random() - 0.5) * 0.16;
      const [vx, vy, vz] = rotate3D(hx, hy, hz, 0, tiltY, tiltZ);
      pushStar(vx, vy, vz, pal, {
        life: 1.48 + Math.random() * 0.42 + (start === FINALE ? 0.40 : 0),
        strobe: i % 4 === 0,
        sizeMul: 1.08,
      });
    }
    const innerN = Math.round(34 * density);
    for (let i = 0; i < innerN; i++) {
      const t = Math.random() * TAU;
      const shell = 0.45 + Math.random() * 0.34;
      const hx = (16 * Math.pow(Math.sin(t), 3) / 16.5) * shell;
      const hy = (-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16.5) * shell;
      const hz = (Math.random() - 0.5) * 0.30 * shell;
      const [vx, vy, vz] = rotate3D(hx, hy, hz, 0, tiltY, tiltZ);
      pushStar(vx, vy, vz, pis, {
        life: 1.30 + Math.random() * 0.40 + (start === FINALE ? 0.35 : 0),
        strobe: true,
        sizeMul: 0.88,
      });
    }
  } else if (style === 'senrin') {
    const clusterPals = [
      PYRO_PALETTES.crimsonGold,
      PYRO_PALETTES.sapphireCyan,
      PYRO_PALETTES.kamuroGold,
      PYRO_PALETTES.sakuraRose,
      PYRO_PALETTES.emeraldGold,
    ];
    const subCount = compact ? 4 : 5;
    const perSub = Math.round(20 * density);
    for (let c = 0; c < subCount; c++) {
      const y = 1 - (c / Math.max(1, subCount - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const th = (TAU * c) / GOLDEN_RATIO + 0.3;
      const dist = 0.38 + Math.random() * 0.28;
      const ox = Math.cos(th) * rad * dist;
      const oy = y * dist * 0.72;
      const oz = Math.sin(th) * rad * dist;
      const delay = 0.08 + (c / subCount) * 0.24;
      const subPal = clusterPals[c % clusterPals.length];
      for (let k = 0; k < perSub; k++) {
        const sy = 1 - (k / Math.max(1, perSub - 1)) * 2;
        const srad = Math.sqrt(Math.max(0, 1 - sy * sy));
        const sth = (TAU * k) / GOLDEN_RATIO;
        const sp = 0.34 + Math.random() * 0.16;
        pushStar(Math.cos(sth) * srad * sp, sy * sp, Math.sin(sth) * srad * sp, subPal, {
          ox, oy, oz, delay,
          strobe: k % 3 === 0,
          life: 1.20 + Math.random() * 0.42 + (start === FINALE ? 0.35 : 0),
          sizeMul: 0.94,
        });
      }
    }
  } else if (style === 'starburst') {
    const tiltY = (Math.random() - 0.5) * 0.58;
    const tiltZ = (Math.random() - 0.5) * 0.45;
    const outlineN = Math.round(72 * density);
    const verts = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 1.0 : 0.46;
      verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    for (let i = 0; i < outlineN; i++) {
      const p = (i / outlineN) * 10;
      const seg = Math.floor(p);
      const frac = p - seg;
      const sx = verts[seg][0] + (verts[seg + 1][0] - verts[seg][0]) * frac;
      const sy = verts[seg][1] + (verts[seg + 1][1] - verts[seg][1]) * frac;
      const [vx, vy, vz] = rotate3D(sx, sy, (Math.random() - 0.5) * 0.14, 0, tiltY, tiltZ);
      pushStar(vx, vy, vz, pal, {
        life: 1.42 + Math.random() * 0.42 + (start === FINALE ? 0.40 : 0),
        strobe: i % 4 === 0,
        sizeMul: 1.06,
      });
    }
    const coreN = Math.round(36 * density);
    for (let i = 0; i < coreN; i++) {
      const y = 1 - (i / Math.max(1, coreN - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO;
      const sp = 0.36 + Math.random() * 0.14;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, pis, {
        life: 1.24 + Math.random() * 0.38 + (start === FINALE ? 0.35 : 0),
        strobe: true,
        sizeMul: 0.88,
      });
    }
  } else {
    const count = Math.round(92 * density * Math.min(1.22, size / 0.35));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / Math.max(1, count - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = (TAU * i) / GOLDEN_RATIO + (Math.random() - 0.5) * 0.1;
      const inner = i % 4 === 0;
      const sp = inner ? 0.50 + Math.random() * 0.12 : 0.86 + Math.random() * 0.22;
      pushStar(Math.cos(theta) * rad * sp, y * sp, Math.sin(theta) * rad * sp, inner ? pis : pal, {
        life: 1.28 + Math.random() * 0.52 + (start === FINALE ? 0.40 : 0),
        split: i % 3 === 0 ? 0.42 + Math.random() * 0.40 : 0,
        strobe: i % 5 === 0,
        sizeMul: 1.0,
      });
    }
  }
  return stars;
}

function launch(ctx, shell, age, x, y, w, h, sprite) {
  if (shell.style === 'fan') return;
  const t = unit(1 + age / LAUNCH);
  const origin = (0.5 - shell.x) * w * 0.19;
  for (let i = 0; i < 12; i++) {
    const u = t - i * 0.018;
    if (u < 0) break;
    const px = x + origin * (1 - u) + Math.sin(16 * u) * 1.8;
    const py = y + (h * 1.02 - y) * (1 - u) ** 1.65;
    ctx.globalAlpha = (1 - i / 12) ** 1.5;
    spark(ctx, sprite, px + Math.sin(i * 13) * i * 0.09, py, i ? 3.2 : 10.0);
  }
}

function drawShell(ctx, shell, age, w, h, sprites) {
  const { style, color, stars, start } = shell;
  const x = w * shell.x;
  const y = h * shell.y;
  if (age < 0) return launch(ctx, shell, age, x, y, w, h, sprites[color]);
  const fan = style === 'fan';
  const willow = style === 'kamuroWillow';
  const senrin = style === 'senrin';
  const grand = style === 'grandCorona';
  const finale = start === FINALE;
  const r = grand ? shell.size * Math.max(h * 0.92, w * 0.64) : shell.size * Math.min(h, w * 0.80);
  const scale = Math.min(1.62, Math.max(0.70, Math.min(w, h) / 760));
  const drag = grand ? 1.62 : (fan ? 1.82 : willow ? 1.72 : 2.75);
  const gravity = r * (grand ? 0.14 : (fan ? 0.16 : willow ? 0.19 : 0.11));
  const tail = grand ? 0.68 : (willow ? 0.62 : fan ? 0.44 : 0.32);
  const brightness = unit((grand ? 3.8 : (finale ? 3.1 : 2.6)) - age);
  const flash = Math.exp(-age * 7.0);
  const camDist = 2.55;

  // Wide atmospheric bloom + crisp core flash at detonation
  ctx.globalAlpha = (0.09 + 0.23 * flash) * brightness;
  spark(ctx, sprites[color], x, y, r * 1.42);
  ctx.globalAlpha = flash * 0.90;
  spark(ctx, sprites[IVORY], x, y, r * 0.38);

  const fade = grand ? (1 - 0.34 * unit((age - 1.10) / 1.65)) : (shell.big && finale ? 1 - 0.52 * unit((age - 0.55) / 0.95) : 1);

  for (const group of _headBatches.values()) {
    group[0].length = 0;
    group[1].length = 0;
    group[2].length = 0;
  }
  for (const group of _tailBatches.values()) {
    group[0].length = 0;
    group[1].length = 0;
    group[2].length = 0;
  }

  for (let s = 0; s < stars.length; s++) {
    const star = stars[s];
    const localAge = age - star.delay;
    if (localAge <= 0 || localAge >= star.life) continue;
    const { vx, vy, vz, ox, oy, oz, seed, split, headColor, tailColor, coreColor, strobe, sizeMul } = star;
    const weight = 0.78 + seed * 0.44;
    const drift = (seed - 0.5) * r * 0.036;

    const t0 = localAge;
    const t1 = Math.max(0, localAge - tail * 0.45);
    const t2 = Math.max(0, localAge - tail);

    const d0 = r * (1 - Math.exp(-drag * t0));
    const d1 = r * (1 - Math.exp(-drag * t1));
    const d2 = r * (1 - Math.exp(-drag * t2));
    const f0 = gravity * t0 * t0 * weight;
    const f1 = gravity * t1 * t1 * weight;
    const f2 = gravity * t2 * t2 * weight;

    const invR = 1 / Math.max(r, 1);
    const p0 = camDist / Math.max(0.75, camDist - (oz + vz * d0 * invR) * 1.25);
    const p1 = camDist / Math.max(0.75, camDist - (oz + vz * d1 * invR) * 1.25);
    const p2 = camDist / Math.max(0.75, camDist - (oz + vz * d2 * invR) * 1.25);

    const px = x + (ox * r + vx * d0 + drift * t0) * p0;
    const py = y + (oy * r + vy * d0 + f0) * p0;
    const mx = x + (ox * r + vx * d1 + drift * t1) * p1;
    const my = y + (oy * r + vy * d1 + f1) * p1;
    const tx = x + (ox * r + vx * d2 + drift * t2) * p2;
    const ty = y + (oy * r + vy * d2 + f2) * p2;

    const bucket = p0 < 0.90 ? 0 : (p0 < 1.12 ? 1 : 2);
    const twinkle = strobe && localAge > star.life * 0.44
      ? 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(localAge * 30 + seed * 67)), 4)
      : 0.78 + 0.22 * Math.cos(localAge * 16 + seed * 57);
    const alpha = unit((star.life - localAge) * 1.95) * twinkle * fade * DEPTH_ALPHA[bucket];
    if (alpha <= 0.015) continue;

    getBucketGroup(_tailBatches, tailColor)[bucket].push(mx, my, tx, ty);
    getBucketGroup(_headBatches, headColor)[bucket].push(px, py, mx, my);

    ctx.globalAlpha = alpha;
    const headTint = strobe && twinkle > 0.86 ? coreColor : headColor;
    spark(ctx, sprites[headTint], px, py, scale * p0 * sizeMul * (3.2 + 3.6 * seed));

    if (split && localAge > split && localAge < split + 0.40) {
      const f = (localAge - split) / 0.40;
      ctx.globalAlpha = (1 - f) * alpha * 0.95;
      for (let j = 0; j < 4; j++) {
        const a = seed * TAU + (j * TAU) / 4;
        spark(
          ctx,
          sprites[IVORY],
          px + Math.cos(a) * f * r * 0.16 * p0,
          py + Math.sin(a) * f * r * 0.16 * p0,
          scale * p0 * 4.0
        );
      }
    }

    if (senrin && localAge < 0.18 && seed > 0.90) {
      ctx.globalAlpha = Math.exp(-localAge * 14) * 0.42 * fade;
      spark(ctx, sprites[coreColor], x + ox * r * p0, y + oy * r * p0, r * 0.22 * p0);
    }
  }

  const shellAlpha = unit(brightness * 1.15) * fade;
  for (const [col, group] of _tailBatches) {
    ctx.strokeStyle = col;
    for (let b = 0; b < 3; b++) {
      const segs = group[b];
      if (!segs.length) continue;
      ctx.lineWidth = scale * (willow || grand ? 1.05 : 1.38) * DEPTH_WIDTH[b];
      ctx.globalAlpha = shellAlpha * (willow || grand ? 0.42 : 0.52) * DEPTH_ALPHA[b];
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
      }
      ctx.stroke();
    }
  }
  for (const [col, group] of _headBatches) {
    ctx.strokeStyle = col;
    for (let b = 0; b < 3; b++) {
      const segs = group[b];
      if (!segs.length) continue;
      ctx.lineWidth = scale * (willow || grand ? 1.55 : 2.15) * DEPTH_WIDTH[b];
      ctx.globalAlpha = shellAlpha * (willow || grand ? 0.68 : 0.88) * DEPTH_ALPHA[b];
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
      }
      ctx.stroke();
    }
  }
}

function wrapText(text, maxWidth, size, widthOf) {
  if (widthOf(text) <= maxWidth * 1.18) return [text];
  const chars = Array.from(text);
  let lines = [text];
  let best = Infinity;
  for (let i = 1; i < chars.length; i++) {
    const left = chars.slice(0, i).join('').trim();
    const right = chars.slice(i).join('').trim();
    if (!left || !right) continue;
    const penalty = /^[，、。！？；：,.!?;:]/.test(right)
      || (/[a-z0-9]$/i.test(chars[i - 1]) && /^[a-z0-9]/i.test(chars[i]));
    const score = Math.max(widthOf(left), widthOf(right)) + (penalty ? size * 1.35 : 0);
    if (score < best) {
      best = score;
      lines = [left, right];
    }
  }
  return lines;
}

// Larger, luminous literary editorial serif "2027" + graceful calligraphy "新年快乐" + fine stardust
function layoutText(lines, w, h) {
  const compact = w < h;
  const maxWidth = w * (compact ? 0.86 : 0.68);
  const mask = document.createElement('canvas');
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  const brush = '400 100px "Ma Shan Zheng", "STKaiti", "Kaiti SC", "Long Cang", serif';
  const yearFont = '600 100px "Cormorant Garamond", "Playfair Display", "Songti SC", Georgia, serif';
  const isYearLine = text => /^\d{4}$/.test(text);
  ctx.font = brush;
  const widthOf = text => ctx.measureText(text).width;
  const preferred = Math.min(h * 0.175, w * 0.15);
  const rows = lines.flatMap(line =>
    isYearLine(line) ? [line] : wrapText(line, (maxWidth * 100) / preferred, 100, widthOf)
  );
  const nonYearRows = rows.filter(line => !isYearLine(line));
  ctx.font = brush;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.12em';
  const maxNonYearWidth = nonYearRows.length
    ? Math.max(...nonYearRows.map(line => Math.max(1, ctx.measureText(line).width)))
    : 1;
  const sampleNonYear = nonYearRows.length ? ctx.measureText(nonYearRows[0]) : null;
  const nonYearInk = sampleNonYear
    ? Math.max(1, sampleNonYear.actualBoundingBoxAscent + sampleNonYear.actualBoundingBoxDescent)
    : 80;
  const brushMaxH = Math.min(h * 0.165, (h * 0.54) / Math.max(1, rows.length * 1.18));
  const brushRatio = Math.min(brushMaxH / nonYearInk, maxWidth / maxNonYearWidth);
  const gap = Math.min(h * 0.045, w * 0.048, brushMaxH * 0.28);
  const labels = [];
  let y = 0;
  for (const line of rows) {
    const year = isYearLine(line);
    const font = year ? yearFont : brush;
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = year ? '0.08em' : '0.12em';
    const metrics = ctx.measureText(line);
    const ink = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const ratio = year
      ? Math.min((h * 0.25) / Math.max(1, ink), maxWidth / Math.max(1, metrics.width))
      : brushRatio;
    const height = ink * ratio;
    mask.width = Math.ceil(metrics.width * ratio + 36);
    mask.height = Math.ceil(height + 28);
    ctx.font = font.replace('100px', 100 * ratio + 'px');
    if ('letterSpacing' in ctx) ctx.letterSpacing = year ? '0.08em' : '0.12em';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.8, ratio * (year ? 0.7 : 1.1));
    const base = 14 + ratio * metrics.actualBoundingBoxAscent;
    ctx.fillText(line, 18, base);
    ctx.strokeText(line, 18, base);

    // Pre-render crisp luminous gold-leaf calligraphy offscreen once per label
    let glowCanvas = null;
    const pad = 28;
    const glowW = mask.width + pad * 2;
    const glowH = mask.height + pad * 2;
    if (typeof document !== 'undefined') {
      const gc = document.createElement('canvas');
      gc.width = glowW;
      gc.height = glowH;
      const gctx = gc.getContext?.('2d');
      if (gctx && typeof gctx.createLinearGradient === 'function') {
        gctx.font = font.replace('100px', 100 * ratio + 'px');
        if ('letterSpacing' in gctx) gctx.letterSpacing = year ? '0.08em' : '0.12em';
        gctx.textBaseline = 'alphabetic';
        const gx = pad + 18;
        const gy = pad + base;
        gctx.save();
        gctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        gctx.shadowBlur = 14;
        gctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        gctx.fillText(line, gx, gy);
        gctx.restore();

        const grad = gctx.createLinearGradient(0, pad + 8, 0, pad + height + 20);
        if (year) {
          grad.addColorStop(0, '#fffbe6');
          grad.addColorStop(0.52, '#ffd56b');
          grad.addColorStop(1, '#e69528');
        } else {
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.56, '#fff0c8');
          grad.addColorStop(1, '#f4c96b');
        }
        gctx.save();
        gctx.shadowColor = year ? 'rgba(255, 200, 72, 0.92)' : 'rgba(255, 226, 152, 0.85)';
        gctx.shadowBlur = 22;
        gctx.fillStyle = grad;
        gctx.fillText(line, gx, gy);
        gctx.strokeStyle = year ? 'rgba(255, 240, 190, 0.55)' : 'rgba(255, 248, 226, 0.45)';
        gctx.lineJoin = 'round';
        gctx.lineWidth = Math.max(1.0, ratio * (year ? 0.9 : 1.3));
        gctx.strokeText(line, gx, gy);
        gctx.restore();
        glowCanvas = gc;
      }
    }

    const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
    const points = [];
    const step = Math.max(1, Math.sqrt(mask.width * mask.height / (compact ? 1200 : 1900)));
    for (let py = 0; py < mask.height; py += step) {
      for (let px = 0; px < mask.width; px += step) {
        if (pixels[(Math.floor(py) * mask.width + Math.floor(px)) * 4 + 3] > 110) {
          points.push({ x: px - mask.width / 2 + (Math.random() - 0.5) * step,
            y: y + py - 14 + (Math.random() - 0.5) * step, seed: Math.random() });
        }
      }
    }
    labels.push({ points, step, year, glowCanvas, glowW, glowH, centerY: y + height * 0.5 });
    y += height + gap;
  }
  const shiftY = (h - y + gap) / 2;
  for (const label of labels) {
    label.centerY += shiftY;
    for (const point of label.points) point.y += shiftY;
  }
  return labels;
}

function drawText(ctx, labels, w, h, age, reduced, sprites, dotSprites) {
  const release = reduced ? 0 : unit((age - TEXT_SECONDS + 0.95) / 0.95);
  const alpha = unit((TEXT_SECONDS - age) / 0.62);
  const cx = w * 0.5;
  const cy = h * 0.49;
  const tintIn = reduced ? 1 : unit((age - 0.3) / 0.45);
  if (tintIn > 0.005) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = tintIn * alpha;
    const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(h * 0.56, w * 0.52));
    shade.addColorStop(0, '#05031358');
    shade.addColorStop(0.60, '#0705172a');
    shade.addColorStop(1, '#09061a00');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = 'lighter';
  if (!reduced && age < 0.7) {
    const flash = Math.exp(-age * 4.8);
    if (flash > 0.01) {
      ctx.globalAlpha = flash * 0.58 * alpha;
      spark(ctx, sprites[IVORY], cx, cy, Math.min(w, h) * (0.22 + age * 0.34));
      ctx.globalAlpha = flash * 0.32 * alpha;
      spark(ctx, sprites[GOLD], cx, cy, Math.min(w, h) * (0.36 + age * 0.50));
    }
  }
  for (const [i, label] of labels.entries()) {
    const t = age - (reduced ? 0 : 0.08 * i);
    if (t < 0) continue;

    // 1. Crisp luminous literary calligraphy pass
    if (label.glowCanvas) {
      const textReveal = reduced ? 1 : unit((t - 0.10) / 0.34);
      const easeR = 1 - (1 - textReveal) ** 3;
      const gAlpha = alpha * easeR * Math.max(0, 1 - release * 1.08);
      if (gAlpha > 0.01) {
        const sc = 0.74 + 0.26 * easeR;
        const dw = label.glowW * sc;
        const dh = label.glowH * sc;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = gAlpha;
        ctx.drawImage(label.glowCanvas, cx - dw * 0.5, label.centerY - dh * 0.5, dw, dh);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = gAlpha * 0.32;
        ctx.drawImage(label.glowCanvas, cx - dw * 0.5, label.centerY - dh * 0.5, dw, dh);
      }
    }

    // 2. Sparkling golden stardust accent pass
    ctx.globalCompositeOperation = 'lighter';
    const baseTint = label.year ? GOLD : IVORY;
    const dotSprite = dotSprites[baseTint];
    ctx.fillStyle = label.year ? '#ffd978' : '#fff3d4';
    ctx.strokeStyle = label.year ? '#ffd978' : '#fff4da';
    ctx.lineWidth = 0.95;
    const drawStreaks = !reduced && t < 0.44;
    _streakBuf.length = 0;
    _textBuckets[0].length = 0;
    _textBuckets[1].length = 0;
    _textBuckets[2].length = 0;

    for (const { x, y, seed } of label.points) {
      const burstDur = 0.24 + seed * 0.24;
      const travel = reduced ? 1 : unit(t / burstDur);
      const easeOut = 1 - (1 - travel) ** 3;
      const drift = 14 * (1 - easeOut) + 48 * release ** 2;
      const driftX = Math.cos(seed * 52) * drift;
      const driftY = Math.sin(seed * 52) * drift + release ** 2 * 36;
      const px = cx + x * easeOut + driftX;
      const py = cy + (y - cy) * easeOut + driftY;
      const light = reduced ? 0.95 : 0.72 + 0.28 * Math.sin(t * 7.5 + seed * 59);
      const b = light < 0.78 ? 0 : (light < 0.91 ? 1 : 2);
      const size = 1.6 + seed * 1.2;
      _textBuckets[b].push(px, py, size, seed, light);

      if (drawStreaks && seed > 0.76) {
        const prevTravel = unit((t - 0.055) / burstDur);
        const prevEase = 1 - (1 - prevTravel) ** 3;
        const prevDrift = 14 * (1 - prevEase);
        _streakBuf.push(
          cx + x * prevEase + Math.cos(seed * 52) * prevDrift,
          cy + (y - cy) * prevEase + Math.sin(seed * 52) * prevDrift,
          px,
          py
        );
      }
    }

    for (let b = 0; b < 3; b++) {
      const bucket = _textBuckets[b];
      if (!bucket.length) continue;
      ctx.globalAlpha = alpha * TEXT_PASS_ALPHA[b];
      for (let k = 0; k < bucket.length; k += 5) {
        const px = bucket[k];
        const py = bucket[k + 1];
        const size = bucket[k + 2];
        const seed = bucket[k + 3];
        const light = bucket[k + 4];
        ctx.fillRect(px - size * 0.5, py - size * 0.5, size, size);
        if (seed > 0.84) spark(ctx, dotSprite, px, py, size * (2.1 + light * 1.5));
        if (seed > 0.975) {
          const sr = size * 3.4;
          ctx.fillRect(px - sr, py, 2 * sr, 0.85);
          ctx.fillRect(px, py - sr, 0.85, 2 * sr);
        }
      }
    }

    if (_streakBuf.length) {
      ctx.globalAlpha = alpha * (1 - t / 0.44) * 0.62;
      ctx.beginPath();
      for (let j = 0; j < _streakBuf.length; j += 4) {
        ctx.moveTo(_streakBuf[j], _streakBuf[j + 1]);
        ctx.lineTo(_streakBuf[j + 2], _streakBuf[j + 3]);
      }
      ctx.stroke();
    }
  }
}

export class BlessingFinale {
  constructor(canvas, onSound = () => {}, onActiveChange = () => {}) {
    this.canvas = canvas;
    this.onSound = onSound;
    this.onActiveChange = onActiveChange;
    this.frame = 0;
    this._active = false;
  }

  cancel() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.canvas.hidden = true;
    if (this._active) {
      this._active = false;
      this.onActiveChange(false);
    }
  }

  play(blessing, complete, { afterPhotos = false } = {}) {
    this.cancel();
    const canvas = this.canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return complete();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const compact = (canvas.clientWidth || window.innerWidth) <= 820;
    const year = String(blessing.age || '').replace(/\D+/g, '').slice(0, 4) || '2027';
    const message = clean(blessing.fireworkText, 24);
    const sender = clean(blessing.sender, 16);
    const caption = message.replace(/[，, ]/g, '');
    const custom = Boolean(sender || (caption && caption !== year + '新年快乐'));
    const finalLines = custom
      ? [sender, message || '新年快乐'].filter(Boolean)
      : [year, '新年快乐'];
    canvas.setAttribute('aria-label', finalLines.join(' · '));
    canvas.hidden = false;
    this._active = true;
    this.onActiveChange(true);
    const direct = Boolean(afterPhotos);
    const shells = reduced ? [] : planShow(compact).filter(s => !direct || s.start === FINALE);
    const sprites = { [GOLD]: makeGlowSprite(GOLD, 24), [IVORY]: makeGlowSprite(IVORY, 24) };
    const dotSprites = { [GOLD]: makeGlowSprite(GOLD, 16), [IVORY]: makeGlowSprite(IVORY, 16) };
    for (const pal of Object.values(PYRO_PALETTES)) {
      for (const hex of [pal.core, pal.head, pal.tail]) {
        sprites[hex] ??= makeGlowSprite(hex, 24);
      }
    }
    for (const shell of shells) {
      shell.stars = starsFor(shell, compact);
    }
    const textStart = reduced ? 0 : FINALE + 0.14;
    let elapsed = direct && !reduced ? FINALE - LAUNCH : 0;
    let width = 0, height = 0;
    let previous, labels;
    let chimed = false;
    const render = now => {
      if (previous !== undefined) elapsed += Math.min(0.12, (now - previous) / 1000);
      previous = now;
      const age = elapsed - textStart;
      if (age >= TEXT_SECONDS) {
        this.cancel();
        complete();
        return;
      }
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (width !== w || height !== h) {
        width = w;
        height = h;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.0, 1280 / Math.max(w, h));
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        labels = layoutText(finalLines, w, h);
      }
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const shell of shells) {
        const dt = elapsed - shell.start;
        if (dt < -LAUNCH || dt > 3.9) continue;
        if (shell.audible) {
          const detail = { pan: (shell.x - 0.5) * 1.5, big: shell.big };
          if (!shell.launched) {
            this.onSound('launch', detail);
            shell.launched = true;
          }
          if (dt >= 0 && !shell.burst) {
            this.onSound('burst', detail);
            shell.burst = true;
          }
        }
        drawShell(ctx, shell, dt, w, h, sprites);
      }
      if (age >= 0) {
        if (!chimed) this.onSound('chime');
        chimed = true;
        drawText(ctx, labels, w, h, age, reduced, sprites, dotSprites);
      }
      this.frame = requestAnimationFrame(render);
    };
    this.frame = requestAnimationFrame(render);
  }
}
