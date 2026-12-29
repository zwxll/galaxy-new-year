import * as THREE from 'three';
import { SheepParticles, RAM_SPEED, RAM_HEIGHT } from './SheepParticles.js';

export const COUNTDOWN_END = 2.40;
export const VORTEX_START = 3.25;
export const OPENING_IMPACT_T = 4.65;
export const OPENING_DURATION = 5.30;

const TAU = Math.PI * 2;
const ROAD_Y = -0.40;
const ROAD_WIDTH = 17;
const RUN_START = -2.4;
const FORWARD_SPEED = 3.0;
const ROAD_SPEED = FORWARD_SPEED - RAM_SPEED;
const RUN_END = RUN_START + FORWARD_SPEED * COUNTDOWN_END;
const COUNTDOWN_SLOTS = [
  { digit: '3', step: 3, t0: 0.08, t1: 0.85, color: [0.68, 2.02, 1.24] },
  { digit: '2', step: 2, t0: 0.85, t1: 1.62, color: [1.56, 2.08, 0.96] },
  { digit: '1', step: 1, t0: 1.62, t1: 2.40, color: [2.28, 1.82, 0.72] },
];

const STREAM_COLORS = [
  [2.25, 1.72, 0.62], // Champagne Gold
  [0.52, 1.86, 1.12], // Emerald Jade
  [1.76, 1.98, 0.94], // Pale Jade-Gold
];

const SILK_RIBBON_COUNT = 9;
const HERO_TRAIL_EMBERS = 2800;
const SPINE_SAMPLES = 44;

// Nine gold filaments following the back and flanks of the running ram.
const SILK_RIBBON_SPECS = [
  // 2 Crown / Upper-Mane Waves sweeping high & back
  { ax: 0.08, ay: 1.48, az: 0.16, tailDur: 1.25, width: 0.34, waveFreq: 4.4, waveAmp: 0.42, loopY: 0.55, phase: 0.0, colA: [2.25, 1.42, 0.42], colB: [1.65, 0.62, 0.14], gain: 0.46 },
  { ax: -0.08, ay: 1.28, az: 0.08, tailDur: 1.32, width: 0.40, waveFreq: 4.0, waveAmp: 0.48, loopY: 0.38, phase: 0.9, colA: [2.15, 1.28, 0.34], colB: [1.45, 0.46, 0.12], gain: 0.44 },
  // 3 Broad Neck-Flank & Shoulder Silk Waves intertwining
  { ax: 0.28, ay: 0.64, az: -0.18, tailDur: 1.40, width: 0.54, waveFreq: 4.8, waveAmp: 0.52, loopY: 0.12, phase: 1.7, colA: [2.25, 1.36, 0.36], colB: [1.25, 0.34, 0.10], gain: 0.48 },
  { ax: -0.26, ay: 0.48, az: -0.22, tailDur: 1.36, width: 0.50, waveFreq: 4.2, waveAmp: 0.46, loopY: -0.06, phase: 2.5, colA: [2.18, 1.26, 0.30], colB: [1.38, 0.42, 0.12], gain: 0.46 },
  { ax: 0.0, ay: 0.30, az: -0.34, tailDur: 1.45, width: 0.62, waveFreq: 3.6, waveAmp: 0.38, loopY: -0.18, phase: 3.3, colA: [1.98, 1.06, 0.24], colB: [0.95, 0.22, 0.08], gain: 0.42 },
  // 2 Calligraphic Chest-Arc / Infinity-Loop Waves evoking leaping legs made of light
  { ax: 0.22, ay: -0.18, az: -0.46, tailDur: 1.30, width: 0.38, waveFreq: 6.0, waveAmp: 0.58, loopY: -0.58, phase: 4.1, colA: [2.22, 1.34, 0.36], colB: [1.48, 0.52, 0.14], gain: 0.44 },
  { ax: -0.20, ay: -0.24, az: -0.44, tailDur: 1.28, width: 0.34, waveFreq: 6.4, waveAmp: 0.54, loopY: -0.42, phase: 4.9, colA: [2.05, 1.14, 0.28], colB: [1.22, 0.32, 0.12], gain: 0.40 },
  // 2 Razor-thin Champagne-Gold Calligraphy Filament Threads
  { ax: 0.34, ay: 0.88, az: 0.02, tailDur: 1.48, width: 0.11, waveFreq: 6.8, waveAmp: 0.64, loopY: 0.44, phase: 5.5, colA: [2.55, 1.78, 0.68], colB: [1.75, 0.82, 0.22], gain: 0.62 },
  { ax: -0.30, ay: 0.14, az: -0.36, tailDur: 1.42, width: 0.12, waveFreq: 7.2, waveAmp: 0.60, loopY: -0.48, phase: 6.1, colA: [2.48, 1.68, 0.58], colB: [1.65, 0.68, 0.18], gain: 0.58 },
];

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(e1 - e0, 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOutCubic = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
};
const cubicBezier = (p0, p1, p2, p3, u) => {
  const omu = 1 - u;
  return omu * omu * omu * p0
    + 3 * omu * omu * u * p1
    + 3 * omu * u * u * p2
    + u * u * u * p3;
};

class RNG {
  constructor(seed = 2027) {
    this.s = seed | 0 || 1;
  }
  rand() {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x;
    return (x >>> 0) / 4294967296;
  }
  between(a, b) {
    return a + (b - a) * this.rand();
  }
  int(n) {
    return Math.floor(this.rand() * n);
  }
  normal(mean = 0, std = 1) {
    const u1 = Math.max(1e-7, this.rand());
    const u2 = this.rand();
    return mean + std * Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2);
  }
  pick(arr, weights) {
    if (!weights) return arr[this.int(arr.length)];
    let r = this.rand();
    for (let i = 0; i < arr.length; i++) {
      r -= weights[i];
      if (r <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  }
}

function computeRoadFlowZ(t) {
  const dt = 1 / 60;
  const steps = Math.max(0, Math.ceil(t / dt));
  let rivZ = 0;
  let bkZ = 0;
  let strZ = 0;
  for (let i = 0; i < steps; i++) {
    const step = Math.min(dt, t - i * dt);
    const ti = i * dt + step * 0.5;
    let vr, vb, vs;
    if (ti < COUNTDOWN_END) {
      const u = ti / COUNTDOWN_END;
      const spd = 1.0 + 0.32 * Math.sin(u * Math.PI * 0.85);
      vr = ROAD_SPEED;
      vb = -24.0 * spd;
      vs = -36.0 * spd;
    } else if (ti < 3.35) {
      const s = easeInOutCubic((ti - COUNTDOWN_END) / (3.35 - COUNTDOWN_END));
      vr = lerp(ROAD_SPEED, 5.5, s);
      vb = lerp(-24.0, 7.0, s);
      vs = lerp(-36.0, 10.5, s);
    } else if (ti < OPENING_IMPACT_T) {
      vr = 6.2;
      vb = 8.0;
      vs = 12.0;
    } else {
      const uStop = clamp((ti - OPENING_IMPACT_T) / 0.20);
      vr = lerp(6.2, 0.0, uStop);
      vb = lerp(8.0, 1.5, uStop);
      vs = lerp(12.0, 0.0, uStop);
    }
    rivZ += vr * step;
    bkZ += vb * step;
    strZ += vs * step;
  }
  return { rivZ, bkZ, strZ };
}

/**
 * 3 Comet Streams (facing +Z, default front camera sits at -Z looking toward +Z):
 *  - 0: Champagne Gold (upper center-right)
 *  - 1: Electric Ice-Cyan (left foreground flank)
 *  - 2: Radiant Sakura-Pink (right foreground flank)
 * C1-continuous across t = COUNTDOWN_END (2.40s) and converging precisely onto (0, 0.05, 0) at OPENING_IMPACT_T (4.65s).
 */
export function streamPosAt(tVal, sIdx) {
  const idx = sIdx === 1 ? 1 : sIdx === 2 ? 2 : 0;
  // Base triangle formation angles at COUNTDOWN_END (2.40s)
  const ang0 = idx === 0 ? Math.PI * 0.5 : idx === 1 ? -Math.PI / 6 : (-5 * Math.PI) / 6;
  const rForm = 1.65;
  const sepX = rForm * Math.cos(ang0);
  const sepZ = rForm * Math.sin(ang0);
  const sepY = idx === 0 ? 0.68 : -0.34;
  const zEnd = 2.4 + sepZ; // Ahead toward +Z (mid-foreground framing)

  if (idx === 0) {
    // Run on the crown of the road, then carry the forward velocity into the spiral.
    const y = ROAD_Y + RAM_HEIGHT;
    if (tVal <= COUNTDOWN_END) return [0, y, RUN_START + FORWARD_SPEED * tVal];
    const duration = OPENING_IMPACT_T - COUNTDOWN_END;
    const u = clamp((tVal - COUNTDOWN_END) / duration);
    const cx = cubicBezier(0, 0, 0.55, 0.0, u);
    const cy = cubicBezier(y, y, 11.8, 0.05, u);
    const r = cubicBezier(0.0, 2.35, 5.2, 0.0, u);
    const cz = cubicBezier(RUN_END, RUN_END + FORWARD_SPEED * duration / 3 - 2.35, -1.8, 0.0, u);
    const ang = Math.PI * 0.5 + 16.336 * Math.pow(u, 2.05);
    return [cx + r * Math.cos(ang), cy, cz + r * Math.sin(ang)];
  }

  if (tVal <= COUNTDOWN_END) {
    const u = tVal / COUNTDOWN_END;
    const x0 = idx === 1 ? 4.6 : -4.8;
    const y0 = 1.35;
    const z0 = -6.8;
    const xWave = idx === 1
      ? 0.55 * (1 - clamp(u)) * Math.sin(u * 2.4 + 0.8)
      : -0.55 * (1 - clamp(u)) * Math.sin(u * 2.4 + 1.6);
    const yArc = 0.35 * Math.sin(clamp(u) * Math.PI);
    return [
      lerp(x0, sepX, u) + xWave,
      lerp(y0, 3.25 + sepY, u) + yArc,
      lerp(z0, zEnd, u),
    ];
  }

  const u = clamp((tVal - COUNTDOWN_END) / (OPENING_IMPACT_T - COUNTDOWN_END));
  // Smooth aerial climb to y ~ 7.5 then 2.6-turn vertical corkscrew plunge into (0, 0.05, 0)
  const cz = cubicBezier(2.4, -3.2, -1.8, 0.0, u);
  const cx = cubicBezier(0.0, -1.45, 0.55, 0.0, u);
  const cy = cubicBezier(3.25, 4.15, 10.6, 0.05, u);
  const r = cubicBezier(rForm, 2.25, 5.2, 0.0, u);
  const ang = ang0 + 16.336 * Math.pow(u, 2.05); // ~2.6 full turns into exact (0, 0.05, 0)
  const y = cy + sepY * (1 - smoothstep(0.55, 0.96, u));
  const x = cx + r * Math.cos(ang);
  const z = cz + r * Math.sin(ang);
  return [x, y, z];
}

export function getOpeningCameraState(t, baseDistance = 23.0, portraitPhone = false) {
  const defaultTargetY = portraitPhone ? 5.15 : 4.25;
  const defaultPitch = 0.36;
  const defaultDist = baseDistance;

  let dist;
  let pitch;
  let targetY;
  let targetZ = 0;
  let orbitOffset = 0; // radians away from facing +Z (camera at -Z)
  let fov = 47;
  let roll = 0;

  if (t < COUNTDOWN_END) {
    const u = clamp(t / COUNTDOWN_END);
    const sm = smoothstep(0, 1, u);
    dist = lerp(portraitPhone ? 15.9 : 14.7, 12.8, sm);
    pitch = lerp(0.21, 0.23, sm);
    targetY = lerp(0.56, 0.65, sm);
    targetZ = lerp(portraitPhone ? -2.64 : -1.10, 2.45, sm);
    orbitOffset = lerp(-0.86, -0.23, sm);
    fov = lerp(53, 49, sm);
  } else if (t < 3.35) {
    const u = clamp((t - COUNTDOWN_END) / (3.35 - COUNTDOWN_END));
    const sm = smoothstep(0, 1, u);
    const arc = Math.sin(u * Math.PI) ** 2;
    dist = lerp(12.8, 12.2, sm) + 1.4 * arc;
    pitch = lerp(0.23, 0.14, sm) + 0.11 * arc;
    targetY = lerp(0.65, 3.15, sm);
    targetZ = lerp(2.45, 0, sm);
    orbitOffset = -0.23 * (1 - sm);
    fov = lerp(49, 50, sm);
    roll = -0.06 * arc;
  } else {
    const u = clamp((t - 3.35) / (OPENING_IMPACT_T - 3.35));
    const sm = u * u * (3 - 2 * u);
    dist = lerp(12.2, 14.5, sm) + 0.9 * Math.sin(u * Math.PI);
    pitch = lerp(0.14, 0.24, sm);
    targetY = lerp(3.15, 1.45, 0.35 * u + 0.65 * Math.pow(u, 1.55));
    orbitOffset = 0;
    fov = lerp(50, 47, sm);
    roll = 0;
  }

  // Blend cleanly from impact camera into Experience's standard front camera across [OPENING_IMPACT_T, OPENING_DURATION]
  if (t > OPENING_IMPACT_T) {
    const b = smoothstep(OPENING_IMPACT_T, OPENING_DURATION, t);
    dist = lerp(dist, defaultDist, b);
    pitch = lerp(pitch, defaultPitch, b);
    targetY = lerp(targetY, defaultTargetY, b);
    orbitOffset = lerp(orbitOffset, 0, b);
    fov = lerp(fov, 47, b);
    roll = lerp(roll, 0, b);
  }

  // Default front camera is yaw = -PI/2 -> position (0, targetY + dist*sin(p), -dist*cos(p))
  const yaw = -Math.PI / 2 + orbitOffset;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const posX = dist * cp * Math.cos(yaw);
  const posY = targetY + dist * sp;
  const posZ = targetZ + dist * cp * Math.sin(yaw);

  return {
    pos: [posX, posY, posZ],
    target: [0, targetY, targetZ],
    fov,
    roll,
  };
}

// Deterministic stroke fallback for headless Node tests without Canvas 2D DOM
const FALLBACK_DIGIT_STROKES = {
  '3': [[[-0.28, 0.36], [-0.02, 0.48], [0.24, 0.40], [0.30, 0.18], [0.10, 0.02], [-0.08, 0.02], [0.16, -0.04], [0.32, -0.24], [0.18, -0.46], [-0.08, -0.48], [-0.30, -0.34]]],
  '2': [[[-0.28, 0.28], [-0.10, 0.47], [0.18, 0.47], [0.31, 0.28], [0.22, 0.02], [-0.30, -0.46], [0.34, -0.46]]],
  '1': [[[-0.20, 0.28], [0.04, 0.48], [0.04, -0.46]], [[-0.22, -0.46], [0.26, -0.46]]],
};

const COUNTDOWN_TITLE = '过年倒计时';
const COUNTDOWN_TITLE_COLOR = [2.20, 1.84, 0.88];
const COUNTDOWN_TITLE_ACCENT = [0.78, 1.96, 1.18];
const TITLE_FONT = '400 104px "Ma Shan Zheng", "Long Cang", "STKaiti", "KaiTi", serif';
const DIGIT_FONT = 'italic 400 198px "Ma Shan Zheng", "Long Cang", "STKaiti", "KaiTi", Georgia, serif';
const PATH_YEAR_FONT = 'italic 500 172px "Cormorant Garamond", "Songti SC", "STKaiti", "KaiTi", "Noto Serif SC", Georgia, serif';

function parseOpeningYear(ageText) {
  const digits = String(ageText ?? '').replace(/\D+/g, '').slice(0, 4);
  const parsed = digits.length === 4 ? Number(digits) : NaN;
  const endNum = Number.isInteger(parsed) && parsed >= 1970 && parsed <= 9999 ? parsed : 2027;
  return String(endNum);
}

const PATH_YEAR_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_alpha;
uniform float u_disperse;
uniform vec2 u_scaleXY;
uniform float u_depthSpan;

attribute vec2 aLocalXZ;
attribute vec3 aScatter;
attribute vec4 aMeta; // x: size, y: brightness, z: twPhase, w: twFreq
attribute vec3 aColor;

out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float dK = u_disperse * u_disperse;
  float depthNorm = clamp(aScatter.z * 0.25, -0.5, 0.5);
  float wx = aLocalXZ.x * u_scaleXY.x + aScatter.x * dK * 1.15;
  float wy = aLocalXZ.y * u_scaleXY.y + aScatter.y * dK * 0.95 + sin(u_time * 1.4 + aMeta.z) * 0.015;
  float wz = depthNorm * u_depthSpan + aScatter.z * dK * 0.85;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(wx, wy, wz, 1.0);
  gl_Position = clip;
  float twk = 0.78 + 0.22 * pow(max(1e-4, 0.5 + 0.5 * sin(u_time * aMeta.w * 0.8 + aMeta.z)), 1.4);
  float depthShade = mix(0.68, 1.18, depthNorm + 0.5);
  float distSc = clamp(18.5 / max(clip.w, 3.0), 0.72, 1.55);
  vec3 tint = mix(vec3(0.96, 0.78, 0.40), vec3(1.18, 1.08, 0.84), depthNorm + 0.5);
  v_color = aColor * tint * aMeta.y * depthShade * twk;
  v_alpha = u_alpha;
  gl_PointSize = clamp(aMeta.x * u_pixelScale * 0.36 * distSc / max(clip.w, 1.5), 2.2, 6.4);
}
`;

const PATH_YEAR_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float g = 0.92 * exp(-r2 * 9.5) + 0.12 * exp(-r2 * 2.6);
  float a = g * v_alpha * 0.78;
  fragColor = vec4(v_color * a, a);
}
`;

const PATH_YEAR_GLINT_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_alpha;
uniform float u_disperse;
uniform vec2 u_scaleXY;
uniform float u_depthSpan;
uniform vec3 u_color;

attribute vec2 aLocalXZ;
attribute float aPhase;

out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float tw = pow(max(1e-4, sin(u_time * 5.8 + aPhase)), 2.2);
  float keep = max(0.0, 1.0 - u_disperse * 1.15);
  float wx = aLocalXZ.x * u_scaleXY.x;
  float wy = aLocalXZ.y * u_scaleXY.y;
  float wz = sin(aPhase * 3.1) * u_depthSpan * 0.35;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(wx, wy, wz, 1.0);
  gl_Position = clip;
  v_color = mix(u_color, vec3(1.45, 1.28, 0.88), 0.48) * (0.58 + 1.15 * tw);
  v_alpha = u_alpha * keep * (0.24 + 0.46 * tw);
  gl_PointSize = clamp((0.32 + 0.56 * tw) * u_pixelScale * 0.38 / max(clip.w, 2.0), 4.0, 20.0);
}
`;

function sampleLabelCloud(text, colRgb, options = {}) {
  const {
    width = 256,
    height = 256,
    font = DIGIT_FONT,
    yOffset = 8,
    nEdge = 1420,
    nFill = 480,
    nWake = 240,
    nHero = 30,
    seed = 202700,
    accentRgb = [1.28, 1.04, 0.54],
    fallbackStrokes = null,
    edgeSpread = 0.0055,
  } = options;
  const rng = new RNG(seed);
  const edgePts = [];
  const fillPts = [];

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext?.('2d', { willReadFrequently: true });
    if (ctx && typeof ctx.getImageData === 'function' && typeof ctx.fillText === 'function') {
      ctx.clearRect?.(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, width / 2, height / 2 + yOffset);
      const img = ctx.getImageData(0, 0, width, height);
      const data = img?.data;
      if (data && data.length >= width * height * 4) {
        const step = width > 400 ? 2 : 1;
        for (let y = 1; y < height - 1; y += step) {
          for (let x = 1; x < width - 1; x += step) {
            const a = data[(y * width + x) * 4 + 3];
            if (a > 110) {
              const al = data[(y * width + (x - 1)) * 4 + 3];
              const ar = data[(y * width + (x + 1)) * 4 + 3];
              const au = data[((y - 1) * width + x) * 4 + 3];
              const ad = data[((y + 1) * width + x) * 4 + 3];
              const ux = x / width - 0.5;
              const uy = 0.5 - y / height;
              if (al < 96 || ar < 96 || au < 96 || ad < 96) {
                edgePts.push([ux, uy]);
              } else {
                fillPts.push([ux, uy]);
              }
            }
          }
        }
      }
    }
  }

  if (edgePts.length < 40) {
    if (fallbackStrokes) {
      for (const stroke of fallbackStrokes) {
        for (let i = 0; i < stroke.length - 1; i++) {
          const [x0, y0] = stroke[i];
          const [x1, y1] = stroke[i + 1];
          for (let s = 0; s < 32; s++) {
            const u = s / 31;
            const bx = lerp(x0, x1, u);
            const by = lerp(y0, y1, u);
            edgePts.push([bx + rng.normal(0, 0.014), by + rng.normal(0, 0.014)]);
            fillPts.push([bx + rng.normal(0, 0.032), by + rng.normal(0, 0.032)]);
          }
        }
      }
    } else {
      const charCount = Math.max(1, Array.from(text).length);
      for (let c = 0; c < charCount; c++) {
        const cx = ((c + 0.5) / charCount - 0.5) * 0.84;
        for (let s = 0; s < 24; s++) {
          const a = (s / 24) * TAU;
          edgePts.push([cx + Math.cos(a) * 0.06, Math.sin(a) * 0.24]);
          fillPts.push([cx + rng.normal(0, 0.04), rng.normal(0, 0.14)]);
        }
      }
    }
  }
  if (!fillPts.length) {
    for (const pt of edgePts) fillPts.push(pt);
  }

  const nTot = nEdge + nFill + nWake;
  const localXZ = new Float32Array(nTot * 2);
  const scatter = new Float32Array(nTot * 3);
  const meta = new Float32Array(nTot * 4); // x: size, y: brightness, z: twPhase, w: twFreq
  const colors = new Float32Array(nTot * 3);

  const cMain = colRgb;
  const cAccent = accentRgb;
  const cWhite = [1.10, 1.08, 0.96];

  for (let i = 0; i < nTot; i++) {
    let ux, uy, size, bright, cr, cg, cb;
    if (i < nEdge) {
      const p = edgePts[rng.int(edgePts.length)];
      ux = p[0] + rng.normal(0, edgeSpread);
      uy = p[1] + rng.normal(0, edgeSpread);
      size = rng.pick([0.13, 0.20, 0.28], [0.50, 0.36, 0.14]);
      const wm = rng.between(0.62, 0.90);
      const wg = rng.between(0.08, 0.26);
      bright = rng.between(0.78, 1.38);
      cr = cMain[0] * wm + cAccent[0] * wg + cWhite[0] * 0.16;
      cg = cMain[1] * wm + cAccent[1] * wg + cWhite[1] * 0.16;
      cb = cMain[2] * wm + cAccent[2] * wg + cWhite[2] * 0.16;
    } else if (i < nEdge + nFill) {
      const p = fillPts[rng.int(fillPts.length)];
      ux = p[0] + rng.normal(0, edgeSpread * 1.45);
      uy = p[1] + rng.normal(0, edgeSpread * 1.45);
      size = rng.pick([0.11, 0.16, 0.22], [0.55, 0.35, 0.10]);
      bright = rng.between(0.42, 0.85);
      cr = cMain[0] * 0.84 + cAccent[0] * 0.16;
      cg = cMain[1] * 0.84 + cAccent[1] * 0.16;
      cb = cMain[2] * 0.84 + cAccent[2] * 0.16;
    } else {
      const p = fillPts[rng.int(fillPts.length)];
      ux = p[0] + rng.normal(0, 0.032);
      uy = p[1] - rng.between(0.01, 0.18);
      size = rng.pick([0.10, 0.15, 0.20], [0.60, 0.30, 0.10]);
      bright = rng.between(0.28, 0.68);
      cr = cMain[0] * 0.68 + cAccent[0] * 0.32;
      cg = cMain[1] * 0.68 + cAccent[1] * 0.32;
      cb = cMain[2] * 0.68 + cAccent[2] * 0.32;
    }
    localXZ[i * 2] = ux;
    localXZ[i * 2 + 1] = uy;
    scatter[i * 3] = rng.normal(0, 1.35);
    scatter[i * 3 + 1] = rng.normal(0, 0.88);
    scatter[i * 3 + 2] = rng.normal(0, 2.05);
    meta[i * 4] = size;
    meta[i * 4 + 1] = bright;
    meta[i * 4 + 2] = rng.between(0, TAU);
    meta[i * 4 + 3] = rng.between(5.5, 13.0);
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;
  }

  const heroXZ = new Float32Array(nHero * 2);
  const heroPh = new Float32Array(nHero);
  const stepH = Math.max(1, Math.floor(edgePts.length / nHero));
  for (let i = 0; i < nHero; i++) {
    const p = edgePts[(i * stepH) % edgePts.length];
    heroXZ[i * 2] = p[0];
    heroXZ[i * 2 + 1] = p[1];
    heroPh[i] = rng.between(0, TAU);
  }

  const dummyPos = new Float32Array(nTot * 3);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
  geom.setAttribute('aLocalXZ', new THREE.BufferAttribute(localXZ, 2));
  geom.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const heroDummy = new Float32Array(nHero * 3);
  const heroGeom = new THREE.BufferGeometry();
  heroGeom.setAttribute('position', new THREE.BufferAttribute(heroDummy, 3));
  heroGeom.setAttribute('aLocalXZ', new THREE.BufferAttribute(heroXZ, 2));
  heroGeom.setAttribute('aPhase', new THREE.BufferAttribute(heroPh, 1));

  return { geom, heroGeom, color: cMain };
}

function sampleDigitCloud(digitStr, colRgb) {
  return sampleLabelCloud(digitStr, colRgb, {
    width: 256,
    height: 256,
    font: DIGIT_FONT,
    yOffset: 6,
    nEdge: 1420,
    nFill: 480,
    nWake: 240,
    nHero: 30,
    seed: 202700 + Number(digitStr) * 97,
    accentRgb: [1.95, 1.62, 0.72],
    fallbackStrokes: FALLBACK_DIGIT_STROKES[digitStr] || FALLBACK_DIGIT_STROKES['1'],
    edgeSpread: 0.006,
  });
}

// =============================================================================
// Shaders
// =============================================================================
const ROAD_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_roadFlowZ;
uniform float u_vortex;
uniform float u_impactAge;
uniform float u_roadAlpha;

attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
attribute float aLift;

out vec3 v_color;
out float v_alpha;

void main() {
  if (u_roadAlpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  vec3 p = position;
  p.z = mod(p.z + u_roadFlowZ + 22.0, 44.0) - 22.0;

  vec3 col = aColor;
  float sz = aSize;

  if (u_vortex > 0.001) {
    float r0 = max(length(p.xz), 0.001);
    float th0 = atan(p.z, p.x);
    float rDisc = length(vec2(p.x * 1.15, p.z * 0.62)) + 0.35;
    float rTarget = clamp(rDisc * (1.0 - 0.20 * u_vortex), 0.45, 14.5);
    float rNow = mix(r0, rTarget, u_vortex);
    float spin = pow(max(1e-4, u_vortex), 1.55) * (4.2 + 7.2 / (1.0 + rNow * 0.30));
    if (u_impactAge > 0.0) spin += u_impactAge * 3.8;
    float thNow = th0 + spin;
    p.x = cos(thNow) * rNow;
    p.z = sin(thNow) * rNow;
    float ringWave = 0.16 * sin(rNow * 1.45 - u_vortex * 8.5) * u_vortex * (1.0 - 0.55 * smoothstep(0.0, 0.35, u_impactAge + 0.25));
    p.y = mix(p.y, 0.02 + ringWave, u_vortex * 0.85);
    float ringPhase = 0.5 + 0.5 * sin(rNow * 1.8 - u_vortex * 9.0);
    float ringGlow = ringPhase * ringPhase;
    col *= 1.0 + u_vortex * (0.28 + 0.52 * ringGlow);
  }

  if (u_impactAge > 0.0) {
    float uImp = clamp(u_impactAge / 0.55, 0.0, 1.0);
    float invImp = 1.0 - uImp;
    float uExp = 1.0 - invImp * invImp * invImp;
    float rDist = length(p.xz);
    float waveFront = 24.0 * pow(max(1e-4, uExp), 0.72);
    float crestArg = (rDist - waveFront) / 2.2;
    float crest = exp(-crestArg * crestArg);
    p.y += crest * aLift * 0.42 * (1.0 - 0.4 * uImp);
    col *= 1.0 + crest * 1.65;
    sz *= 1.0 + crest * 0.45;
  }

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float atten = clamp(14.5 / max(clip.w, 1.5), 0.35, 1.85);
  float twinkle = 0.78 + 0.22 * sin(u_time * 4.2 + aPhase);
  v_color = col * atten * twinkle;
  v_alpha = u_roadAlpha;
  gl_PointSize = clamp(sz * u_pixelScale * 0.065 / max(clip.w, 1.0), 1.4, 9.5);
}
`;

const ROAD_AURORA_VS = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ROAD_AURORA_FS = /* glsl */ `
uniform float u_time;
uniform float u_roadFlowZ;
uniform float u_alpha;
uniform vec3 u_hoofLights[4];

varying vec2 vUv;
varying vec3 vWorldPos;

vec3 prismaticPalette(float t) {
  float p = fract(t) * 5.0;
  vec3 c0 = vec3(0.12, 0.72, 0.38); // Deep Emerald
  vec3 c1 = vec3(0.28, 1.08, 0.62); // Jade-Mint
  vec3 c2 = vec3(1.42, 1.12, 0.40); // Champagne Gold
  vec3 c3 = vec3(0.68, 1.18, 0.50); // Golden-Jade
  vec3 c4 = vec3(0.18, 0.86, 0.48); // Pine Emerald
  if (p < 1.0) return mix(c0, c1, p);
  if (p < 2.0) return mix(c1, c2, p - 1.0);
  if (p < 3.0) return mix(c2, c3, p - 2.0);
  if (p < 4.0) return mix(c3, c4, p - 3.0);
  return mix(c4, c0, p - 4.0);
}

void main() {
  if (u_alpha <= 0.002) discard;
  float xNorm = vUv.x * 2.0 - 1.0;
  float edgeFade = pow(max(1e-4, 1.0 - xNorm * xNorm), 1.45);
  float zNorm = (vUv.y - 0.5) * 2.0;
  float zFade = 1.0 - smoothstep(0.68, 1.0, abs(zNorm));

  float flowZ = vWorldPos.z + u_roadFlowZ * 0.45;
  float waveA = sin(vWorldPos.x * 0.34 + sin(flowZ * 0.16) * 2.2 + u_time * 0.9);
  float waveB = cos(vWorldPos.x * 0.52 - flowZ * 0.22 - u_time * 0.7);
  float bandA = pow(max(1e-4, 0.5 + 0.5 * waveA), 2.8);
  float bandB = pow(max(1e-4, 0.5 + 0.5 * waveB), 3.2);

  vec3 rainbow = prismaticPalette(vUv.x * 0.92 + flowZ * 0.032 - u_time * 0.11);
  vec3 col = rainbow * (0.24 + 0.38 * bandA + 0.24 * bandB) * edgeFade * zFade;

  // A pair of fine, luminous edges makes the direction of travel readable.
  float lane = abs(vWorldPos.x) - 2.1;
  float bead = pow(max(1e-4, 0.5 + 0.5 * cos((vWorldPos.z - u_roadFlowZ) * 8.0)), 6.0);
  col += vec3(1.0, 0.68, 0.31) * zFade * (
      0.18 * exp(-lane * lane * 12.0)
    + (0.44 + 1.3 * bead) * exp(-lane * lane * 490.0));
  // Warm contact reflections sit on the road, not on the moving legs.
  for (int i = 0; i < 4; i++) {
    vec2 d = (vWorldPos.xz - u_hoofLights[i].xy) * vec2(4.0, 2.6);
    float r2 = dot(d, d);
    col += vec3(1.85, 0.97, 0.22) * u_hoofLights[i].z * (exp(-r2 * 1.8) + 0.3 * exp(-r2 * 0.18));
  }

  float a = u_alpha * 0.68;
  gl_FragColor = vec4(col * a, a);
}
`;

const DOT_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float g = exp(-r2 * 6.5) * 1.05 + exp(-r2 * 2.2) * 0.20;
  fragColor = vec4(v_color * g * v_alpha * 0.98, g * v_alpha);
}
`;

const BOKEH_VS = /* glsl */ `
uniform float u_pixelScale;
uniform float u_flowZ;
uniform float u_alpha;
attribute vec3 aColor;
attribute float aSize;
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec3 p = position;
  p.z = mod(p.z + u_flowZ + 22.0, 42.0) - 22.0;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float atten = clamp(10.8 / max(clip.w, 1.5), 0.25, 1.30) * smoothstep(0.6, 2.5, clip.w);
  v_color = aColor * atten;
  v_alpha = u_alpha;
  gl_PointSize = clamp(aSize * u_pixelScale * 0.055 / max(clip.w, 1.2), 2.0, 22.0);
}
`;

const BOKEH_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float disc = (1.0 - smoothstep(0.45, 1.0, r)) * 0.36 + exp(-r * r * 5.0) * 0.32;
  fragColor = vec4(v_color * disc * v_alpha, disc * v_alpha);
}
`;

const STREAK_VS = /* glsl */ `
uniform float u_flowZ;
uniform float u_alpha;
attribute vec3 aColor;
attribute float aFrac;
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 p = position;
  // Keep head and tail offset relative to wrapped head z
  float zTailOffset = aFrac * 5.6;
  p.z = mod(p.z + u_flowZ + 22.0, 44.0) - 22.0 - zTailOffset;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float taper = sin(min(1.0, aFrac * 3.5) * 1.5707963) * pow(max(1e-4, 1.0 - aFrac), 1.25);
  v_color = aColor * (0.65 + 1.48 * taper);
  v_alpha = u_alpha * (0.30 + 0.70 * taper);
}
`;

const VORTEX_ARC_VS = /* glsl */ `
uniform float u_time;
uniform float u_vortex;
uniform float u_alpha;
attribute vec3 aArcParams; // x: radius, y: ang0, z: speed
attribute float aArcFrac;
attribute float aArcLen;
attribute vec3 aColor;
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float r = mix(aArcParams.x, 3.65, u_vortex * 0.55);
  float th = aArcParams.y + max(0.0, u_time - ${VORTEX_START.toFixed(2)}) * aArcParams.z * (0.7 + 0.8 * u_vortex)
           + aArcFrac * aArcLen * (0.55 + 0.75 * u_vortex);
  float lift = pow(max(1e-4, u_vortex), 2.2) * (0.4 + mod(aArcParams.y, 2.6));
  vec3 p = vec3(cos(th) * r, 0.08 + lift, sin(th) * r);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  float env = sin(aArcFrac * 3.14159265);
  v_color = aColor * (0.55 + 0.95 * env);
  v_alpha = u_alpha * env;
}
`;

const SIMPLE_LINE_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  fragColor = vec4(v_color * v_alpha, v_alpha);
}
`;

const DIGIT_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_u;
uniform float u_env;
uniform vec2 u_scaleXY;
uniform float u_offsetY;

attribute vec2 aLocalXZ;
attribute vec3 aScatter;
attribute vec4 aMeta; // x: size, y: brightness, z: twPhase, w: twFreq
attribute vec3 aColor;

out vec3 v_color;
out float v_alpha;

void main() {
  if (u_env <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float scInT = 1.0 - smoothstep(0.0, 0.25, u_u);
  float scOutT = smoothstep(0.76, 1.0, u_u);
  float scIn = scInT * scInT;
  float scOut = scOutT * scOutT;
  float scK = scIn * 0.85 + scOut * 1.15;

  // Upright camera-aligned XY coordinates: +X screen-right, +Y screen-up
  float wx = aLocalXZ.x * u_scaleXY.x + aScatter.x * scK;
  float wy = aLocalXZ.y * u_scaleXY.y + u_offsetY + aScatter.y * scK;
  float wz = aScatter.z * scK * 0.45;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(wx, wy, wz, 1.0);
  gl_Position = clip;
  float twk = 0.64 + 0.36 * pow(max(1e-4, 0.5 + 0.5 * sin(u_time * aMeta.w + aMeta.z)), 1.6);
  float distSc = clamp(12.0 / max(clip.w, 3.0), 0.60, 1.55);
  v_color = aColor * aMeta.y * twk * 1.12;
  v_alpha = u_env;
  gl_PointSize = clamp(aMeta.x * u_pixelScale * 0.38 * distSc / max(clip.w, 1.5), 1.6, 10.5);
}
`;

const DIGIT_GLINT_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_u;
uniform float u_env;
uniform vec3 u_color;
uniform vec2 u_scaleXY;
uniform float u_offsetY;

attribute vec2 aLocalXZ;
attribute float aPhase;

out vec3 v_color;
out float v_alpha;

void main() {
  if (u_env <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float tw = pow(max(1e-4, sin(u_time * 7.5 + aPhase)), 2.2);
  float scInT = 1.0 - smoothstep(0.0, 0.25, u_u);
  float scOutT = smoothstep(0.76, 1.0, u_u);
  float scIn = scInT * scInT;
  float scOut = scOutT * scOutT;
  float keep = max(0.0, 1.0 - (scIn + scOut) * 0.85);
  float wx = aLocalXZ.x * u_scaleXY.x;
  float wy = aLocalXZ.y * u_scaleXY.y + u_offsetY;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(wx, wy, 0.0, 1.0);
  gl_Position = clip;
  v_color = mix(u_color, vec3(1.65, 1.60, 1.38), 0.54) * (0.72 + 2.05 * tw);
  v_alpha = u_env * keep * (0.35 + 0.65 * tw);
  gl_PointSize = clamp((0.40 + 0.82 * tw) * u_pixelScale * 0.58 / max(clip.w, 2.0), 4.5, 40.0);
}
`;

const STAR_FLARE_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float core = exp(-r * r * 36.0) * 2.1;
  float halo = exp(-r * 5.2) * 0.58;
  float hRay = exp(-abs(p.y) * 18.0) * exp(-abs(p.x) * 2.3) * 1.15;
  float vRay = exp(-abs(p.x) * 18.0) * exp(-abs(p.y) * 2.3) * 1.15;
  float val = (core + halo + hRay + vRay) * (1.0 - smoothstep(0.75, 1.0, r));
  fragColor = vec4(v_color * val * v_alpha, val * v_alpha);
}
`;

const TRAIL_VS = /* glsl */ `
uniform float u_pixelScale;
uniform float u_alpha;
attribute vec3 aColor;
attribute float aSize;
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  v_color = aColor;
  v_alpha = u_alpha;
  gl_PointSize = clamp(aSize * u_pixelScale * 0.085 / max(clip.w, 1.2), 1.6, 13.0);
}
`;

const HEAD_VS = /* glsl */ `
uniform float u_pixelScale;
uniform float u_alpha;
attribute vec3 aColor;
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  v_color = aColor;
  v_alpha = u_alpha;
  gl_PointSize = clamp(u_pixelScale * 2.1 / max(clip.w, 1.8), 42.0, 190.0);
}
`;

const IMPACT_VS = /* glsl */ `
uniform float u_sizePx;
uniform float u_intensity;
out float v_intensity;

void main() {
  if (u_intensity <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = u_sizePx;
  v_intensity = u_intensity;
}
`;

const IMPACT_FS = /* glsl */ `
in float v_intensity;
out vec4 fragColor;

void main() {
  if (v_intensity <= 0.005) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float core = exp(-r * r * 28.0) * 2.5;
  float halo = exp(-r * 3.8) * 0.72;
  float hStreak = exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 1.4) * 1.8;
  float vRay = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 2.6) * 0.95;
  vec2 d1 = vec2(p.x * 0.866 + p.y * 0.5, -p.x * 0.5 + p.y * 0.866);
  vec2 d2 = vec2(p.x * 0.866 - p.y * 0.5, p.x * 0.5 + p.y * 0.866);
  float diag = (exp(-abs(d1.y) * 24.0) * exp(-abs(d1.x) * 3.0)
              + exp(-abs(d2.y) * 24.0) * exp(-abs(d2.x) * 3.0)) * 0.55;
  float winT = 1.0 - smoothstep(0.65, 1.0, r);
  float win = winT * winT;
  vec3 col = vec3(1.60, 1.32, 0.68) * (core + halo + vRay + diag) + vec3(0.72, 1.45, 0.96) * hStreak;
  fragColor = vec4(col * v_intensity * win, v_intensity * win);
}
`;

const GLOW_QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GLOW_QUAD_FS = /* glsl */ `
uniform vec3 u_color;
uniform float u_alpha;
varying vec2 vUv;
void main() {
  if (u_alpha <= 0.002) discard;
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  float glow = exp(-r2 * 4.2) * (1.0 - smoothstep(0.55, 1.0, sqrt(r2)));
  gl_FragColor = vec4(u_color * glow * u_alpha, glow * u_alpha);
}
`;

const SILK_RIBBON_VS = /* glsl */ `
attribute vec2 aRibUv;
out vec2 v_uv;
void main() {
  v_uv = aRibUv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SILK_RIBBON_FS = /* glsl */ `
uniform float u_time;
uniform float u_alpha;
uniform float u_gain;
uniform vec3 u_colA;
uniform vec3 u_colB;

in vec2 v_uv;
out vec4 fragColor;

void main() {
  if (u_alpha <= 0.002) discard;
  float s = v_uv.x; // 0 = near ram hindquarters/mane, 1 = far tail end
  float w = v_uv.y; // 0..1 across ribbon width

  // Rich multi-filament calligraphic golden silk strands (matching Reference Banner)
  float edge = pow(max(1e-4, sin(w * 3.14159265)), 1.6);
  float w1 = (w - 0.50) * 8.0;
  float w2 = (w - 0.28) * 11.0;
  float w3 = (w - 0.72) * 11.0;
  float t1 = exp(-w1 * w1) * 0.95;
  float t2 = exp(-w2 * w2) * 0.52;
  float t3 = exp(-w3 * w3) * 0.52;
  float fine = 0.55 + 0.45 * sin(w * 34.0 + s * 12.0 - u_time * 5.6);
  float shimmer = 0.78 + 0.22 * sin(s * 20.0 - u_time * 7.8);

  // Seamless melt out from dissolving chest/neck (zero white clump) & long graceful taper
  float fadeIn = smoothstep(0.0, 0.07, s);
  float fadeOut = pow(max(1e-4, 1.0 - s), 0.78);
  float env = fadeIn * fadeOut * shimmer;

  vec3 col = mix(u_colA, u_colB, smoothstep(0.14, 0.90, s));
  float intensity = (edge * (0.36 + 0.34 * fine) + t1 + t2 + t3) * env * u_gain * u_alpha;
  fragColor = vec4(col, intensity);
}
`;

const SKY_STAR_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_alpha;
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
out vec3 v_color;
out float v_alpha;
void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  float tw = 0.58 + 0.42 * pow(max(1e-4, 0.5 + 0.5 * sin(u_time * 3.2 + aPhase)), 1.8);
  v_color = aColor * tw;
  v_alpha = u_alpha * (0.45 + 0.55 * tw);
  gl_PointSize = clamp(aSize * u_pixelScale * 0.085 / max(clip.w, 6.0), 1.2, 4.2);
}
`;

const SKY_FW_RAY_VS = /* glsl */ `
uniform float u_time;
uniform float u_alpha;
attribute vec3 aCenter;
attribute vec3 aDir;
attribute vec3 aColor;
attribute vec4 aShell; // x: phaseOffset, y: cycleDur, z: radius, w: segFrac
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float cyc = mod(u_time + aShell.x, aShell.y) / aShell.y;
  float bloom = smoothstep(0.0, 0.72, cyc);
  float ease = 1.0 - pow(max(1e-4, 1.0 - bloom), 2.6);
  float env = smoothstep(0.0, 0.08, cyc) * (1.0 - smoothstep(0.55, 0.96, cyc));

  float r = aShell.z * ease * aShell.w;
  float droop = 2.4 * pow(max(1e-4, ease), 2.8) * aShell.w * aShell.w;
  vec3 p = aCenter + aDir * r;
  p.y -= droop;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  float tip = pow(max(1e-4, aShell.w), 1.35);
  v_color = aColor * (0.42 + 1.15 * tip);
  v_alpha = u_alpha * env * (0.08 + 0.50 * tip);
}
`;

const SKY_FW_EMBER_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_alpha;
attribute vec3 aCenter;
attribute vec3 aDir;
attribute vec3 aColor;
attribute vec4 aShell; // x: phaseOffset, y: cycleDur, z: radius, w: seed
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float cyc = mod(u_time + aShell.x, aShell.y) / aShell.y;
  float bloom = smoothstep(0.0, 0.72, cyc);
  float ease = 1.0 - pow(max(1e-4, 1.0 - bloom), 2.6);
  float env = smoothstep(0.04, 0.14, cyc) * (1.0 - smoothstep(0.52, 0.96, cyc));
  float tw = 0.55 + 0.45 * sin(u_time * 18.0 + aShell.w * 37.0 + aDir.x * 46.0);

  vec3 p = aCenter + aDir * (aShell.z * ease);
  float trail = aShell.w;
  p.y -= 2.4 * pow(max(1e-4, ease), 2.8) * trail * trail;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  v_color = aColor * (0.95 + 0.75 * tw);
  v_alpha = u_alpha * env * tw * (0.28 + 0.85 * trail);
  gl_PointSize = clamp(u_pixelScale * 0.28 / max(clip.w, 8.0), 2.8, 5.2);
}
`;

const SKY_PETAL_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_alpha;
attribute vec3 aColor;
attribute vec4 aMeta; // x: size, y: phase, z: driftSpeed, w: spinSpeed
out vec3 v_color;
out float v_alpha;
out float v_rot;

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec3 p = position;
  float tt = u_time * aMeta.z + aMeta.y;
  p.x += sin(tt * 0.85) * 1.15;
  p.y = mod(p.y - u_time * (0.45 + 0.35 * aMeta.z) + 13.5, 13.0) + 0.8;
  p.z += cos(tt * 0.65) * 0.75;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  v_color = aColor;
  v_alpha = u_alpha * (0.48 + 0.40 * sin(u_time * 2.2 + aMeta.y));
  v_rot = u_time * aMeta.w + aMeta.y;
  gl_PointSize = clamp(aMeta.x * u_pixelScale * 0.26 / max(clip.w, 3.0), 4.0, 20.0);
}
`;

const SKY_PETAL_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
in float v_rot;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float c = cos(v_rot);
  float s = sin(v_rot);
  vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  // Soft elongated drifting blossom petal silhouette
  float d = length(vec2(q.x * 1.45, q.y * 0.92 + 0.14 * q.x * q.x));
  if (d > 1.0) discard;
  float body = (1.0 - smoothstep(0.32, 0.95, d)) * 0.72;
  float glow = exp(-d * d * 4.2) * 0.45;
  float a = (body + glow) * v_alpha;
  fragColor = vec4(v_color * a, a);
}
`;

const SHOCKWAVE_VS = /* glsl */ `
uniform float u_pixelScale;
uniform float u_dt;
uniform float u_alpha;
attribute vec3 aParams; // x: angle, y: ringScale or dr, z: liftY
attribute float aIsSpray;
attribute float aSize;
attribute vec3 aColor;
out vec3 v_color;
out float v_alpha;

void main() {
  if (u_alpha <= 0.002 || u_dt < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float uExp = 1.0 - pow(max(1e-4, 1.0 - clamp(u_dt / 0.95, 0.0, 1.0)), 2.4);
  float yy = aIsSpray > 0.5
    ? mix(0.22, 9.15, uExp) * clamp(0.72 + aParams.z * 0.55, 0.45, 1.05)
    : mix(0.24, 9.10, clamp(uExp * aParams.y, 0.0, 1.0));
  float dy = clamp(abs(yy - 4.84) / 4.57, 0.0, 1.0);
  float s = dy * dy * (3.0 - 2.0 * dy);
  float hgR = 0.43 + 2.96 * s + sin(dy * 3.14159265) * 0.60;
  float rr = aIsSpray > 0.5 ? max(0.30, hgR + aParams.y * 0.28) : hgR + 0.06;
  float ang = aParams.x + uExp * (aIsSpray > 0.5 ? 2.4 : 3.2);
  vec3 p = vec3(cos(ang) * rr, yy, sin(ang) * rr);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float atten = clamp(10.5 / max(clip.w, 1.5), 0.35, 1.65);
  v_color = aColor * atten;
  v_alpha = u_alpha * (1.0 - smoothstep(0.65, 1.0, uExp)) * 0.78;
  gl_PointSize = clamp(aSize * u_pixelScale * 0.095 / max(clip.w, 1.4), 1.8, 12.0);
}
`;

export class OpeningCountdown {
  constructor() {
    this.group = new THREE.Group();
    this.group.frustumCulled = false;
    this._emittedDigits = new Set();
    this._lastQualityScale = 0.30;
    this._disposables = [];
    this._disposed = false;

    // 1. Road & Bokeh (populated in rebuild)
    this.roadGeom = new THREE.BufferGeometry();
    this.roadUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_roadFlowZ: { value: 0 },
      u_vortex: { value: 0 },
      u_impactAge: { value: -1 },
      u_roadAlpha: { value: 1 },
    };
    this.roadMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.roadUniforms,
      vertexShader: ROAD_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.roadPoints = new THREE.Points(this.roadGeom, this.roadMat);
    this.roadPoints.frustumCulled = false;

    this.bokehGeom = new THREE.BufferGeometry();
    this.bokehUniforms = {
      u_pixelScale: { value: 500 },
      u_flowZ: { value: 0 },
      u_alpha: { value: 1 },
    };
    this.bokehMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.bokehUniforms,
      vertexShader: BOKEH_VS,
      fragmentShader: BOKEH_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.bokehPoints = new THREE.Points(this.bokehGeom, this.bokehMat);
    this.bokehPoints.frustumCulled = false;

    // 2. Perspective Star-River light streaks (220 streaks x 6 segments)
    this._buildStreaks();
    // 3. Spinning Vortex Arcs (120 arcs x 7 segments)
    this._buildVortexArcs();

    // 4. Screen-centered upright literary countdown title ("过年倒计时") & digits (3, 2, 1)
    this.digitSharedUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_u: { value: 0 },
      u_env: { value: 0 },
      u_color: { value: new THREE.Vector3(0.68, 2.02, 1.24) },
      u_scaleXY: { value: new THREE.Vector2(3.6, 3.6) },
      u_offsetY: { value: -0.58 },
    };
    this.digitMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.digitSharedUniforms,
      vertexShader: DIGIT_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.digitGlintMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.digitSharedUniforms,
      vertexShader: DIGIT_GLINT_VS,
      fragmentShader: STAR_FLARE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.titleUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_u: { value: 0.5 },
      u_env: { value: 0 },
      u_color: { value: new THREE.Vector3(...COUNTDOWN_TITLE_COLOR) },
      u_scaleXY: { value: new THREE.Vector2(6.8, 1.7) },
      u_offsetY: { value: 1.48 },
    };
    this.titleMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.titleUniforms,
      vertexShader: DIGIT_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.titleGlintMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.titleUniforms,
      vertexShader: DIGIT_GLINT_VS,
      fragmentShader: STAR_FLARE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.digits = {};
    this.digitGroup = new THREE.Group();
    for (const slot of COUNTDOWN_SLOTS) {
      const cloud = sampleDigitCloud(slot.digit, slot.color);
      const pts = new THREE.Points(cloud.geom, this.digitMat);
      pts.frustumCulled = false;
      pts.visible = false;
      pts.renderOrder = 12;
      const glints = new THREE.Points(cloud.heroGeom, this.digitGlintMat);
      glints.frustumCulled = false;
      glints.visible = false;
      glints.renderOrder = 12;
      this.digitGroup.add(pts, glints);
      this.digits[slot.digit] = { pts, glints, cloud, slot };
    }

    const titleCloud = sampleLabelCloud(COUNTDOWN_TITLE, COUNTDOWN_TITLE_COLOR, {
      width: 640,
      height: 160,
      font: TITLE_FONT,
      yOffset: 4,
      nEdge: 1400,
      nFill: 500,
      nWake: 200,
      nHero: 24,
      seed: 2027999,
      accentRgb: COUNTDOWN_TITLE_ACCENT,
      edgeSpread: 0.0042,
    });
    const titlePts = new THREE.Points(titleCloud.geom, this.titleMat);
    titlePts.frustumCulled = false;
    titlePts.visible = false;
    titlePts.renderOrder = 12;
    const titleGlints = new THREE.Points(titleCloud.heroGeom, this.titleGlintMat);
    titleGlints.frustumCulled = false;
    titleGlints.visible = false;
    titleGlints.renderOrder = 12;
    this.digitGroup.add(titlePts, titleGlints);
    this.countdownTitle = {
      pts: titlePts,
      glints: titleGlints,
      cloud: titleCloud,
      uniforms: this.titleUniforms,
    };

    // Soft upright radial aura behind the centered countdown text
    const glowGeom = new THREE.PlaneGeometry(8.5, 6.2);
    this.digitGlowUniforms = {
      u_color: { value: new THREE.Vector3(0.45, 1.38, 0.72) },
      u_alpha: { value: 0 },
    };
    this.digitGlowMat = new THREE.ShaderMaterial({
      uniforms: this.digitGlowUniforms,
      vertexShader: GLOW_QUAD_VS,
      fragmentShader: GLOW_QUAD_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.digitGlowMesh = new THREE.Mesh(glowGeom, this.digitGlowMat);
    this.digitGlowMesh.position.set(0, 0.25, -0.05);
    this.digitGlowMesh.renderOrder = 11;
    this.digitGlowMesh.frustumCulled = false;
    this.digitGlowMesh.visible = false;
    this._disposables.push(glowGeom, this.digitGlowMat);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!this._disposed) this._resampleTextClouds();
      }).catch(() => {});
    }

    // 5. Single Hero Golden Ram + 9 Flowing Golden Silk Ribbons + Fine Ember Wake
    this._buildCometStreams();
    this.sheep = new SheepParticles();

    // 5b. Prismatic Rainbow-Aurora Road Light Surface ("彩光")
    this._buildRoadAurora();

    // 5b2. Big Bright 3D-Particle Year Marker (2027) along Golden Ram's path
    this._buildPathYearMarkers('2027');

    // 5c. Festive Night-Sky Background (Twinkling Stars + Distant Fireworks + Drifting Blossom Petals)
    this._buildSkyStars();
    this._buildSkyFireworks();
    this._buildSkyPetals();

    // 6. Impact Flash + Expanding 3D Shockwave Ring
    this._buildImpactAndShockwave();

    this.digitGroup.add(this.digitGlowMesh);
    this.skyGroup = new THREE.Group();
    this.skyGroup.add(
      this.skyStarPoints,
      this.skyFireworkLines,
      this.skyFireworkEmbers,
      this.skyPetalPoints
    );
    this.group.add(
      this.skyGroup,
      this.roadAuroraMesh,
      this.pathYearGroup,
      this.roadPoints,
      this.bokehPoints,
      this.streakLines,
      this.vortexArcs,
      this.digitGroup,
      ...this.silkRibbons.map((r) => r.mesh),
      this.streamTrailPoints,
      this.sheep.group,
      this.shockwavePoints,
      this.impactFlashPoint
    );

    this.rebuild(this._lastQualityScale);
  }

  _buildStreaks() {
    const rng = new RNG(202708);
    const nStreaks = 220;
    const segs = 6;
    const vertCount = nStreaks * segs * 2;
    const pos = new Float32Array(vertCount * 3);
    const cols = new Float32Array(vertCount * 3);
    const fracs = new Float32Array(vertCount);
    const palette = [
      [0.24, 1.24, 0.72], // Emerald
      [0.42, 1.48, 0.86], // Jade
      [1.62, 1.28, 0.48], // Champagne Gold
      [1.36, 1.34, 1.02], // Warm Ivory
      [0.16, 0.96, 0.54], // Pine Emerald
      [1.56, 1.38, 0.74], // Pale Gold
    ];
    let vi = 0;
    for (let k = 0; k < nStreaks; k++) {
      const sx = rng.between(-13.0, 13.0);
      const sz = rng.between(-22.0, 22.0);
      const sy = -0.38 - 0.015 * sx * sx;
      const c = palette[k % palette.length];
      for (let s = 0; s < segs; s++) {
        const f0 = s / segs;
        const f1 = (s + 1) / segs;
        for (const f of [f0, f1]) {
          pos[vi * 3] = sx;
          pos[vi * 3 + 1] = sy;
          pos[vi * 3 + 2] = sz;
          cols[vi * 3] = c[0];
          cols[vi * 3 + 1] = c[1];
          cols[vi * 3 + 2] = c[2];
          fracs[vi] = f;
          vi++;
        }
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
    geom.setAttribute('aFrac', new THREE.BufferAttribute(fracs, 1));
    this.streakUniforms = {
      u_flowZ: { value: 0 },
      u_alpha: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.streakUniforms,
      vertexShader: STREAK_VS,
      fragmentShader: SIMPLE_LINE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.streakLines = new THREE.LineSegments(geom, mat);
    this.streakLines.frustumCulled = false;
    this._disposables.push(geom, mat);
  }

  _buildVortexArcs() {
    const rng = new RNG(5509);
    const nArcs = 120;
    const segs = 7;
    const vertCount = nArcs * segs * 2;
    const dummyPos = new Float32Array(vertCount * 3);
    const params = new Float32Array(vertCount * 3);
    const fracs = new Float32Array(vertCount);
    const lens = new Float32Array(vertCount);
    const cols = new Float32Array(vertCount * 3);
    const palette = [
      [1.38, 1.10, 0.52],
      [0.46, 1.28, 0.72],
      [1.24, 1.18, 0.78],
    ];
    let vi = 0;
    for (let i = 0; i < nArcs; i++) {
      const r = rng.between(1.2, 11.5);
      const ang0 = rng.between(0, TAU);
      const len = rng.between(0.30, 0.88);
      const spd = 1.6 + 3.2 / (1 + r * 0.28);
      const c = palette[i % 3];
      for (let s = 0; s < segs; s++) {
        for (const f of [s / segs, (s + 1) / segs]) {
          params[vi * 3] = r;
          params[vi * 3 + 1] = ang0;
          params[vi * 3 + 2] = spd;
          fracs[vi] = f;
          lens[vi] = len;
          cols[vi * 3] = c[0];
          cols[vi * 3 + 1] = c[1];
          cols[vi * 3 + 2] = c[2];
          vi++;
        }
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    geom.setAttribute('aArcParams', new THREE.BufferAttribute(params, 3));
    geom.setAttribute('aArcFrac', new THREE.BufferAttribute(fracs, 1));
    geom.setAttribute('aArcLen', new THREE.BufferAttribute(lens, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
    this.vortexArcUniforms = {
      u_time: { value: 0 },
      u_vortex: { value: 0 },
      u_alpha: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.vortexArcUniforms,
      vertexShader: VORTEX_ARC_VS,
      fragmentShader: SIMPLE_LINE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.vortexArcs = new THREE.LineSegments(geom, mat);
    this.vortexArcs.frustumCulled = false;
    this.vortexArcs.visible = false;
    this._disposables.push(geom, mat);
  }

  _buildCometStreams() {
    const rng = new RNG(202766);

    // 9 sweeping translucent luminous golden silk-energy ribbons behind the Hero Ram
    this.silkRibbons = [];
    const quadIndices = [];
    for (let i = 0; i < SPINE_SAMPLES - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      quadIndices.push(a, b, c, b, d, c);
    }
    for (const spec of SILK_RIBBON_SPECS) {
      const vertCount = SPINE_SAMPLES * 2;
      const pos = new Float32Array(vertCount * 3);
      const uv = new Float32Array(vertCount * 2);
      for (let i = 0; i < SPINE_SAMPLES; i++) {
        const s = 1 - i / (SPINE_SAMPLES - 1); // 0 = near ram, 1 = tail end
        uv[i * 4] = s;
        uv[i * 4 + 1] = 0;
        uv[i * 4 + 2] = s;
        uv[i * 4 + 3] = 1;
      }
      const posAttr = new THREE.BufferAttribute(pos, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', posAttr);
      geom.setAttribute('aRibUv', new THREE.BufferAttribute(uv, 2));
      geom.setIndex(quadIndices);

      const uniforms = {
        u_time: { value: 0 },
        u_alpha: { value: 1 },
        u_gain: { value: spec.gain },
        u_colA: { value: new THREE.Vector3(...spec.colA) },
        u_colB: { value: new THREE.Vector3(...spec.colB) },
      };
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: SILK_RIBBON_VS,
        fragmentShader: SILK_RIBBON_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.renderOrder = 9;
      mesh.frustumCulled = false;
      this.silkRibbons.push({ spec, geom, mat, uniforms, posAttr, mesh });
      this._disposables.push(geom, mat);
    }

    // Fine gold-amber ember stardust wake drifting along the 9 silk ribbon paths
    const total = HERO_TRAIL_EMBERS;
    this._trailTau = new Float32Array(total);
    this._trailRad = new Float32Array(total);
    this._trailAng = new Float32Array(total);
    this._trailPh = new Float32Array(total);
    this._trailBaseSz = new Float32Array(total);
    this._trailRibbon = new Uint8Array(total);

    for (let i = 0; i < total; i++) {
      this._trailRibbon[i] = i % SILK_RIBBON_COUNT;
      this._trailTau[i] = Math.pow(rng.rand(), 0.90);
      this._trailRad[i] = Math.pow(rng.rand(), 0.78);
      this._trailAng[i] = rng.between(0, TAU);
      this._trailPh[i] = rng.between(0, TAU);
      this._trailBaseSz[i] = rng.pick([0.65, 0.95, 1.35, 1.9], [0.50, 0.34, 0.12, 0.04]);
    }

    const pos = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    const sz = new Float32Array(total);

    this._trailPosAttr = new THREE.BufferAttribute(pos, 3);
    this._trailPosAttr.setUsage(THREE.DynamicDrawUsage);
    this._trailColAttr = new THREE.BufferAttribute(col, 3);
    this._trailColAttr.setUsage(THREE.DynamicDrawUsage);
    this._trailSzAttr = new THREE.BufferAttribute(sz, 1);
    this._trailSzAttr.setUsage(THREE.DynamicDrawUsage);

    const trailGeom = new THREE.BufferGeometry();
    trailGeom.setAttribute('position', this._trailPosAttr);
    trailGeom.setAttribute('aColor', this._trailColAttr);
    trailGeom.setAttribute('aSize', this._trailSzAttr);

    this.trailUniforms = {
      u_pixelScale: { value: 500 },
      u_alpha: { value: 1 },
    };
    const trailMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.trailUniforms,
      vertexShader: TRAIL_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.streamTrailPoints = new THREE.Points(trailGeom, trailMat);
    this.streamTrailPoints.renderOrder = 9;
    this.streamTrailPoints.frustumCulled = false;

    this._spines = Array.from({ length: SILK_RIBBON_COUNT }, () => new Float32Array(SPINE_SAMPLES * 3));
    this._anchor = new THREE.Vector3();
    this._view = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._sheepVelocity = [0, 0, 0];
    this._disposables.push(trailGeom, trailMat);
  }

  _buildSkyStars() {
    this.skyStarGeom = new THREE.BufferGeometry();
    this.skyStarUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_alpha: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.skyStarUniforms,
      vertexShader: SKY_STAR_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.skyStarPoints = new THREE.Points(this.skyStarGeom, mat);
    this.skyStarPoints.renderOrder = 1;
    this.skyStarPoints.frustumCulled = false;
    this._disposables.push(this.skyStarGeom, mat);
  }

  _buildSkyFireworks() {
    const rng = new RNG(202788);
    // 5 distant sky firework shells in emerald green-gold framing the upper sky
    const shells = [
      { cx: 21.2, cy: 8.2, cz: 29, phase: 0.35, dur: 2.55, radius: 5.2, rays: 68, colA: [2.42, 1.72, 0.42], colB: [2.48, 1.12, 0.22] }, // Left Champagne Gold Chrysanthemum
      { cx: -22.6, cy: 8.6, cz: 28, phase: 1.45, dur: 2.65, radius: 5.4, rays: 68, colA: [0.36, 2.02, 1.12], colB: [2.42, 1.82, 0.46] }, // Right Emerald-Gold Starburst
      { cx: -17.8, cy: 12.8, cz: 35, phase: 0.90, dur: 2.95, radius: 6.0, rays: 64, colA: [0.28, 1.72, 0.88], colB: [1.58, 1.98, 0.94] }, // Upper-Right Jade Willow
      { cx: 17.4, cy: 12.4, cz: 34, phase: 2.05, dur: 2.80, radius: 5.4, rays: 64, colA: [2.35, 1.92, 0.68], colB: [0.68, 1.88, 1.04] }, // Upper-Left Gold-Jade Peony
      { cx: -7.5, cy: 17.0, cz: 39, phase: 1.75, dur: 2.45, radius: 4.2, rays: 58, colA: [2.25, 1.78, 0.62], colB: [1.72, 1.56, 0.98] }, // Far-Upper Warm Gold Sparkler
    ];
    const segs = 9;
    let totalRays = 0;
    for (const s of shells) totalRays += s.rays;

    const rayVerts = totalRays * segs * 2;
    const rDummy = new Float32Array(rayVerts * 3);
    const rCenter = new Float32Array(rayVerts * 3);
    const rDir = new Float32Array(rayVerts * 3);
    const rCol = new Float32Array(rayVerts * 3);
    const rShell = new Float32Array(rayVerts * 4);

    const emberCount = totalRays * segs;
    const eDummy = new Float32Array(emberCount * 3);
    const eCenter = new Float32Array(emberCount * 3);
    const eDir = new Float32Array(emberCount * 3);
    const eCol = new Float32Array(emberCount * 3);
    const eShell = new Float32Array(emberCount * 4);

    let rvi = 0;
    let evi = 0;
    for (const sh of shells) {
      for (let i = 0; i < sh.rays; i++) {
        // Fibonacci sphere direction with slight organic jitter
        const t = (i + 0.5) / sh.rays;
        const phi = Math.acos(1 - 2 * t) + rng.normal(0, 0.08);
        const theta = i * 2.399963 + rng.normal(0, 0.10);
        const dx = Math.sin(phi) * Math.cos(theta);
        const dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(theta) * 0.65;
        const rMul = sh.radius * rng.between(0.76, 1.08);
        for (let s = 0; s < segs; s++) {
          const f0 = s / segs;
          const f1 = (s + 1) / segs;
          for (const f of [f0, f1]) {
            rCenter[rvi * 3] = sh.cx;
            rCenter[rvi * 3 + 1] = sh.cy;
            rCenter[rvi * 3 + 2] = sh.cz;
            rDir[rvi * 3] = dx;
            rDir[rvi * 3 + 1] = dy;
            rDir[rvi * 3 + 2] = dz;
            rCol[rvi * 3] = lerp(sh.colA[0], sh.colB[0], f);
            rCol[rvi * 3 + 1] = lerp(sh.colA[1], sh.colB[1], f);
            rCol[rvi * 3 + 2] = lerp(sh.colA[2], sh.colB[2], f);
            rShell[rvi * 4] = sh.phase;
            rShell[rvi * 4 + 1] = sh.dur;
            rShell[rvi * 4 + 2] = rMul;
            rShell[rvi * 4 + 3] = f;
            rvi++;
          }
        }

        for (let s = 0; s < segs; s++) {
          eCenter[evi * 3] = sh.cx;
          eCenter[evi * 3 + 1] = sh.cy;
          eCenter[evi * 3 + 2] = sh.cz;
          eDir[evi * 3] = dx;
          eDir[evi * 3 + 1] = dy;
          eDir[evi * 3 + 2] = dz;
          eCol[evi * 3] = sh.colB[0];
          eCol[evi * 3 + 1] = sh.colB[1];
          eCol[evi * 3 + 2] = sh.colB[2];
          eShell[evi * 4] = sh.phase;
          eShell[evi * 4 + 1] = sh.dur;
          eShell[evi * 4 + 2] = rMul * (s + rng.between(0.7, 1)) / segs;
          eShell[evi * 4 + 3] = (s + 0.97) / segs;
          evi++;
        }
      }
    }

    const rGeom = new THREE.BufferGeometry();
    rGeom.setAttribute('position', new THREE.BufferAttribute(rDummy, 3));
    rGeom.setAttribute('aCenter', new THREE.BufferAttribute(rCenter, 3));
    rGeom.setAttribute('aDir', new THREE.BufferAttribute(rDir, 3));
    rGeom.setAttribute('aColor', new THREE.BufferAttribute(rCol, 3));
    rGeom.setAttribute('aShell', new THREE.BufferAttribute(rShell, 4));

    const eGeom = new THREE.BufferGeometry();
    eGeom.setAttribute('position', new THREE.BufferAttribute(eDummy, 3));
    eGeom.setAttribute('aCenter', new THREE.BufferAttribute(eCenter, 3));
    eGeom.setAttribute('aDir', new THREE.BufferAttribute(eDir, 3));
    eGeom.setAttribute('aColor', new THREE.BufferAttribute(eCol, 3));
    eGeom.setAttribute('aShell', new THREE.BufferAttribute(eShell, 4));

    this.skyFireworkUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_alpha: { value: 1 },
    };

    const rMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.skyFireworkUniforms,
      vertexShader: SKY_FW_RAY_VS,
      fragmentShader: SIMPLE_LINE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const eMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.skyFireworkUniforms,
      vertexShader: SKY_FW_EMBER_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.skyFireworkLines = new THREE.LineSegments(rGeom, rMat);
    this.skyFireworkLines.renderOrder = 2;
    this.skyFireworkLines.frustumCulled = false;

    this.skyFireworkEmbers = new THREE.Points(eGeom, eMat);
    this.skyFireworkEmbers.renderOrder = 2;
    this.skyFireworkEmbers.frustumCulled = false;

    this._disposables.push(rGeom, rMat, eGeom, eMat);
  }

  _buildSkyPetals() {
    const rng = new RNG(202792);
    const count = 140;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const meta = new Float32Array(count * 4);
    const palette = [
      [1.92, 1.54, 0.68], // Champagne gold
      [0.72, 1.68, 0.98], // Jade-emerald
      [1.68, 1.58, 1.24], // Warm ivory
    ];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rng.between(-18.0, 18.0);
      pos[i * 3 + 1] = rng.between(1.2, 13.5);
      pos[i * 3 + 2] = rng.between(-6.0, 26.0);
      const c = palette[i % palette.length];
      col[i * 3] = c[0];
      col[i * 3 + 1] = c[1];
      col[i * 3 + 2] = c[2];
      meta[i * 4] = rng.between(0.45, 1.15);
      meta[i * 4 + 1] = rng.between(0, TAU);
      meta[i * 4 + 2] = rng.between(0.45, 1.25);
      meta[i * 4 + 3] = rng.between(-1.4, 1.4);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    this.skyPetalUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_alpha: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.skyPetalUniforms,
      vertexShader: SKY_PETAL_VS,
      fragmentShader: SKY_PETAL_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.skyPetalPoints = new THREE.Points(geom, mat);
    this.skyPetalPoints.renderOrder = 3;
    this.skyPetalPoints.frustumCulled = false;
    this._disposables.push(geom, mat);
  }

  _buildRoadAurora() {
    const geom = new THREE.PlaneGeometry(ROAD_WIDTH, 44, 48, 48);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setY(i, ROAD_Y - 0.015 * x * x);
    }
    pos.needsUpdate = true;

    this.roadAuroraUniforms = {
      u_time: { value: 0 },
      u_roadFlowZ: { value: 0 },
      u_alpha: { value: 1 },
      u_hoofLights: { value: this.sheep.contacts },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.roadAuroraUniforms,
      vertexShader: ROAD_AURORA_VS,
      fragmentShader: ROAD_AURORA_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.roadAuroraMesh = new THREE.Mesh(geom, mat);
    this.roadAuroraMesh.frustumCulled = false;
    this._disposables.push(geom, mat);
  }

  _disposePathYearMarkers() {
    if (!this.pathYearMarker) return;
    for (const d of this.pathYearMarker.disposables || []) d.dispose?.();
    this.pathYearGroup?.remove(this.pathYearMarker.root);
    this.pathYearMarker = null;
  }

  _buildPathYearMarkers(endYear = '2027') {
    if (!this.pathYearGroup) {
      this.pathYearGroup = new THREE.Group();
      this.pathYearGroup.frustumCulled = false;
    }
    this._disposePathYearMarkers();

    const yearColor = [1.55, 1.18, 0.48];
    const cloud = sampleLabelCloud(Array.from(endYear).join('\u2009'), yearColor, {
      width: 768,
      height: 260,
      font: PATH_YEAR_FONT,
      yOffset: 6,
      nEdge: 8000,
      nFill: 5300,
      nWake: 1200,
      nHero: 24,
      seed: 202788,
      accentRgb: [0.58, 1.38, 0.82],
      edgeSpread: 0.0025,
    });

    const uniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_alpha: { value: 0.85 },
      u_disperse: { value: 0 },
      u_scaleXY: { value: new THREE.Vector2(11.6, 4.00) },
      u_depthSpan: { value: 0.95 },
    };
    const glintUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_alpha: { value: 0.85 },
      u_disperse: { value: 0 },
      u_scaleXY: { value: new THREE.Vector2(11.6, 4.00) },
      u_depthSpan: { value: 0.95 },
      u_color: { value: new THREE.Vector3(...yearColor) },
    };

    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      vertexShader: PATH_YEAR_VS,
      fragmentShader: PATH_YEAR_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const glintMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: glintUniforms,
      vertexShader: PATH_YEAR_GLINT_VS,
      fragmentShader: STAR_FLARE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const pts = new THREE.Points(cloud.geom, mat);
    pts.renderOrder = 1;
    pts.frustumCulled = false;

    const glints = new THREE.Points(cloud.heroGeom, glintMat);
    glints.renderOrder = 2;
    glints.frustumCulled = false;

    const basePos = [-0.35, ROAD_Y + 2.85, RUN_END + 8.60];
    const root = new THREE.Group();
    root.position.set(basePos[0], basePos[1], basePos[2]);
    root.frustumCulled = false;
    root.add(pts, glints);
    this.pathYearGroup.add(root);

    this.pathYearMarker = {
      endYear,
      root,
      pts,
      glints,
      cloud,
      uniforms,
      glintUniforms,
      basePos,
      disposables: [cloud.geom, cloud.heroGeom, mat, glintMat],
    };
  }

  setYear(ageText) {
    const endYear = parseOpeningYear(ageText);
    if (this.pathYearMarker && this.pathYearMarker.endYear === endYear) return;
    this._buildPathYearMarkers(endYear);
  }

  _updatePathYearMarkers(t, camera, pixelScale = 500, frozen = false) {
    const m = this.pathYearMarker;
    if (!m || !this.pathYearGroup) return;

    const alpha = frozen
      ? 0.95
      : lerp(0.85, 1.05, smoothstep(0.6, COUNTDOWN_END, t))
        * (1 - smoothstep(COUNTDOWN_END + 0.30, VORTEX_START + 0.72, t));
    const disperse = frozen ? 0 : smoothstep(COUNTDOWN_END + 0.15, VORTEX_START + 0.65, t);
    const visible = alpha > 0.005;
    m.root.visible = visible;
    if (!visible) return;

    const breath = frozen ? 0 : 0.06 * Math.sin(t * 1.9);
    m.root.position.set(m.basePos[0], m.basePos[1] + breath, m.basePos[2]);
    if (camera?.position) {
      const yaw = Math.atan2(camera.position.x - m.basePos[0], camera.position.z - m.basePos[2]);
      m.root.rotation.set(0, yaw + 0.16, 0);
    }
    const timeVal = frozen ? 1.45 : t;
    m.uniforms.u_time.value = timeVal;
    m.uniforms.u_pixelScale.value = pixelScale;
    m.uniforms.u_alpha.value = alpha;
    m.uniforms.u_disperse.value = disperse;
    m.glintUniforms.u_time.value = timeVal;
    m.glintUniforms.u_pixelScale.value = pixelScale;
    m.glintUniforms.u_alpha.value = alpha;
    m.glintUniforms.u_disperse.value = disperse;
  }

  _buildImpactAndShockwave() {
    const flashGeom = new THREE.BufferGeometry();
    flashGeom.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.25, 0], 3));
    this.impactUniforms = {
      u_sizePx: { value: 260 },
      u_intensity: { value: 0 },
    };
    const flashMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.impactUniforms,
      vertexShader: IMPACT_VS,
      fragmentShader: IMPACT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.impactFlashPoint = new THREE.Points(flashGeom, flashMat);
    this.impactFlashPoint.frustumCulled = false;

    const ringSpecs = [
      { scale: 1.00, color: [1.62, 1.30, 0.56], size: 4.2, count: 220 },
      { scale: 0.86, color: [0.64, 1.48, 0.88], size: 3.0, count: 220 },
      { scale: 1.12, color: [1.46, 1.40, 1.04], size: 2.4, count: 220 },
    ];
    const nRings = ringSpecs.reduce((s, r) => s + r.count, 0);
    const nSpray = 700;
    const total = nRings + nSpray;
    const dummyPos = new Float32Array(total * 3);
    const params = new Float32Array(total * 3);
    const isSpray = new Float32Array(total);
    const sizes = new Float32Array(total);
    const cols = new Float32Array(total * 3);

    let idx = 0;
    for (const ring of ringSpecs) {
      for (let i = 0; i < ring.count; i++) {
        params[idx * 3] = (i / ring.count) * TAU;
        params[idx * 3 + 1] = ring.scale;
        params[idx * 3 + 2] = 0;
        isSpray[idx] = 0;
        sizes[idx] = ring.size;
        cols[idx * 3] = ring.color[0];
        cols[idx * 3 + 1] = ring.color[1];
        cols[idx * 3 + 2] = ring.color[2];
        idx++;
      }
    }
    const rng = new RNG(5588);
    const sprayPal = [
      [1.52, 1.24, 0.52],
      [0.58, 1.42, 0.84],
      [1.38, 1.34, 0.98],
    ];
    for (let i = 0; i < nSpray; i++) {
      params[idx * 3] = rng.between(0, TAU);
      params[idx * 3 + 1] = rng.normal(0, 0.68);
      params[idx * 3 + 2] = Math.pow(rng.rand(), 1.7) * 0.55;
      isSpray[idx] = 1;
      sizes[idx] = rng.pick([1.3, 1.9, 2.6], [0.55, 0.33, 0.12]);
      const c = sprayPal[i % 3];
      cols[idx * 3] = c[0] * 0.85;
      cols[idx * 3 + 1] = c[1] * 0.85;
      cols[idx * 3 + 2] = c[2] * 0.85;
      idx++;
    }

    const swGeom = new THREE.BufferGeometry();
    swGeom.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    swGeom.setAttribute('aParams', new THREE.BufferAttribute(params, 3));
    swGeom.setAttribute('aIsSpray', new THREE.BufferAttribute(isSpray, 1));
    swGeom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    swGeom.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));

    this.shockwaveUniforms = {
      u_pixelScale: { value: 500 },
      u_dt: { value: -1 },
      u_alpha: { value: 0 },
    };
    const swMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.shockwaveUniforms,
      vertexShader: SHOCKWAVE_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.shockwavePoints = new THREE.Points(swGeom, swMat);
    this.shockwavePoints.frustumCulled = false;
    this.shockwavePoints.visible = false;

    this._disposables.push(flashGeom, flashMat, swGeom, swMat);
  }

  rebuild(qualityScale = 0.30) {
    this._lastQualityScale = qualityScale;
    const scaleFactor = clamp(qualityScale / 0.30, 0.48, 1.5);
    const nRiv = Math.max(2400, Math.round(6250 * scaleFactor));
    const nBk = Math.max(260, Math.round(900 * scaleFactor));
    const rng = new RNG(202799);

    const rPos = new Float32Array(nRiv * 3);
    const rCol = new Float32Array(nRiv * 3);
    const rSz = new Float32Array(nRiv);
    const rPh = new Float32Array(nRiv);
    const rLift = new Float32Array(nRiv);

    for (let i = 0; i < nRiv; i++) {
      const rx = rng.between(-ROAD_WIDTH / 2, ROAD_WIDTH / 2);
      const rz = rng.between(-22.0, 22.0);
      const ry = -0.38 - 0.015 * rx * rx + 0.24 * Math.sin(rx * 0.36 + rz * 0.25) + rng.normal(0, 0.14);
      rPos[i * 3] = rx;
      rPos[i * 3 + 1] = ry;
      rPos[i * 3 + 2] = rz;

      // 5-band rainbow-starlight prismatic gradient across the arched Star-River road
      const uc = clamp(0.5 - rx / ROAD_WIDTH + rng.normal(0, 0.06), 0, 1);
      const edgeTaper = clamp(1 - Math.pow(2 * Math.abs(rx) / ROAD_WIDTH, 3.0), 0.16, 1.0);
      const gain = rng.between(0.55, 1.48) * edgeTaper;
      const band = uc * 4.0;
      const stops = [
        [0.18, 0.88, 0.48], // Deep Emerald
        [0.38, 1.24, 0.72], // Jade-Mint
        [1.52, 1.20, 0.44], // Champagne Gold
        [0.82, 1.32, 0.56], // Golden-Jade
        [0.24, 1.02, 0.54], // Pine Emerald
      ];
      const bi = Math.min(3, Math.floor(band));
      const bf = band - bi;
      rCol[i * 3] = lerp(stops[bi][0], stops[bi + 1][0], bf) * gain;
      rCol[i * 3 + 1] = lerp(stops[bi][1], stops[bi + 1][1], bf) * gain;
      rCol[i * 3 + 2] = lerp(stops[bi][2], stops[bi + 1][2], bf) * gain;
      rSz[i] = rng.pick([1.6, 2.4, 3.6], [0.58, 0.30, 0.12]);
      rPh[i] = rng.between(0, TAU);
      rLift[i] = rng.between(0.6, 3.2);
    }

    this.roadGeom.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    this.roadGeom.setAttribute('aColor', new THREE.BufferAttribute(rCol, 3));
    this.roadGeom.setAttribute('aSize', new THREE.BufferAttribute(rSz, 1));
    this.roadGeom.setAttribute('aPhase', new THREE.BufferAttribute(rPh, 1));
    this.roadGeom.setAttribute('aLift', new THREE.BufferAttribute(rLift, 1));

    const bPos = new Float32Array(nBk * 3);
    const bCol = new Float32Array(nBk * 3);
    const bSz = new Float32Array(nBk);
    const bPal = [
      [1.35, 1.04, 0.42],
      [0.34, 1.12, 0.62],
      [0.86, 1.24, 0.68],
      [1.12, 1.08, 0.84],
    ];
    for (let i = 0; i < nBk; i++) {
      bPos[i * 3] = rng.between(-13.5, 13.5);
      bPos[i * 3 + 1] = rng.between(-0.6, 9.2);
      bPos[i * 3 + 2] = rng.between(-22.0, 20.0);
      const c = bPal[rng.int(4)];
      const g = rng.between(0.22, 0.62);
      bCol[i * 3] = c[0] * g;
      bCol[i * 3 + 1] = c[1] * g;
      bCol[i * 3 + 2] = c[2] * g;
      bSz[i] = rng.pick([2.2, 3.8, 6.4, 9.8], [0.46, 0.28, 0.17, 0.09]);
    }
    this.bokehGeom.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    this.bokehGeom.setAttribute('aColor', new THREE.BufferAttribute(bCol, 3));
    this.bokehGeom.setAttribute('aSize', new THREE.BufferAttribute(bSz, 1));

    // Upper-sky deep twinkling starfield
    const nSky = Math.max(1300, Math.round(4600 * scaleFactor));
    const sPos = new Float32Array(nSky * 3);
    const sCol = new Float32Array(nSky * 3);
    const sSz = new Float32Array(nSky);
    const sPh = new Float32Array(nSky);
    const sPal = [
      [1.42, 1.38, 1.20], // Warm ivory
      [1.68, 1.38, 0.66], // Soft champagne gold
      [0.78, 1.52, 1.02], // Emerald-jade star
      [1.48, 1.22, 0.72], // Pale gold
    ];
    for (let i = 0; i < nSky; i++) {
      sPos[i * 3] = rng.between(-38.0, 38.0);
      sPos[i * 3 + 1] = rng.between(1.2, 24.0);
      sPos[i * 3 + 2] = rng.between(14.0, 48.0);
      const c = sPal[i % sPal.length];
      const g = rng.between(0.45, 1.15);
      sCol[i * 3] = c[0] * g;
      sCol[i * 3 + 1] = c[1] * g;
      sCol[i * 3 + 2] = c[2] * g;
      sSz[i] = rng.pick([1.1, 1.6, 2.3, 3.2], [0.54, 0.28, 0.13, 0.05]);
      sPh[i] = rng.between(0, TAU);
    }
    this.skyStarGeom.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.skyStarGeom.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3));
    this.skyStarGeom.setAttribute('aSize', new THREE.BufferAttribute(sSz, 1));
    this.skyStarGeom.setAttribute('aPhase', new THREE.BufferAttribute(sPh, 1));
  }

  _resampleTextClouds() {
    for (const slot of COUNTDOWN_SLOTS) {
      const entry = this.digits[slot.digit];
      if (!entry) continue;
      const next = sampleDigitCloud(slot.digit, slot.color);
      entry.cloud.geom.dispose();
      entry.cloud.heroGeom.dispose();
      entry.cloud = next;
      entry.pts.geometry = next.geom;
      entry.glints.geometry = next.heroGeom;
    }
    if (this.countdownTitle) {
      const nextTitle = sampleLabelCloud(COUNTDOWN_TITLE, COUNTDOWN_TITLE_COLOR, {
        width: 640,
        height: 160,
        font: TITLE_FONT,
        yOffset: 4,
        nEdge: 1400,
        nFill: 500,
        nWake: 200,
        nHero: 24,
        seed: 2027999,
        accentRgb: COUNTDOWN_TITLE_ACCENT,
        edgeSpread: 0.0042,
      });
      this.countdownTitle.cloud.geom.dispose();
      this.countdownTitle.cloud.heroGeom.dispose();
      this.countdownTitle.cloud = nextTitle;
      this.countdownTitle.pts.geometry = nextTitle.geom;
      this.countdownTitle.glints.geometry = nextTitle.heroGeom;
    }
  }

  reset() {
    this._emittedDigits.clear();
    this.group.visible = true;
    this.digitGlowMesh.visible = false;
    if (this.countdownTitle) {
      this.countdownTitle.pts.visible = false;
      this.countdownTitle.glints.visible = false;
    }
    for (const key of Object.keys(this.digits)) {
      this.digits[key].pts.visible = false;
      this.digits[key].glints.visible = false;
    }
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
  }

  getHorizonGlow(t) {
    if (t < 0) return 0;
    return 1 - smoothstep(OPENING_IMPACT_T - 0.12, OPENING_IMPACT_T + 0.35, t);
  }

  getCameraState(t, baseDistance = 23.0, portraitPhone = false) {
    return getOpeningCameraState(t, baseDistance, portraitPhone);
  }

  _updateCometTrails(t, alpha, implode, pHead) {
    const pos = this._trailPosAttr.array;
    const col = this._trailColAttr.array;
    const sz = this._trailSzAttr.array;

    const run = 1 - smoothstep(COUNTDOWN_END, COUNTDOWN_END + 0.40, t);
    const { u_basisX, u_basisY, u_basisZ, u_scale, u_lift } = this.sheep.items[0].uniforms;
    const bob = u_lift.value.y;

    // Update 9 sweeping calligraphic golden light-silk waves
    for (let r = 0; r < SILK_RIBBON_COUNT; r++) {
      const rib = this.silkRibbons[r];
      const sp = rib.spec;
      const spine = this._spines[r];
      const ribPos = rib.posAttr.array;
      const tailDur = sp.tailDur * lerp(0.75, 1.68, run);
      const anchor = this._anchor.set(...pHead)
        .addScaledVector(u_basisX.value, sp.ax * run)
        .addScaledVector(u_basisY.value, (sp.ay * 0.22 + bob * u_scale.value) * run)
        .addScaledVector(u_basisZ.value, (sp.az - 1.45) * u_scale.value * run);

      for (let i = 0; i < SPINE_SAMPLES; i++) {
        const s = 1 - i / (SPINE_SAMPLES - 1); // 0 = flank anchor, 1 = sweeping tail end
        const pTrail = streamPosAt(t - tailDur * s, 0);
        const wave = Math.sin(s * 8.0 - t * 2.6) * 0.68;
        const waveY = Math.cos(s * sp.waveFreq - t * 2.1 + sp.phase) * sp.waveAmp * 0.55
          + sp.loopY * Math.sin(s * Math.PI * 1.15) + wave;
        const amp = smoothstep(0, 0.30, s) * (1 - 0.35 * implode);
        const sx = anchor.x + pTrail[0] - pHead[0] + (0.24 + 0.70 * run) * waveY * amp;
        const sy = anchor.y + pTrail[1] - pHead[1] + (1 - 0.73 * run) * waveY * amp;
        const szp = anchor.z + pTrail[2] - pHead[2];
        spine[i * 3] = sx;
        spine[i * 3 + 1] = sy;
        spine[i * 3 + 2] = szp;

        const halfW = sp.width * (1 - 0.56 * run) * (0.38 + 0.92 * Math.sin(Math.min(1, s * 1.15) * Math.PI * 0.86)) * (1 - 0.30 * s) * (1 - 0.32 * implode);
        const twist = Math.sin(s * 5.0 + sp.phase + t * 2.2) * 0.42;
        const wx = Math.sin(twist) * halfW;
        const wy = Math.cos(twist) * halfW;
        ribPos[i * 6] = sx + wx;
        ribPos[i * 6 + 1] = sy + wy;
        ribPos[i * 6 + 2] = szp;
        ribPos[i * 6 + 3] = sx - wx;
        ribPos[i * 6 + 4] = sy - wy;
        ribPos[i * 6 + 5] = szp;
      }
      rib.posAttr.needsUpdate = true;
      rib.uniforms.u_time.value = t;
      rib.uniforms.u_alpha.value = alpha * (1 - 0.34 * run);
    }

    // 2,800 fine shimmering gold-sand embers swirling along the 9 calligraphic silk waves
    for (let i = 0; i < HERO_TRAIL_EMBERS; i++) {
      const rIdx = this._trailRibbon[i];
      const spine = this._spines[rIdx];
      const tau = this._trailTau[i];
      const idxF = (1 - tau) * (SPINE_SAMPLES - 1);
      const i0 = Math.min(SPINE_SAMPLES - 2, Math.floor(idxF));
      const fr = idxF - i0;
      const bx = lerp(spine[i0 * 3], spine[(i0 + 1) * 3], fr);
      const by = lerp(spine[i0 * 3 + 1], spine[(i0 + 1) * 3 + 1], fr);
      const bz = lerp(spine[i0 * 3 + 2], spine[(i0 + 1) * 3 + 2], fr);

      const spread = (0.10 + 0.62 * Math.pow(tau, 0.86)) * (1 - 0.28 * implode);
      const rr = this._trailRad[i] * spread;
      const aa = this._trailAng[i] + t * 2.1 + tau * 4.8;
      const ph = this._trailPh[i];
      pos[i * 3] = bx + Math.cos(aa) * rr;
      pos[i * 3 + 1] = by + Math.sin(aa) * rr * 0.82;
      pos[i * 3 + 2] = bz + Math.sin(aa * 0.7 + ph) * rr * 0.55;

      const tw = 0.66 + 0.34 * Math.sin(t * 9.0 + ph);
      const fadeIn = smoothstep(0.0, 0.14, tau);
      const br = Math.pow(1 - tau, 0.8) * (0.52 + 0.75 * Math.exp(-tau * 1.9)) * fadeIn * tw;
      col[i * 3] = 2.15 * br;
      col[i * 3 + 1] = 1.22 * br;
      col[i * 3 + 2] = 0.28 * br;
      sz[i] = this._trailBaseSz[i] * (0.82 - 0.32 * tau);
    }

    this._trailPosAttr.needsUpdate = true;
    this._trailColAttr.needsUpdate = true;
    this._trailSzAttr.needsUpdate = true;
    this.trailUniforms.u_alpha.value = alpha;
  }

  update(t, camera, pixelScale, callbacks = {}) {
    if (t >= OPENING_DURATION + 0.15) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;

    const { rivZ, bkZ, strZ } = computeRoadFlowZ(t);
    const vortex = smoothstep(VORTEX_START, OPENING_IMPACT_T, t);
    const roadAlpha = 1 - smoothstep(OPENING_IMPACT_T, OPENING_DURATION, t);
    const implode = smoothstep(OPENING_IMPACT_T - 0.18, OPENING_IMPACT_T + 0.45, t);
    const impactAge = t >= OPENING_IMPACT_T ? t - OPENING_IMPACT_T : -1;

    this.roadUniforms.u_time.value = t;
    this.roadUniforms.u_pixelScale.value = pixelScale;
    this.roadUniforms.u_roadFlowZ.value = rivZ;
    this.roadUniforms.u_vortex.value = vortex;
    this.roadUniforms.u_impactAge.value = impactAge;
    this.roadUniforms.u_roadAlpha.value = roadAlpha;

    this.bokehUniforms.u_pixelScale.value = pixelScale;
    this.bokehUniforms.u_flowZ.value = bkZ;
    this.bokehUniforms.u_alpha.value = roadAlpha * (1 - 0.30 * implode);

    this.streakUniforms.u_flowZ.value = strZ;
    this.streakUniforms.u_alpha.value = 0.62 * roadAlpha * (1 - smoothstep(VORTEX_START, 3.85, t));

    this.vortexArcUniforms.u_time.value = t;
    this.vortexArcUniforms.u_vortex.value = vortex;
    this.vortexArcUniforms.u_alpha.value = 0;
    this.vortexArcs.visible = false;

    // Update centered upright countdown title ("过年倒计时") & active digit ('3' -> '2' -> '1')
    let activeSlot = null;
    for (const slot of COUNTDOWN_SLOTS) {
      if (t >= slot.t0 && t <= slot.t1) {
        activeSlot = slot;
        break;
      }
    }
    camera.updateMatrixWorld?.();
    const camDir = this._camDir;
    camera.getWorldDirection(camDir);
    const view = this._view.copy(camDir).setY(0);
    const horizLen = view.length();
    if (horizLen > 1e-5) view.divideScalar(horizLen);
    else view.set(0, 0, 1);
    const yaw = Math.atan2(view.x, view.z);
    this.skyGroup.rotation.y = yaw;
    this.skyGroup.position.y = -4.0 * (1 - smoothstep(COUNTDOWN_END, 3.35, t));

    const titleVisible = false;
    const anyTextVisible = false;

    if (this.countdownTitle) {
      this.countdownTitle.pts.visible = false;
      this.countdownTitle.glints.visible = false;
    }

    this.digitGlowMesh.visible = anyTextVisible;
    for (const slot of COUNTDOWN_SLOTS) {
      const entry = this.digits[slot.digit];
      entry.pts.visible = false;
      entry.glints.visible = false;
    }
    if (activeSlot) {
      if (!this._emittedDigits.has(activeSlot.step)) {
        this._emittedDigits.add(activeSlot.step);
        callbacks.onDigit?.(activeSlot.step);
      }
      this.digitGlowUniforms.u_alpha.value = 0;
    } else if (titleVisible) {
      this.digitGlowUniforms.u_alpha.value = 0;
    }

    // Update festive night-sky background layers (sky fireworks hidden per clean golden-ram opening)
    this.skyStarUniforms.u_time.value = t;
    this.skyStarUniforms.u_pixelScale.value = pixelScale;
    this.skyStarUniforms.u_alpha.value = roadAlpha;

    this.skyFireworkUniforms.u_time.value = t;
    this.skyFireworkUniforms.u_pixelScale.value = pixelScale;
    this.skyFireworkUniforms.u_alpha.value = 0;
    this.skyFireworkLines.visible = false;
    this.skyFireworkEmbers.visible = false;

    this.skyPetalUniforms.u_time.value = t;
    this.skyPetalUniforms.u_pixelScale.value = pixelScale;
    this.skyPetalUniforms.u_alpha.value = roadAlpha * 0.88;

    // Update Single Hero Golden Ram & 9 Golden Silk Ribbons
    const streamAlpha = 1 - smoothstep(OPENING_IMPACT_T + 0.02, OPENING_IMPACT_T + 0.24, t);
    this.trailUniforms.u_pixelScale.value = pixelScale;
    const pNow = streamPosAt(t, 0);
    const pPrev = streamPosAt(t - 0.02, 0);
    const pNext = streamPosAt(t + 0.02, 0);
    for (let i = 0; i < 3; i++) this._sheepVelocity[i] = (pNext[i] - pPrev[i]) / 0.04;

    this.roadAuroraUniforms.u_time.value = t;
    this.roadAuroraUniforms.u_roadFlowZ.value = rivZ;
    this.roadAuroraUniforms.u_alpha.value = roadAlpha * (1 - smoothstep(VORTEX_START, OPENING_IMPACT_T + 0.10, t));
    this._updatePathYearMarkers(t, camera, pixelScale, false);

    if (streamAlpha > 0.002) {
      const ramAlpha = 1 - smoothstep(COUNTDOWN_END, COUNTDOWN_END + 0.40, t);
      this.sheep.update(t, camera, pixelScale, pNow, this._sheepVelocity, ramAlpha);
      this._updateCometTrails(t, streamAlpha, implode, pNow);
    } else {
      for (const rib of this.silkRibbons) rib.uniforms.u_alpha.value = 0;
      this.trailUniforms.u_alpha.value = 0;
      this.sheep.update(t, camera, pixelScale, pNow, this._sheepVelocity, 0);
    }

    // Update Impact Flash + 3D Shockwave Ring
    if (t >= OPENING_IMPACT_T - 0.08 && t <= OPENING_DURATION + 0.15) {
      const flEnv = Math.exp(-Math.pow((t - (OPENING_IMPACT_T + 0.04)) / 0.17, 2)) * 2.05 * 0.55;
      this.impactUniforms.u_intensity.value = flEnv;
      this.impactUniforms.u_sizePx.value = Math.max(220, pixelScale * 0.95);
    } else {
      this.impactUniforms.u_intensity.value = 0;
    }

    this.shockwaveUniforms.u_dt.value = -1;
    this.shockwaveUniforms.u_alpha.value = 0;
    this.shockwavePoints.visible = false;
  }

  updatePreview(_elapsed, camera, pixelScale) {
    this.group.visible = true;
    const t = 1.45;
    const { rivZ, bkZ, strZ } = computeRoadFlowZ(t);

    this.roadUniforms.u_time.value = t;
    this.roadUniforms.u_pixelScale.value = pixelScale;
    this.roadUniforms.u_roadFlowZ.value = rivZ;
    this.roadUniforms.u_vortex.value = 0;
    this.roadUniforms.u_impactAge.value = -1;
    this.roadUniforms.u_roadAlpha.value = 1;

    this.bokehUniforms.u_pixelScale.value = pixelScale;
    this.bokehUniforms.u_flowZ.value = bkZ;
    this.bokehUniforms.u_alpha.value = 1;

    this.streakUniforms.u_flowZ.value = strZ;
    this.streakUniforms.u_alpha.value = 0.62;

    this.vortexArcUniforms.u_time.value = t;
    this.vortexArcUniforms.u_vortex.value = 0;
    this.vortexArcUniforms.u_alpha.value = 0;

    camera.updateMatrixWorld?.();
    const camDir = this._camDir;
    camera.getWorldDirection(camDir);
    const view = this._view.copy(camDir).setY(0);
    const horizLen = view.length();
    if (horizLen > 1e-5) view.divideScalar(horizLen);
    else view.set(0, 0, 1);
    this.skyGroup.rotation.y = Math.atan2(view.x, view.z);
    this.skyGroup.position.y = -4.0;

    if (this.countdownTitle) {
      this.countdownTitle.pts.visible = false;
      this.countdownTitle.glints.visible = false;
    }
    this.digitGlowMesh.visible = false;
    this.digitGlowUniforms.u_alpha.value = 0;
    for (const slot of COUNTDOWN_SLOTS) {
      const entry = this.digits[slot.digit];
      entry.pts.visible = false;
      entry.glints.visible = false;
    }

    this.skyStarUniforms.u_time.value = t;
    this.skyStarUniforms.u_pixelScale.value = pixelScale;
    this.skyStarUniforms.u_alpha.value = 1;

    this.skyFireworkUniforms.u_alpha.value = 0;
    this.skyFireworkLines.visible = false;
    this.skyFireworkEmbers.visible = false;

    this.skyPetalUniforms.u_time.value = t;
    this.skyPetalUniforms.u_pixelScale.value = pixelScale;
    this.skyPetalUniforms.u_alpha.value = 0.88;

    this.trailUniforms.u_pixelScale.value = pixelScale;
    const pNow = streamPosAt(t, 0);
    this._sheepVelocity[0] = 0;
    this._sheepVelocity[1] = 0;
    this._sheepVelocity[2] = FORWARD_SPEED;

    this.roadAuroraUniforms.u_time.value = t;
    this.roadAuroraUniforms.u_roadFlowZ.value = rivZ;
    this.roadAuroraUniforms.u_alpha.value = 1;
    this._updatePathYearMarkers(t, camera, pixelScale, true);

    this.sheep.update(t, camera, pixelScale, pNow, this._sheepVelocity, 1.0);
    this._updateCometTrails(t, 1.0, 0, pNow);
    for (const rib of this.silkRibbons) {
      rib.uniforms.u_time.value = t;
    }

    this.impactUniforms.u_intensity.value = 0;
    this.shockwaveUniforms.u_alpha.value = 0;
  }

  dispose() {
    this._disposed = true;
    this.roadGeom.dispose();
    this.roadMat.dispose();
    this.bokehGeom.dispose();
    this.bokehMat.dispose();
    this.digitMat.dispose();
    this.digitGlintMat.dispose();
    this.titleMat?.dispose();
    this.titleGlintMat?.dispose();
    for (const key of Object.keys(this.digits)) {
      this.digits[key].cloud.geom.dispose();
      this.digits[key].cloud.heroGeom.dispose();
    }
    if (this.countdownTitle) {
      this.countdownTitle.cloud.geom.dispose();
      this.countdownTitle.cloud.heroGeom.dispose();
    }
    this.sheep?.dispose();
    this._disposePathYearMarkers();
    for (const item of this._disposables) {
      item.dispose?.();
    }
    this._disposables = [];
  }
}
