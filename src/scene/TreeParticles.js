import * as THREE from 'three';

const TAU = Math.PI * 2;
const HEIGHT = 9.5;
const BOTTOM = 0.88;
const TURNS = 4.85;
const BASE_R = 3.72;
const DIGIT_SAMPLES = 512;
const DIGIT_PATHS = [
  'M -30 -42 C -13 -62 31 -57 28 -31 C 27 -15 12 -7 -7 -5 C 15 -8 37 1 35 24 C 32 53 -9 60 -33 41',
  'M -34 -32 C -26 -58 27 -62 33 -33 C 39 -10 -3 9 -31 48 Q -2 43 34 48',
  'M -21 -25 Q -4 -34 8 -52 Q 3 -3 4 47',
];

export const CAKE_TIERS = [
  { y0: 0.36, y1: 2.34, r: 4.50, role: 0, pearls: 44, swags: 10, florets: 12 },
  { y0: 2.34, y1: 4.18, r: 3.36, role: 1, pearls: 34, swags: 8, florets: 9 },
  { y0: 4.18, y1: 5.92, r: 2.24, role: 3, pearls: 24, swags: 6, florets: 7 },
];

// 蛋糕顶部年龄数字的矢量化描边（支持 0-9 任意组合，坐标归一化到 [-0.5, 0.5]）
const AGE_GLYPHS = {
  0: [[[0, 0.5], [0.28, 0.42], [0.36, 0], [0.28, -0.42], [0, -0.5], [-0.28, -0.42], [-0.36, 0], [-0.28, 0.42], [0, 0.5]]],
  1: [[[-0.26, 0.25], [0.05, 0.5], [0.05, -0.5]], [[-0.22, -0.5], [0.28, -0.5]]],
  2: [[[-0.3, 0.28], [-0.15, 0.48], [0.15, 0.5], [0.32, 0.3], [0.26, 0.05], [-0.32, -0.5], [0.34, -0.5]]],
  3: [[[-0.28, 0.34], [-0.05, 0.5], [0.22, 0.44], [0.32, 0.22], [0.16, 0.02], [-0.08, 0.02], [0.2, -0.04], [0.34, -0.26], [0.2, -0.48], [-0.08, -0.5], [-0.32, -0.34]]],
  4: [[[0.18, -0.5], [0.18, 0.5], [-0.34, -0.14], [0.36, -0.14]]],
  5: [[[0.3, 0.5], [-0.24, 0.5], [-0.28, 0.06], [0.08, 0.1], [0.32, -0.08], [0.3, -0.34], [0.08, -0.5], [-0.26, -0.44]]],
  6: [[[0.24, 0.42], [0.02, 0.5], [-0.24, 0.32], [-0.34, -0.06], [-0.24, -0.42], [0.02, -0.5], [0.28, -0.38], [0.32, -0.1], [0.1, 0.08], [-0.22, 0.04], [-0.33, -0.1]]],
  7: [[[-0.32, 0.5], [0.34, 0.5], [0.02, -0.05], [-0.12, -0.5]]],
  8: [
    [[0, 0.03], [0.24, 0.14], [0.28, 0.34], [0.14, 0.49], [-0.14, 0.49], [-0.28, 0.34], [-0.24, 0.14], [0, 0.03]],
    [[0, 0.03], [0.28, -0.1], [0.34, -0.32], [0.18, -0.5], [-0.18, -0.5], [-0.34, -0.32], [-0.28, -0.1], [0, 0.03]],
  ],
  9: [[[0.33, 0.1], [0.22, -0.04], [-0.1, -0.08], [-0.32, 0.1], [-0.28, 0.38], [-0.02, 0.5], [0.24, 0.42], [0.34, 0.06], [0.24, -0.32], [-0.02, -0.5], [-0.24, -0.42]]],
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function sanitizeAgeText(age) {
  return String(age ?? '').replace(/\D+/g, '').slice(0, 4);
}

function createDigitTexture() {
  const data = new Float32Array(DIGIT_SAMPLES * DIGIT_PATHS.length * 4);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  DIGIT_PATHS.forEach((digit, row) => {
    path.setAttribute('d', digit);
    const length = path.getTotalLength();
    for (let i = 0; i < DIGIT_SAMPLES; i++) {
      const point = path.getPointAtLength(length * i / (DIGIT_SAMPLES - 1));
      const offset = (row * DIGIT_SAMPLES + i) * 4;
      data[offset] = point.x * 0.01;
      data[offset + 1] = -point.y * 0.01;
    }
  });
  const texture = new THREE.DataTexture(data, DIGIT_SAMPLES, DIGIT_PATHS.length, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** 确定性伪随机数生成器（xorshift32 + Box-Muller 正态分布） */
class RNG {
  constructor(seed = 2026) {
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

export function helixPoint(t, shift = 0) {
  const rem = Math.max(0, 1 - t);
  const r = BASE_R * Math.pow(rem, 0.90);
  const angle = TAU * TURNS * t + 0.35 + shift;
  const y = BOTTOM + (HEIGHT - BOTTOM) * t;
  return [r, angle, y];
}

export function ribbonWidth(t) {
  const rem = Math.max(0, 1 - t);
  const wave = 0.32 + 0.095 * Math.pow(Math.sin(t * TAU * 2.4 + 0.6), 2);
  return Math.min(wave * Math.sqrt(rem), (0.72 * (HEIGHT - BOTTOM) / 0.90) * rem);
}

export const HG_BASE_Y = 0.18;
export const HG_TOP_Y = 9.51;
export const HG_WAIST_Y = 4.84;
export const HG_HALF_H = 4.57;

export function hourglassRadius(y) {
  const dy = clamp(Math.abs(y - HG_WAIST_Y) / HG_HALF_H, 0, 1);
  const s = dy * dy * (3 - 2 * dy);
  const bulge = Math.sin(dy * Math.PI) * 0.60;
  return 0.43 + 2.96 * s + bulge;
}

function buildAgeSegments(ageText, opts = {}) {
  const {
    baseY = 1.66,
    zCenter = 2.05,
    digitH = 1.88,
    digitW = 0.98,
    gap = 0.24,
  } = opts;
  const digits = Array.from(ageText).filter((ch) => AGE_GLYPHS[ch]);
  if (!digits.length) return { segments: [], totalLen: 0, centers: [{ x: 0, topY: baseY + digitH * 0.6, z: zCenter }], zCenter };

  const count = digits.length;
  const totalW = count * digitW + (count - 1) * gap;

  const segments = [];
  const centers = [];
  let totalLen = 0;
  digits.forEach((ch, idx) => {
    const cx = -totalW / 2 + digitW / 2 + idx * (digitW + gap);
    centers.push({ x: cx, topY: baseY + digitH * 0.56, z: zCenter });
    for (const stroke of AGE_GLYPHS[ch]) {
      for (let i = 0; i < stroke.length - 1; i++) {
        const [x0, y0] = stroke[i];
        const [x1, y1] = stroke[i + 1];
        // 标准左到右本地坐标：顶点着色器按相机水平基向量实时朝向屏幕前方
        const wx0 = cx + x0 * digitW;
        const wy0 = baseY + y0 * digitH;
        const wx1 = cx + x1 * digitW;
        const wy1 = baseY + y1 * digitH;
        const len = Math.hypot(wx1 - wx0, wy1 - wy0);
        if (len > 1e-4) {
          totalLen += len;
          segments.push({ x0: wx0, y0: wy0, x1: wx1, y1: wy1, acc: totalLen });
        }
      }
    }
  });
  return { segments, totalLen, centers, zCenter };
}

const VERTEX_SHADER = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_sizeBoost;
uniform float u_scatter;
uniform float u_scatterTwist;
uniform float u_countdown;
uniform float u_countdownRestore;
uniform float u_yearProgress;
uniform bool u_treeVisible;
uniform highp sampler2D u_digits;
uniform float u_intro;
uniform vec3 u_palette[5];
uniform vec3 u_ageColor;
uniform vec3 u_starBody;
uniform vec3 u_starCore;
uniform vec3 u_skyAtmo;
uniform vec3 u_pulseOrigin;
uniform float u_pulseAge;
uniform float u_pulseStrength;

attribute vec3 aScatterPos;
attribute vec3 aColorSpec; // x: 主色调索引(0..4), y: 亮度增益, z: 辅助色混合权重
attribute float aSize;
attribute float aPhase;
attribute float aKind;
attribute float aSpeed;

out vec3 v_color;
out float v_phase;
out float v_speed;
out float v_rippleBoost;
flat out int v_kind;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

vec3 resolveRoleColor(float role, float secondaryBlend) {
  int idx = int(clamp(floor(role + 0.5), 0.0, 4.0));
  vec3 c0 = u_palette[0];
  vec3 base = c0;
  if (idx == 1) base = u_palette[1];
  else if (idx == 2) base = u_palette[2];
  else if (idx == 3) base = u_palette[3];
  else if (idx == 4) base = u_palette[4];

  vec3 highlight = mix(u_palette[4], vec3(1.0, 0.96, 0.98), 0.28);
  return mix(base, highlight, secondaryBlend * 0.22);
}

void main() {
  int kind = int(aKind + 0.5);
  bool treeBody = kind == 1 || kind == 2 || kind == 3 || kind == 8 || kind == 11
    || kind == 15 || kind == 16 || kind == 17 || kind == 18 || kind == 19
    || (kind == 10 && position.y >= 0.35);
  if (!u_treeVisible && (treeBody || kind == 6)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec3 pTree = position;

  // 1. 花树与星盘底座旋转动态（Y-up）
  if (kind == 5 || kind == 12) {
    pTree.y = mod(position.y - u_time * aSpeed + 38.0, 29.0) - 4.0;
    pTree.x += sin(u_time * 0.39 + aPhase) * 0.85;
    pTree.z += cos(u_time * 0.28 + aPhase * 0.81) * 0.48;
  } else if (kind == 15) {
    // 2026/2027 年份始终沿 Y 轴正对相机屏幕前方，旋转任意视角都不会反字
    vec3 camRight = vec3(modelViewMatrix[0][0], 0.0, modelViewMatrix[2][0]);
    float rLen = length(camRight);
    camRight = rLen > 1e-4 ? camRight / rLen : vec3(-1.0, 0.0, 0.0);
    vec3 camFront = vec3(modelViewMatrix[0][2], 0.0, modelViewMatrix[2][2]);
    float fLen = length(camFront);
    camFront = fLen > 1e-4 ? camFront / fLen : vec3(0.0, 0.0, -1.0);
    pTree = vec3(0.0, position.y, 0.0) + camRight * position.x + camFront * position.z;
  } else if (kind == 1 || kind == 2 || kind == 3 || kind == 7 || kind == 8 || kind == 10 || kind == 11 || kind == 16 || kind == 17 || kind == 18 || kind == 19) {
    float spin = u_time * ((pTree.y < 0.35) ? 0.016 : 0.022);
    pTree.xz = rot2(pTree.xz, spin);
    if (kind == 16) {
      // 沙漏腰部向下倾泻的璀璨金沙细流
      float fall = fract(u_time * 0.56 + aPhase * 0.159);
      pTree.y = mix(5.44, 2.80, fall);
      float waistDist = abs(pTree.y - 4.84) / 2.75;
      float pinch = 0.22 + 0.78 * smoothstep(0.0, 0.22, waistDist);
      float splashT = max(0.0, (fall - 0.86) / 0.14);
      float splash = 1.0 + 1.55 * splashT * splashT;
      pTree.xz *= pinch * splash;
      pTree.x += sin(u_time * 4.5 + aPhase * 3.0) * 0.018;
      pTree.z += cos(u_time * 3.9 + aPhase * 2.4) * 0.018;
    } else if (kind == 1 || kind == 2) {
      float breeze = 0.022 * clamp((pTree.y - 3.2) / 5.5, 0.0, 1.0);
      pTree.xz += breeze * vec2(sin(u_time * 1.1 + aPhase), cos(u_time * 0.95 + aPhase));
    } else if (kind != 17) {
      float taper = clamp((9.51 - pTree.y) / 2.9, 0.0, 1.0);
      pTree.xz += 0.005 * taper * vec2(sin(u_time * 1.2 + aPhase), cos(u_time * 1.1 + aPhase));
    }
  } else if (kind == 0 || kind == 13 || kind == 14) {
    pTree.xz = rot2(pTree.xz, u_time * 0.010);
    if (kind == 14) {
      pTree.y += 0.13 * sin(u_time * aSpeed + aPhase);
      pTree.xz += 0.18 * vec2(sin(u_time * 0.19 + aPhase), cos(u_time * 0.17 + aPhase));
    }
  }

  // 2. 开场星盘绽放与花树自底向上生长动画
  float introFade = 1.0;
  float introLead = 0.0;
  float introScale = 1.0;

  if (u_intro < 0.999) {
    if (u_intro <= 0.001 && kind != 4) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    if (kind == 4 || kind == 5 || kind == 12) {
      introFade = smoothstep(0.0, 0.22, u_intro);
    } else if (kind == 0 || kind == 6 || kind == 7 || kind == 13 || kind == 14 || kind == 17) {
      float floorP = smoothstep(0.0, 0.34, u_intro);
      if (floorP <= 0.001) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      pTree.xz = rot2(pTree.xz * mix(0.08, 1.0, floorP), (1.0 - floorP) * 2.1);
      introFade = floorP;
      introScale = mix(0.45, 1.0, floorP);
    } else {
      float yRef = (kind == 16) ? pTree.y : position.y;
      float h = clamp((yRef - 0.18) / 9.33, 0.0, 1.0);
      float front = mix(-0.06, 1.06, smoothstep(0.06, 0.82, u_intro));
      float appear = smoothstep(h - 0.06, h + 0.05, front);
      if (appear <= 0.001) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      float leadEnv = 1.0 - smoothstep(0.82, 0.96, u_intro);
      if (kind == 15) {
        pTree.y -= (1.0 - appear) * 0.32;
        introFade = appear;
        introScale = mix(0.38, 1.0, appear);
        float numLeadMask = (aColorSpec.x >= 3.0 && u_yearProgress >= 0.0)
          ? clamp(u_yearProgress * 2.0 + 0.08, 0.08, 1.0)
          : 1.0;
        introLead = sin(appear * 3.14159265) * 0.95 * numLeadMask * leadEnv;
      } else {
        pTree.xz = rot2(pTree.xz * mix(1.42, 1.0, appear), (1.0 - appear) * 1.9);
        pTree.y -= (1.0 - appear) * 0.36;
        introFade = appear;
        introScale = mix(0.35, 1.0, appear);
        introLead = sin(appear * 3.14159265) * 1.35 * leadEnv;
      }
    }
  }

  // 仅蛋糕体粒子重组。倒计时数字随相机朝向排列，保留薄薄一层景深。
  float digitAmount = 0.0;
  float sparkle = 0.0;
  if (u_countdown >= 0.0 && treeBody) {
    float phase = min(u_countdown, 2.999);
    int digit = int(phase);
    float seed = fract(aPhase * 19.431 + aSpeed * 0.391);
    int sampleId = int(seed * ${DIGIT_SAMPLES}.0);
    sparkle = fract(aPhase * 37.127 + aSpeed * 5.391);
    float delay = 0.12 * sparkle;
    float fly = smoothstep(delay, delay + 0.56, fract(phase));
    vec2 stroke = texelFetch(u_digits, ivec2(sampleId, digit), 0).rg;
    if (digit > 0) {
      vec2 previous = texelFetch(u_digits, ivec2(sampleId, digit - 1), 0).rg;
      stroke = mix(previous, stroke, fly);
    }

    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
    float scale = mix(5.55, 6.9, smoothstep(0.5, 1.3, aspect));
    float spreadRadius = 0.069 * sqrt(fract(aPhase * 77.75 + aSpeed * 56.33));
    vec2 spread = vec2(cos(aPhase * 12.4), sin(aPhase * 12.4)) * spreadRadius;
    vec3 target = vec3((stroke + spread) * scale, (seed - 0.5) * 0.7);
    target += vec3(cos(aPhase), sin(aPhase * 2.7), sin(aPhase * 1.8)) * sin(fly * 3.14159265) * 0.48;
    vec3 digitPos = vec3(0.0, 5.43, 0.0) + transpose(mat3(modelViewMatrix)) * target;
    digitAmount = (digit == 0 ? fly : 1.0) * (1.0 - u_countdownRestore);
    pTree = mix(pTree, digitPos, digitAmount);
  }

  // 3. 蛋糕 <-> 星云 平滑变形
  vec3 p = pTree;
  float morph = 0.0;
  if (u_scatter > 0.001) {
    morph = smoothstep(0.0, 1.0, u_scatter);
    if (kind != 4 && kind != 5 && kind != 12) {
      float scatterHash = fract(aPhase * 13.719 + float(kind) * 0.173);
      if (scatterHash > 0.36) {
        float keepFade = 1.0 - smoothstep(0.02, 0.26, morph);
        if (keepFade <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          return;
        }
        introFade *= keepFade;
        introScale *= mix(0.25, 1.0, keepFade);
      }
      introFade *= mix(1.0, 0.54, morph);
      introScale *= mix(1.0, 0.82, morph);
    }
    vec3 pScatter = aScatterPos;
    if (kind != 4 && kind != 5 && kind != 12) {
      float sSpin = u_time * 0.025 + aSpeed * 0.02;
      pScatter.xz = rot2(pScatter.xz, sSpin);
      pScatter.y += 0.18 * sin(u_time * 0.7 + aPhase);
    } else if (kind == 5 || kind == 12) {
      pScatter.y = pTree.y;
      pScatter.xz = pTree.xz;
    }
    p = mix(pTree, pScatter, morph);
    if (kind != 4 && kind != 5 && kind != 12) {
      float swirl = sin(morph * 3.14159265) * u_scatterTwist;
      float radialAtten = clamp(length(p.xz) * 0.16, 0.15, 1.45);
      p.xz = rot2(p.xz, swirl * radialAtten);
    }
  }

  // 4. 点击 / 捏合触发的 3D 星光脉冲波纹
  v_rippleBoost = introLead;
  if (u_pulseStrength > 0.001 && kind != 4 && kind != 5 && kind != 12) {
    vec3 diff = p - u_pulseOrigin;
    float dist = length(diff);
    float waveRadius = u_pulseAge * 13.0;
    float bandArg = (dist - waveRadius) * 0.72;
    float band = exp(-bandArg * bandArg);
    float env = exp(-u_pulseAge * 1.45) * u_pulseStrength;
    float wave = band * env;
    vec3 pushDir = dist > 0.001 ? diff / dist : vec3(0.0, 1.0, 0.0);
    p += pushDir * wave * 0.36;
    v_rippleBoost += wave * 1.55;
  }

  // 4b. 蛋糕边缘流光脉冲
  if ((kind == 1 || kind == 2) && u_intro > 0.85 && morph < 0.85) {
    float hNorm = clamp((pTree.y - 0.36) / 5.7, 0.0, 1.0);
    float c1 = fract(u_time * 0.16);
    float d1 = hNorm - c1;
    if (d1 > 0.5) d1 -= 1.0; else if (d1 < -0.5) d1 += 1.0;
    float w1Arg = d1 * (d1 > 0.0 ? 22.0 : 10.0);
    float w1 = exp(-w1Arg * w1Arg);
    float cometBoost = w1 * smoothstep(0.85, 1.0, u_intro) * (1.0 - smoothstep(0.15, 0.85, morph));
    v_rippleBoost += cometBoost * (kind == 2 ? 0.72 : 0.42);
  }

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  bool useYearSweep = u_yearProgress >= 0.0;
  float yp = clamp(u_yearProgress, 0.0, 1.0);
  float yearActiveGlow = useYearSweep ? sin(yp * 3.14159265) : 0.0;
  float yearLit = 1.0;
  float yearEdge = 0.0;
  if (kind == 15 && useYearSweep) {
    if (aColorSpec.x < 3.0) {
      float hTop = clamp((position.y - 6.985) / 1.15, 0.0, 1.0);
      float drainLine = mix(1.08, -0.08, yp);
      yearLit = 1.0 - smoothstep(drainLine - 0.08, drainLine + 0.08, hTop);
      float dTop = (hTop - drainLine) * 11.0;
      yearEdge = exp(-dTop * dTop) * yearActiveGlow;
    } else {
      float hBot = clamp((position.y - 1.030) / 1.28, 0.0, 1.0);
      float fillLine = mix(-0.08, 1.08, yp);
      yearLit = 1.0 - smoothstep(fillLine - 0.08, fillLine + 0.08, hBot);
      float dBot = (hBot - fillLine) * 11.0;
      yearEdge = exp(-dBot * dBot) * yearActiveGlow;
    }
  }

  float sz = aSize * u_pixelScale * u_sizeBoost * introScale / max(clip.w, 0.1);
  if (kind == 6) sz *= 1.0 + 0.11 * sin(u_time * 3.4 + aPhase);
  else if (kind == 0) sz *= 1.22;
  else if (kind == 13) sz *= 1.12;
  else if (kind == 1) sz *= 0.82;
  else if (kind == 2) sz *= 0.85;
  else if (kind == 5) sz *= 1.25;
  else if (kind == 15) sz *= useYearSweep ? (mix(0.92, 1.34, yearLit) + 0.44 * yearEdge) : 1.15;
  else if (kind == 16) sz *= (1.00 + 0.12 * sin(u_time * 10.0 + aPhase)) * (1.0 + 0.34 * yearActiveGlow);
  else if (kind == 17) sz *= 1.08;
  else if (kind == 18) sz *= 0.86;
  else if (kind == 19) sz *= 0.88;

  if (v_rippleBoost > 0.01) sz *= 1.0 + min(0.55, v_rippleBoost * 0.30);

  float maxSize = (kind == 6) ? 96.0
    : ((kind == 12) ? 52.0
    : ((kind == 5) ? 16.0
    : ((kind == 13) ? 10.0
    : ((kind == 11 || kind == 10) ? 26.0
    : ((kind == 15) ? 18.0
    : ((kind == 4 || kind == 7) ? 9.0 : 12.0))))));
  gl_PointSize = clamp(sz, 1.5, maxSize);

  vec3 col;
  if (kind == 15) {
    // 沙漏上下双年份数字（高对比同步切换：2026 由上至下渐淡但保留柔和轮廓 / 2027 同步由下至上炽亮）
    if (aColorSpec.x < 3.0) {
      float topLight = useYearSweep ? (mix(0.20, 1.75, yearLit) + 1.15 * yearEdge) : 1.14;
      v_rippleBoost *= useYearSweep ? clamp(yearLit + yearEdge, 0.04, 1.0) : 1.0;
      vec3 topBase = mix(u_palette[2], vec3(3.6, 3.8, 4.2), 0.55);
      vec3 topScan = vec3(5.0, 4.5, 3.0) * yearEdge * 0.95;
      col = (topBase * topLight + topScan) * aColorSpec.y * introFade;
    } else {
      float botLight = useYearSweep ? (mix(0.14, 1.90, yearLit) + 1.35 * yearEdge) : 1.14;
      v_rippleBoost *= useYearSweep ? clamp(yearLit + yearEdge, 0.04, 1.0) : 1.0;
      vec3 rimGlow = mix(u_palette[4], vec3(3.8, 3.1, 1.6), 0.55);
      vec3 botBase = mix(u_ageColor * 0.95, rimGlow, aColorSpec.z * 0.42);
      vec3 botScan = vec3(5.4, 4.4, 1.9) * yearEdge * 1.10;
      col = (botBase * botLight + botScan) * aColorSpec.y * introFade;
    }
  } else if (kind == 16) {
    // 沙漏倾泻金沙流光（切换期间能量暴涨，呼应上下年份传光）
    float fh = clamp(aColorSpec.x, 0.0, 1.0);
    float coreness = clamp(aColorSpec.z, 0.0, 1.0);
    vec3 goldSand = vec3(4.2, 3.3, 1.25);
    vec3 ivorySand = vec3(4.6, 4.2, 3.0);
    vec3 sandCol = mix(goldSand, ivorySand, coreness * 0.52 + fh * 0.18);
    float streamBoost = 1.0 + 0.95 * yearActiveGlow;
    col = sandCol * aColorSpec.y * introFade * streamBoost;
  } else if (kind == 17) {
    // 底座星河涟漪光环（深空曜石底 + 香槟金刻线与星环）
    vec3 astrolabeBase = vec3(0.16, 0.22, 0.26);
    vec3 astrolabeGold = mix(vec3(2.95, 2.32, 1.12), u_palette[0] * 0.72 + vec3(1.15, 1.05, 1.10), 0.30);
    col = mix(astrolabeBase, astrolabeGold, aColorSpec.z) * aColorSpec.y * introFade;
  } else if (kind == 18) {
    // 下腔金色沙丘颗粒（随 2027 点亮同步充盈暖金光感）
    vec3 duneBase = mix(vec3(3.15, 2.38, 0.96), vec3(3.85, 3.35, 2.15), aColorSpec.z);
    vec3 duneCol = mix(duneBase, u_palette[0] * 1.18, 0.22);
    float duneGain = useYearSweep ? mix(0.68, 1.35, yp) : 1.15;
    col = duneCol * aColorSpec.y * introFade * duneGain;
  } else if (kind == 19) {
    // 沙漏上下雕花金属端盖与晶莹镶边
    vec3 capBase = mix(u_palette[0], vec3(3.45, 2.85, 1.65), 0.52);
    vec3 capRim = mix(u_palette[4], vec3(3.9, 3.65, 2.95), 0.45);
    col = mix(capBase, capRim, aColorSpec.z * 0.58) * aColorSpec.y * introFade * 1.18;
  } else if (kind == 11) {
    vec3 tierCol = resolveRoleColor(aColorSpec.x, 0.0);
    vec3 pearlCol = mix(vec3(3.15, 2.85, 2.95), tierCol * 1.15, 0.35);
    col = pearlCol * aColorSpec.y * introFade;
  } else {
    col = resolveRoleColor(aColorSpec.x, aColorSpec.z) * aColorSpec.y * introFade;
  }

  // 利用 modelViewMatrix 第 2 列 + 第 4 列直接求轴心 clip.w，避免额外矩阵乘法
  vec4 axisClip = projectionMatrix * vec4(modelViewMatrix[3].xyz + modelViewMatrix[1].xyz * p.y, 1.0);
  float facing = clamp((axisClip.w - clip.w) / max(length(p.xz), 0.05), -1.0, 1.0);

  if (kind == 1 || kind == 2 || kind == 8) {
    col *= mix(0.54 + 0.46 * smoothstep(-0.65, 0.65, facing), 1.0, morph * 0.65);
  } else if (kind == 3 || kind == 11 || kind == 18 || kind == 19) {
    col *= mix(0.76 + 0.24 * smoothstep(-0.65, 0.65, facing), 1.0, morph * 0.65);
  }

  // 大气透视：远端粒子略暗并向主题夜空色调融合
  if (kind != 4 && kind != 6 && kind != 16) {
    float depthNorm = clamp((clip.w - 8.0) / 28.0, 0.0, 1.0);
    float depthAtten = mix(1.12, 0.72, depthNorm);
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 atmoTint = vec3(luma) * 0.82 + u_skyAtmo * 14.0;
    col = mix(col, atmoTint, depthNorm * 0.10) * depthAtten;
  }

  // 保留漏斗脚下内圈光纹，由内而外亮度逐层递减（参考 003-圣诞树）
  if (kind == 0 || kind == 13 || kind == 14 || kind == 7 || kind == 17 || (kind == 10 && position.y < 0.35)) {
    float dist = length(position.xz);
    float radialTier = mix(1.62, 0.44, smoothstep(3.2, 15.8, dist));
    float rippleBand = 0.86 + 0.14 * cos(dist * 2.15);
    float outer = smoothstep(6.5, 13.0, dist);
    float foreground = smoothstep(0.35, 1.0, -clip.y / max(clip.w, 0.1));
    float fgDim = 1.0 - outer * (0.18 + 0.12 * foreground);
    col *= mix(radialTier * rippleBand * fgDim, 1.0, morph);
  }
  float digitLight = digitAmount * (1.0 - morph);
  if (digitLight > 0.0) {
    float glint = pow(max(1e-4, sparkle), 8.0);
    vec3 ageNorm = u_ageColor / max(max(u_ageColor.r, max(u_ageColor.g, u_ageColor.b)), 0.001);
    vec3 topNorm = u_palette[4] / max(max(u_palette[4].r, max(u_palette[4].g, u_palette[4].b)), 0.001);
    vec3 roleRaw = resolveRoleColor(aColorSpec.x, 0.0);
    vec3 roleNorm = roleRaw / max(max(roleRaw.r, max(roleRaw.g, roleRaw.b)), 0.001);
    vec3 digitTint = mix(mix(ageNorm, roleNorm, 0.38), mix(topNorm, vec3(1.0), 0.25), 0.26 + 0.48 * glint);
    col = mix(col, digitTint * (0.22 + 3.1 * glint), digitLight);
    float digitSize = mix(2.25, 6.7, glint) * clamp(u_pixelScale / 850.0, 0.92, 1.40);
    gl_PointSize = mix(gl_PointSize, digitSize, digitLight);
    v_rippleBoost *= 1.0 - digitLight;
  }
  v_color = col;
  v_phase = aPhase;
  v_speed = aSpeed;
  v_kind = digitLight > 0.5 ? 1 : kind;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform float u_time;
uniform float u_densityNormalizer;
uniform vec3 u_starCore;

in vec3 v_color;
in float v_phase;
in float v_speed;
in float v_rippleBoost;
flat in int v_kind;

out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;

  float glow = 0.0;
  float gain = 0.46;
  float pulse = 0.86 + 0.14 * sin(u_time * (1.5 + v_speed) + v_phase * 7.2);

  // 高占比圆点粒子的快速合并路径
  if (v_kind <= 3 || v_kind == 8 || v_kind == 13 || v_kind == 14 || v_kind == 15 || v_kind == 17 || v_kind == 18 || v_kind == 19) {
    float expK = (v_kind == 2 || v_kind == 15 || v_kind == 18 || v_kind == 19) ? 19.5 : ((v_kind == 0 || v_kind == 1 || v_kind == 3) ? 17.5 : 13.0);
    float haloK = (v_kind == 15) ? 0.068 : ((v_kind == 8) ? 0.045 : ((v_kind == 1 || v_kind == 19) ? 0.044 : 0.022));
    glow = 0.92 * exp(-rr * expK) + haloK * exp(-rr * 2.8);
    if (v_kind == 0) gain = 0.54;
    else if (v_kind == 1) gain = 0.56;
    else if (v_kind == 2) gain = 0.68;
    else if (v_kind == 3) gain = 0.54;
    else if (v_kind == 8) gain = 0.33;
    else if (v_kind == 13) gain = 0.72;
    else if (v_kind == 14) gain = 0.78;
    else if (v_kind == 15) gain = 0.64;
    else if (v_kind == 17) gain = 0.45;
    else if (v_kind == 18) gain = 0.82;
    else if (v_kind == 19) gain = 0.88;
  } else if (v_kind == 4) {
    glow = 0.90 * exp(-rr * 12.0) + 0.018 * exp(-rr * 3.0);
    pulse = 0.70 + 0.30 * pow(max(1e-4, 0.5 + 0.5 * sin(u_time * 2.3 + v_phase * 6.8)), 3.0);
    gain = 1.05;
  } else if (v_kind == 5) {
    float a = v_phase * 1.9;
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    float diamond = 1.0 - smoothstep(0.32, 0.63, abs(q.x) + 0.80 * abs(q.y));
    float shape = fract(v_phase * 3.34) > 0.82 ? diamond : exp(-rr * 9.0);
    glow = 0.60 * exp(-rr * 10.0) + 0.18 * shape;
    gain = 0.58;
  } else if (v_kind == 7 || v_kind == 10) {
    float sharp = (v_kind == 10) ? 30.0 : 24.0;
    float crossRay = exp(-abs(p.x) * sharp) * exp(-abs(p.y) * 2.6)
                   + exp(-abs(p.y) * sharp) * exp(-abs(p.x) * 2.6);
    glow = 1.05 * exp(-rr * (v_kind == 10 ? 35.0 : 25.0)) + (v_kind == 10 ? 0.20 : 0.075) * crossRay;
    if (v_kind == 10) {
      pulse = 0.35 + 0.65 * pow(max(1e-4, 0.5 + 0.5 * sin(u_time * (1.4 + v_speed) + v_phase)), 5.0);
      gain = 1.12;
    } else {
      gain = 0.88;
    }
  } else if (v_kind == 11) {
    // 奶油珍珠球装饰：柔和球面 + 中心高亮珠光
    glow = 0.78 * exp(-rr * 5.8) + 0.22 * exp(-rr * 18.0);
    pulse = 0.88 + 0.12 * sin(u_time * (1.1 + v_speed) + v_phase);
    gain = 0.76;
  } else if (v_kind == 12) {
    glow = 0.25 * (1.0 - smoothstep(0.55, 1.0, sqrt(rr))) + 0.18 * exp(-rr * 3.0);
    pulse = 0.95 + 0.05 * sin(u_time * 1.3 + v_phase);
    gain = 0.45;
  } else if (v_kind == 16) {
    glow = 0.88 * exp(-rr * 9.5) + 0.08 * exp(-rr * 2.8);
    pulse = 0.84 + 0.16 * sin(u_time * 11.0 + v_phase * 5.1);
    gain = 0.88;
  } else {
    glow = 0.95 * exp(-rr * 7.0) + 0.025 * exp(-rr * 2.0);
    pulse = 0.95 + 0.05 * sin(u_time * 1.3 + v_phase);
    gain = 0.75;
  }

  vec3 emission = v_color * glow;
  if (v_kind == 11) {
    emission += vec3(1.0, 0.96, 0.98) * 0.58 * exp(-rr * 34.0);
  }
  if (v_rippleBoost > 0.01) {
    emission += (u_starCore * 0.12 + v_color * 0.72) * glow * v_rippleBoost;
  }

  float normalization = (v_kind == 6) ? 1.0 : u_densityNormalizer;
  vec3 outCol = emission * pulse * gain * normalization;
  if (any(isnan(outCol)) || any(isinf(outCol))) outCol = vec3(0.0);
  fragColor = vec4(clamp(outCol, vec3(0.0), vec3(24.0)), 1.0);
}
`;

// 独立的烛火/许愿星 SDF 着色器（仅 1 个顶点）
const STAR_OUTLINE = [
  [0, 1], [0.27038122, 0.37214782], [0.95105652, 0.30901699], [0.43748599, -0.14214782],
  [0.58778525, -0.80901699], [0, -0.46], [-0.58778525, -0.80901699], [-0.43748599, -0.14214782],
  [-0.95105652, 0.30901699], [-0.27038122, 0.37214782],
];
const STAR_SCATTER_HEIGHT = 5.1;
const STAR_UV_SCALE = 2.15;
const STAR_OUTLINE_SCALE = 0.83;
const STAR_PIXEL_LIMIT = 224;

const STAR_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_scatter;
uniform float u_intro;
uniform float u_countdownVisibility;

out float v_flash;
out float v_morph;

void main() {
  float morph = smoothstep(0.0, 1.0, u_scatter);
  vec3 p = mix(position, vec3(0.0, ${STAR_SCATTER_HEIGHT}, 0.0), morph);

  float starP = smoothstep(0.70, 0.92, u_intro) * u_countdownVisibility;
  v_flash = starP;
  v_morph = morph;
  if (starP <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  float pop = starP * (1.0 + 0.34 * sin(starP * 3.14159265));
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float szScale = mix(1.18, 1.62, morph);
  float sz = szScale * ${STAR_UV_SCALE} * u_pixelScale * pop / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 2.0, ${STAR_PIXEL_LIMIT}.0);
}
`;

const STAR_FS = /* glsl */ `
uniform float u_time;
uniform vec3 u_starBody;
uniform vec3 u_starCore;
uniform bool u_depthOnly;

in float v_flash;
in float v_morph;
out vec4 fragColor;

float star5_sdf(vec2 p) {
  const vec2 v[10] = vec2[10](
    ${STAR_OUTLINE.map(([x, y]) => `vec2(${x.toFixed(8)}, ${y.toFixed(8)})`).join(',\n    ')}
  );
  p /= ${STAR_OUTLINE_SCALE};
  float d2 = 100.0;
  bool inside = false;
  for (int i = 0; i < 10; ++i) {
    vec2 a = v[i];
    vec2 b = v[(i + 1) % 10];
    vec2 e = b - a;
    vec2 w = p - a;
    vec2 nearest = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d2 = min(d2, dot(nearest, nearest));
    if ((a.y > p.y) != (b.y > p.y)) {
      float crossingX = a.x + (p.y - a.y) * (b.x - a.x) / (b.y - a.y);
      if (p.x < crossingX) inside = !inside;
    }
  }
  return ${STAR_OUTLINE_SCALE} * sqrt(d2) * (inside ? -1.0 : 1.0);
}

void main() {
  if (v_flash <= 0.001) discard;
  vec2 pointCoord = gl_PointCoord * 2.0 - 1.0;
  vec2 p = vec2(pointCoord.x, -pointCoord.y) * ${STAR_UV_SCALE};
  float sd = star5_sdf(p) - 0.006;
  if (u_depthOnly) {
    if (sd > 0.0) discard;
    fragColor = vec4(0.0);
    return;
  }
  discard;

  float r = length(p);
  float ang = atan(p.y, p.x);
  float raysPrimary = pow(max(1e-4, abs(cos((ang - u_time * 0.12) * 2.0))), 18.0) * exp(-r * 1.45);
  float raysSecondary = pow(max(1e-4, abs(cos((ang + u_time * 0.08 + 0.785398) * 2.0))), 26.0) * exp(-r * 1.95) * 0.58;
  float flare = exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 1.35) * (0.28 + 0.06 * sin(u_time * 2.3));
  float edgeFade = (1.0 - smoothstep(1.60, 2.10, r)) * (1.0 - smoothstep(1.70, 2.10, abs(p.x)));

  float aa = max(fwidth(sd), 0.006);
  float coverage = 1.0 - smoothstep(-aa, aa, sd);
  float center = exp(-dot(p, p) * 6.0);
  vec3 starBodyCol = mix(u_starBody, u_starCore, center) * coverage * v_morph;
  vec3 cakeHaloCol = vec3(1.85, 0.72, 0.14) * exp(-dot(p, p) * 1.4) * 0.16 * edgeFade * (1.0 - v_morph);
  vec3 body = starBodyCol + cakeHaloCol;

  float halo = exp(-max(sd, 0.0) * 7.0) * (1.0 - coverage) * 0.28;
  vec3 glow = (u_starBody * 0.30 + vec3(0.10)) * halo;
  glow += (u_starCore * 0.09) * exp(-dot(p, p) * 2.6);
  glow += (u_starBody * 0.22 + u_starCore * 0.07) * (raysPrimary + raysSecondary);
  glow += (u_starCore * 0.12 + u_starBody * 0.18) * flare;
  glow *= edgeFade * v_morph;
  float flicker = mix(0.88 + 0.12 * sin(u_time * 9.3), 0.96 + 0.04 * sin(u_time * 1.7), v_morph);
  float scatterDim = 1.0 - smoothstep(0.04, 0.36, v_morph);
  if (scatterDim <= 0.002) discard;
  fragColor = vec4((body + glow) * flicker * v_flash * scatterDim, 1.0);
}
`;

// 夜空中缓缓飘落的彩色派对彩带与星光亮片（独立点精灵）
const CONFETTI_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_intro;

attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aSpin;

uniform float u_scatter;
out float v_rot;
out float v_alpha;
out float v_phase;

void main() {
  vec3 p = position;
  float drift = u_time * 0.20 + sin(u_time * 0.19) * 0.6;
  p.y = mod(position.y - u_time * aSpeed + 30.0, 24.0) - 2.5;
  p.x = mod(position.x + drift * (0.5 + aSpeed * 0.25) + sin(u_time * 0.48 + aPhase) * 1.15 + 14.0, 28.0) - 14.0;
  p.z = position.z + cos(u_time * 0.36 + aPhase * 0.7) * 0.85;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;

  float wrapFade = smoothstep(-2.3, 0.4, p.y)
    * (1.0 - smoothstep(18.5, 21.3, p.y))
    * smoothstep(3.5, 7.5, clip.w);
  float introFade = smoothstep(0.18, 0.55, u_intro);
  v_alpha = wrapFade * introFade * (1.0 - smoothstep(12.5, 14.0, abs(p.x))) * mix(0.68, 0.28, u_scatter);
  v_rot = aPhase + u_time * aSpin;
  v_phase = aPhase;

  gl_PointSize = clamp(aSize / max(clip.w, 0.1), 0.020, 0.082) * u_pixelScale;
}
`;

const CONFETTI_FS = /* glsl */ `
uniform float u_time;
uniform vec3 u_tint;

in float v_rot;
in float v_alpha;
in float v_phase;
out vec4 fragColor;

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

void main() {
  if (v_alpha <= 0.005) discard;
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0) discard;

  float mask = 1.0 - smoothstep(0.88, 1.0, r);
  float shimmer = 0.84 + 0.16 * sin(u_time * 2.6 + v_phase * 4.0);
  bool isLantern = fract(v_phase * 1.73) >= 0.48;

  if (isLantern) {
    // Festive red-gold Chinese palace lantern hanging upright with gentle pendulum sway.
    float sway = 0.20 * sin(u_time * 1.15 + v_phase * 2.4);
    float cs = cos(sway);
    float sn = sin(sway);
    vec2 q = mat2(cs, -sn, sn, cs) * vec2(uv.x, -uv.y);
    float aa = max(0.025, 0.75 * length(dFdx(q)));

    vec2 bp = q - vec2(0.0, 0.08);
    float dBody = length(vec2(bp.x / 0.42, bp.y / 0.34)) - 1.0;
    dBody *= 0.34;
    float dTopCap = sdBox(q - vec2(0.0, 0.42), vec2(0.18, 0.045));
    float dBotCap = sdBox(q - vec2(0.0, -0.26), vec2(0.16, 0.04));
    float dCord = sdSeg(q, vec2(0.0, 0.46), vec2(0.0, 0.72)) - 0.022;
    float dTassel = sdSeg(q, vec2(0.0, -0.30), vec2(sin(u_time * 1.8 + v_phase) * 0.06, -0.68)) - 0.024;
    float dTasselL = sdSeg(q, vec2(0.0, -0.36), vec2(-0.08 + sin(u_time * 1.8 + v_phase) * 0.04, -0.60)) - 0.015;
    float dTasselR = sdSeg(q, vec2(0.0, -0.36), vec2(0.08 + sin(u_time * 1.8 + v_phase) * 0.04, -0.60)) - 0.015;

    float bodyMask = 1.0 - smoothstep(-aa, aa, dBody);
    float rib = 0.80 + 0.20 * cos(bp.x * 16.5);
    float innerGlow = exp(-dot(bp * vec2(2.2, 2.6), bp * vec2(2.2, 2.6)));
    vec3 bodyCol = mix(vec3(1.12, 0.22, 0.16), vec3(1.28, 0.74, 0.24), innerGlow * 0.82) * rib;

    float goldD = min(min(dTopCap, dBotCap), min(dCord, min(dTassel, min(dTasselL, dTasselR))));
    float goldMask = 1.0 - smoothstep(-aa, aa, goldD);
    vec3 goldCol = vec3(1.20, 0.88, 0.34);

    float dAll = min(dBody, goldD);
    float halo = exp(-max(dAll, 0.0) * 14.0) * 0.08;
    vec3 col = bodyCol * bodyMask + goldCol * goldMask + vec3(1.15, 0.45, 0.20) * halo;
    fragColor = vec4(col * shimmer * mask * v_alpha, 1.0);
  } else {
    // Crisp engraved gold-foil diamond medallion with inner 4-point star emblem.
    float cs = cos(v_rot);
    float sn = sin(v_rot);
    vec2 q = mat2(cs, -sn, sn, cs) * uv;
    float aa = max(0.025, 0.75 * length(dFdx(q)));

    float dDia = (abs(q.x) + abs(q.y)) * 0.70710678 - 0.50;
    float outerBorder = 1.0 - smoothstep(-aa, aa, abs(dDia + 0.02) - 0.038);
    float innerBorder = 1.0 - smoothstep(-aa, aa, abs(dDia + 0.13) - 0.020);
    float plate = (1.0 - smoothstep(-aa, aa, dDia)) * 0.28;

    float starX = abs(q.x) + pow(max(1e-4, abs(q.y)), 0.75) * 0.85 - 0.28;
    float starY = abs(q.y) + pow(max(1e-4, abs(q.x)), 0.75) * 0.85 - 0.28;
    float dStar = min(starX, starY) * 0.65;
    float starMask = 1.0 - smoothstep(-aa, aa, dStar);

    float shape = max(max(outerBorder, innerBorder), max(starMask, plate));
    float halo = exp(-max(dDia, 0.0) * 15.0) * 0.08;
    float glint = 0.82 + 0.28 * pow(max(1e-4, sin(dot(uv, vec2(0.8, -0.6)) * 3.0 + u_time * 2.2 + v_phase)), 4.0);
    vec3 goldCol = mix(vec3(1.18, 0.88, 0.36), u_tint, 0.10);
    vec3 col = goldCol * (shape * glint + halo);
    fragColor = vec4(col * shimmer * mask * v_alpha, 1.0);
  }
}
`;

// 星云散开时浮现的生日元素：气球、爱心、金属派对彩球、礼物盒
const ORNAMENT_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_scatter;
uniform float u_intro;
uniform bool u_treeVisible;

attribute float aShape;
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;

out vec3 v_color;
out float v_alpha;
out float v_phase;
flat out int v_shape;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

void main() {
  float reveal = smoothstep(0.10, 0.88, u_scatter) * smoothstep(0.70, 1.0, u_intro);
  if (!u_treeVisible || reveal <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  vec3 p = position;
  p.xz = rot2(p.xz, u_time * 0.025 + aSpeed * 0.015);
  p.y += 0.34 * sin(u_time * (0.65 + aSpeed * 0.35) + aPhase);
  p.x += 0.18 * cos(u_time * 0.42 + aPhase * 1.3);

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;

  float depthFade = 1.0 - smoothstep(26.0, 44.0, clip.w);
  v_color = aColor;
  v_alpha = reveal * depthFade * 0.42;
  v_phase = aPhase;
  v_shape = int(aShape + 0.5);

  float sz = aSize * u_pixelScale * reveal / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 3.0, 30.0);
}
`;

const ORNAMENT_FS = /* glsl */ `
uniform float u_time;

in vec3 v_color;
in float v_alpha;
in float v_phase;
flat in int v_shape;

out vec4 fragColor;

void main() {
  if (v_alpha <= 0.01) discard;
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  vec2 q = vec2(uv.x, -uv.y);

  // 轻微摇摆旋转（球体除外）
  if (v_shape != 2) {
    float sway = 0.14 * sin(u_time * 1.6 + v_phase);
    float c = cos(sway);
    float s = sin(sway);
    q = mat2(c, -s, s, c) * q;
  }

  float mask = 0.0;
  vec3 col = v_color;

  if (v_shape == 0) {
    // 1. 暖光孔明灯 / 新年花灯 + 金色流苏
    float bx = q.x / (0.48 * (0.90 + 0.18 * q.y));
    float by = (q.y - 0.18) / 0.56;
    float dBody = max(abs(bx) - 0.92, abs(by) - 0.94);
    float dRound = length(vec2(bx, by * 0.92)) - 1.0;
    float dLantern = mix(dBody, dRound, 0.55);
    float dCap = max(abs(q.x) - 0.28, abs(q.y - 0.70) - 0.06);
    float dBot = max(abs(q.x) - 0.24, abs(q.y + 0.34) - 0.05);
    float dTassel = max(abs(q.x) - 0.045, max(-0.88 - q.y, q.y + 0.36));
    float bodyMask = 1.0 - smoothstep(-0.05, 0.05, min(dLantern, min(dCap, dBot)));
    float tasselMask = (1.0 - smoothstep(-0.01, 0.03, dTassel)) * 0.85;
    mask = max(bodyMask, tasselMask);

    float coreGlow = exp(-length(q - vec2(0.0, 0.08)) * 2.8);
    vec3 lanternCol = mix(v_color * 0.85, vec3(1.55, 0.98, 0.36), 0.52) + vec3(0.55, 0.42, 0.14) * coreGlow;
    col = mix(vec3(1.22, 0.90, 0.36), lanternCol, step(0.5, bodyMask));
    if (bodyMask < 0.1) col = vec3(1.25, 0.88, 0.32);
  } else if (v_shape == 1) {
    // 2. 五瓣星光繁花
    float r = length(q);
    float ang = atan(q.y, q.x);
    float petalR = 0.46 + 0.28 * pow(max(1e-4, 0.5 + 0.5 * cos(ang * 5.0)), 1.4);
    mask = 1.0 - smoothstep(petalR - 0.06, petalR + 0.06, r);
    float centerGlow = exp(-r * r * 14.0);
    col = mix(v_color * (0.92 + 0.25 * (1.0 - r)), vec3(1.45, 1.18, 0.55), centerGlow);
  } else if (v_shape == 2) {
    // 3. 金属光泽星河彩球
    float r = length(q) / 0.76;
    if (r > 1.08) discard;
    mask = 1.0 - smoothstep(0.92, 1.02, r);
    float nz = sqrt(max(0.0, 1.0 - min(1.0, r * r)));
    vec3 nrm = normalize(vec3(q / 0.76, nz));
    float diff = max(0.25, dot(nrm, normalize(vec3(-0.4, 0.5, 0.76))));
    float spec = pow(max(1e-4, dot(nrm, normalize(vec3(-0.32, 0.42, 0.85)))), 18.0);
    col = v_color * diff + vec3(1.0, 0.96, 0.92) * spec * 0.90;
  } else {
    // 4. 红金新春福礼盒
    vec2 bp = q - vec2(0.0, -0.06);
    float dBox = max(abs(bp.x), abs(bp.y)) - 0.54;
    float dLid = max(abs(q.x) - 0.60, abs(q.y - 0.42) - 0.11);
    float dBowL = length(vec2((q.x + 0.18) / 0.18, (q.y - 0.62) / 0.12)) - 1.0;
    float dBowR = length(vec2((q.x - 0.18) / 0.18, (q.y - 0.62) / 0.12)) - 1.0;
    float boxMask = 1.0 - smoothstep(-0.04, 0.04, min(dBox, dLid));
    float bowMask = 1.0 - smoothstep(-0.08, 0.08, min(dBowL, dBowR));
    mask = max(boxMask, bowMask);
    float ribbon = max(
      1.0 - smoothstep(0.08, 0.13, abs(bp.x)),
      1.0 - smoothstep(0.08, 0.13, abs(bp.y))
    );
    vec3 ribbonCol = vec3(1.22, 0.96, 0.46);
    col = mix(vec3(1.08, 0.24, 0.30) * (0.85 + 0.25 * q.y), ribbonCol, clamp(max(ribbon, bowMask), 0.0, 1.0));
  }

  float alpha = mask * v_alpha;
  if (alpha <= 0.01) discard;
  fragColor = vec4(col, alpha);
}
`;

const SCATTER_HEART_VS = /* glsl */ `
attribute vec3 aNormal;
attribute float aSize;
attribute float aPhase;
attribute float aRole;
attribute float aMix;

uniform float u_time;
uniform float u_pixelScale;
uniform float u_scatter;
uniform float u_intro;
uniform bool u_treeVisible;
uniform float u_focusDim;
uniform vec3 u_accent;

out vec3 v_color;
out float v_alpha;
out float v_sparkle;

void main() {
  float reveal = smoothstep(0.18, 0.88, u_scatter) * smoothstep(0.68, 0.94, u_intro);
  if (!u_treeVisible || reveal <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    v_color = vec3(0.0);
    v_sparkle = 0.0;
    return;
  }

  float scaleIn = mix(0.45, 1.0, reveal);
  float bob = sin(u_time * 0.95) * 0.12;
  vec3 rotPos;
  vec3 col;
  float alpha;
  float sparkle = 0.0;

  if (aRole < 1.5 || aRole > 3.5) {
    float beat = 1.0 + 0.020 * sin(u_time * 2.05) + 0.008 * sin(u_time * 4.10 + 0.55);
    float spin = sin(u_time * 0.55) * 0.24 + (1.0 - reveal) * 0.85;
    float cs = cos(spin);
    float sn = sin(spin);
    vec3 bp = position * beat;
    rotPos = vec3(bp.x * cs + bp.z * sn, bp.y, -bp.x * sn + bp.z * cs);
    vec3 rotN = vec3(aNormal.x * cs + aNormal.z * sn, aNormal.y, -aNormal.x * sn + aNormal.z * cs);

    vec3 wp = rotPos * scaleIn + vec3(0.0, 4.65 + bob, 0.0);
    vec4 viewPos = modelViewMatrix * vec4(wp, 1.0);
    vec3 viewN = normalize(mat3(modelViewMatrix) * rotN);
    vec3 viewDir = normalize(-viewPos.xyz);
    float rawNdv = dot(viewN, viewDir);
    float frontFace = smoothstep(-0.22, 0.32, rawNdv);
    float ndv = abs(rawNdv);
    float fresnel = pow(max(1e-4, 1.0 - clamp(ndv, 0.0, 1.0)), 2.15);
    vec3 keyDir = normalize(vec3(-0.36, 0.56, 0.75));
    float keyLight = max(0.0, dot(viewN, keyDir)) * frontFace;
    float keySpec = pow(max(1e-4, keyLight), 4.5);
    float twinkle = 0.78 + 0.22 * sin(u_time * 2.8 + aPhase * 5.0);

    vec3 heartBase = mix(vec3(1.65, 0.54, 1.38), vec3(2.20, 0.96, 1.85), aMix);
    vec3 backTint = vec3(1.05, 0.32, 1.25);
    vec3 rimPearl = vec3(2.72, 2.06, 2.56);
    col = mix(backTint, heartBase, frontFace);
    col = mix(col, rimPearl, fresnel * 0.68) + rimPearl * keySpec * 0.55;

    float depthShade = mix(0.38, 1.0, frontFace);
    float rimSize = 1.0;
    if (aRole < 0.5) {
      alpha = (0.11 + 1.50 * fresnel) * twinkle * depthShade;
      sparkle = fresnel * (0.45 + 0.55 * fract(aPhase * 3.17));
      rimSize = 0.84 + 0.42 * fresnel;
    } else if (aRole > 3.5) {
      alpha = (0.42 + 1.05 * fresnel) * (0.76 + 0.24 * sin(u_time * 3.1 + aPhase * 6.0)) * depthShade;
      col = mix(mix(backTint, heartBase, frontFace), rimPearl, 0.32 + 0.56 * fresnel) + rimPearl * keySpec * 0.42;
      sparkle = (0.45 + 0.55 * fresnel) * (0.45 + 0.55 * fract(aPhase * 4.37));
      rimSize = 0.86 + 0.38 * fresnel;
    } else {
      alpha = (0.16 + 0.34 * fresnel) * (0.65 + 0.35 * sin(u_time * 3.4 + aPhase * 7.0)) * depthShade;
      col = mix(col, rimPearl, 0.35);
      sparkle = 0.55 + 0.45 * sin(u_time * 4.2 + aPhase * 6.0);
      rimSize = 1.02;
    }

    vec4 clip = projectionMatrix * viewPos;
    gl_Position = clip;
    v_color = mix(col, col * (0.65 + 0.60 * u_accent), 0.22);
    v_alpha = clamp(alpha, 0.0, 1.0) * reveal * mix(1.0, 0.22, clamp(u_focusDim, 0.0, 1.0));
    v_sparkle = sparkle;
    gl_PointSize = clamp(aSize * rimSize * scaleIn * u_pixelScale / max(clip.w, 0.1), 1.1, 16.0);
    return;
  }

  float isRing1 = aRole < 2.5 ? 1.0 : 0.0;
  float ringSpin = (isRing1 > 0.5 ? u_time * 0.07 : -u_time * 0.065) + (1.0 - reveal) * 0.7;
  float rcs = cos(ringSpin);
  float rsn = sin(ringSpin);
  rotPos = vec3(position.x * rcs + position.z * rsn, position.y, -position.x * rsn + position.z * rcs);

  float wave = pow(max(1e-4, 0.5 + 0.5 * sin(aPhase * 2.0 - u_time * (isRing1 > 0.5 ? 1.15 : -0.95))), 4.0);
  float ringTwinkle = 0.74 + 0.26 * sin(u_time * 3.0 + aPhase * 9.0);
  col = mix(vec3(1.58, 0.96, 1.92), vec3(2.35, 1.72, 2.38), wave * 0.65 + aMix * 0.25);

  vec3 wp = rotPos * scaleIn + vec3(0.0, 4.65 + bob, 0.0);
  vec4 viewPos = modelViewMatrix * vec4(wp, 1.0);
  vec4 clip = projectionMatrix * viewPos;
  gl_Position = clip;
  v_color = mix(col, col * (0.65 + 0.60 * u_accent), 0.22);
  v_alpha = clamp((0.26 + 0.68 * wave) * ringTwinkle, 0.0, 1.0) * reveal * mix(1.0, 0.22, clamp(u_focusDim, 0.0, 1.0));
  v_sparkle = wave * 0.92;
  gl_PointSize = clamp(aSize * (0.85 + 0.45 * wave) * scaleIn * u_pixelScale / max(clip.w, 0.1), 1.1, 16.0);
}
`;

const SCATTER_HEART_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
in float v_sparkle;

out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(uv, uv);
  if (r2 > 1.0) discard;

  float core = exp(-r2 * 14.5);
  float halo = exp(-r2 * 4.2) * 0.28;
  float glint = 0.0;
  if (v_sparkle > 0.72) {
    float ax = exp(-abs(uv.y) * 16.0) * exp(-abs(uv.x) * 3.4);
    float ay = exp(-abs(uv.x) * 16.0) * exp(-abs(uv.y) * 3.4);
    glint = (ax + ay) * (v_sparkle - 0.72) * 1.15;
  }

  float intensity = core + halo + glint;
  float alpha = intensity * v_alpha;
  if (alpha <= 0.004) discard;
  fragColor = vec4(v_color * (0.72 + 0.58 * core + glint * 0.5), alpha);
}
`;

export class TreeParticles {
  constructor(initialTheme) {
    this.particleCount = 0;
    this.ageText = '2027';
    this._lastQualityScale = 0.30;
    this._lastSizeBoost = 1.14;
    this.group = new THREE.Group();
    this.geometry = new THREE.BufferGeometry();

    this.uniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_sizeBoost: { value: 1.14 },
      u_densityNormalizer: { value: 1.45 },
      u_scatter: { value: 0 },
      u_scatterTwist: { value: 1.35 },
      u_countdown: { value: -1 },
      u_countdownRestore: { value: 0 },
      u_yearProgress: { value: 0 },
      u_treeVisible: { value: true },
      u_digits: { value: null },
      u_intro: { value: 0 },
      u_palette: {
        value: initialTheme.palette.map((c) => new THREE.Vector3(c[0], c[1], c[2])),
      },
      u_ageColor: { value: new THREE.Vector3(...(initialTheme.ageColor || [3.45, 0.92, 1.32])) },
      u_starBody: { value: new THREE.Vector3(...initialTheme.starBody) },
      u_skyAtmo: { value: new THREE.Vector3(...initialTheme.skyGlow) },
      u_starCore: { value: new THREE.Vector3(...initialTheme.starCore) },
      u_pulseOrigin: { value: new THREE.Vector3(0, 4.6, 0) },
      u_pulseAge: { value: 10 },
      u_pulseStrength: { value: 0 },
    };

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;

    // 独立星冠五角星网格（树冠顶端）
    this.starGeometry = new THREE.BufferGeometry();
    this.starGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 8.75, 0], 3));
    this.starUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_countdownVisibility: { value: 1 },
      u_starBody: { value: new THREE.Vector3(...initialTheme.starBody) },
      u_starCore: { value: new THREE.Vector3(...initialTheme.starCore) },
      u_depthOnly: { value: false },
    };
    this.starMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.starUniforms,
      vertexShader: STAR_VS,
      fragmentShader: STAR_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(this.starGeometry, this.starMaterial);
    this.starPoints.frustumCulled = false;
    this._starHitPoint = new THREE.Vector3();
    // 照片场景先写入星体轮廓的深度，沿用主场景合成好的星光颜色。
    this.starDepthPoints = new THREE.Points(this.starGeometry, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...this.starUniforms, u_depthOnly: { value: true } },
      vertexShader: STAR_VS,
      fragmentShader: STAR_FS,
      colorWrite: false,
      depthWrite: true,
    }));
    this.starDepthPoints.frustumCulled = false;

    // 点缀夜空的新年飘落元素（喜庆红金宫灯与鎏金菱牌）
    const confettiRng = new RNG(992026);
    const confettiCount = 22;
    const confettiPos = new Float32Array(confettiCount * 3);
    const confettiSize = new Float32Array(confettiCount);
    const confettiPhase = new Float32Array(confettiCount);
    const confettiSpeed = new Float32Array(confettiCount);
    const confettiSpin = new Float32Array(confettiCount);
    for (let i = 0; i < confettiCount; i++) {
      confettiPos[i * 3] = confettiRng.between(-13.5, 13.5);
      confettiPos[i * 3 + 1] = confettiRng.between(-2.0, 21.5);
      confettiPos[i * 3 + 2] = confettiRng.between(-7.0, 10.5);
      confettiSize[i] = confettiRng.between(0.80, 1.30);
      confettiPhase[i] = confettiRng.between(0, TAU);
      confettiSpeed[i] = confettiRng.between(0.45, 0.88);
      confettiSpin[i] = (confettiRng.rand() < 0.5 ? -1 : 1) * confettiRng.between(0.22, 0.55);
    }
    this.bigSnowGeometry = new THREE.BufferGeometry();
    this.bigSnowGeometry.setAttribute('position', new THREE.BufferAttribute(confettiPos, 3));
    this.bigSnowGeometry.setAttribute('aSize', new THREE.BufferAttribute(confettiSize, 1));
    this.bigSnowGeometry.setAttribute('aPhase', new THREE.BufferAttribute(confettiPhase, 1));
    this.bigSnowGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(confettiSpeed, 1));
    this.bigSnowGeometry.setAttribute('aSpin', new THREE.BufferAttribute(confettiSpin, 1));

    const p2 = initialTheme.palette[2];
    const tintMax = Math.max(1, p2[0], p2[1], p2[2]);
    this.bigSnowUniforms = {
      u_scatter: this.uniforms.u_scatter,
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_intro: { value: 0 },
      u_tint: { value: new THREE.Vector3(p2[0] / tintMax, p2[1] / tintMax, p2[2] / tintMax) },
    };
    this.bigSnowMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.bigSnowUniforms,
      vertexShader: CONFETTI_VS,
      fragmentShader: CONFETTI_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.bigSnowPoints = new THREE.Points(this.bigSnowGeometry, this.bigSnowMaterial);
    this.bigSnowPoints.frustumCulled = false;

    // 星云散开态的克制外围装饰（暖光花灯、五瓣星花、柔和彩球）
    const ornRng = new RNG(5202026);
    const ornCount = 18;
    const ornPos = new Float32Array(ornCount * 3);
    const ornShape = new Float32Array(ornCount);
    const ornColor = new Float32Array(ornCount * 3);
    const ornSize = new Float32Array(ornCount);
    const ornPhase = new Float32Array(ornCount);
    const ornSpeed = new Float32Array(ornCount);
    const ornPalette = [
      [1.08, 0.82, 0.34], // 香槟金
      [1.06, 0.44, 0.72], // 玫瑰粉
      [1.05, 0.32, 0.46], // 草莓红
      [1.02, 0.96, 0.92], // 珍珠白
      [0.45, 0.82, 1.12], // 晴空蓝
      [0.84, 0.56, 1.08], // 梦幻紫
    ];
    for (let i = 0; i < ornCount; i++) {
      const r = ornRng.between(10.5, 18.5);
      const a = ornRng.between(0, TAU);
      const phi = ornRng.between(-0.55, 0.65);
      const horiz = Math.cos(phi) * r;
      ornPos[i * 3] = horiz * Math.cos(a);
      ornPos[i * 3 + 1] = 4.6 + Math.sin(phi) * r * 0.68 + ornRng.normal(0, 0.6);
      ornPos[i * 3 + 2] = horiz * Math.sin(a);
      ornShape[i] = ornRng.pick([0, 1, 2], [0.40, 0.40, 0.20]);
      const c = ornPalette[ornRng.int(ornPalette.length)];
      ornColor[i * 3] = c[0];
      ornColor[i * 3 + 1] = c[1];
      ornColor[i * 3 + 2] = c[2];
      ornSize[i] = ornRng.between(0.26, 0.48);
      ornPhase[i] = ornRng.between(0, TAU);
      ornSpeed[i] = ornRng.between(0.35, 0.95);
    }
    this.scatterOrnamentsGeometry = new THREE.BufferGeometry();
    this.scatterOrnamentsGeometry.setAttribute('position', new THREE.BufferAttribute(ornPos, 3));
    this.scatterOrnamentsGeometry.setAttribute('aShape', new THREE.BufferAttribute(ornShape, 1));
    this.scatterOrnamentsGeometry.setAttribute('aColor', new THREE.BufferAttribute(ornColor, 3));
    this.scatterOrnamentsGeometry.setAttribute('aSize', new THREE.BufferAttribute(ornSize, 1));
    this.scatterOrnamentsGeometry.setAttribute('aPhase', new THREE.BufferAttribute(ornPhase, 1));
    this.scatterOrnamentsGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(ornSpeed, 1));

    this.scatterOrnamentsUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_treeVisible: { value: true },
    };
    this.scatterOrnamentsMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.scatterOrnamentsUniforms,
      vertexShader: ORNAMENT_VS,
      fragmentShader: ORNAMENT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
    });
    this.scatterOrnamentsPoints = new THREE.Points(this.scatterOrnamentsGeometry, this.scatterOrnamentsMaterial);
    this.scatterOrnamentsPoints.frustumCulled = false;
    this.scatterOrnamentsPoints.visible = false;

    // 星云散开态的中心 3D 粒子爱心与双交叉倾斜星环（弧长均匀采样 + 细腻雕塑感轮廓）
    const heartRng = new RNG(20270520);
    const HEART_SHELL_COUNT = 4400;
    const HEART_RIM_COUNT = 3200;
    const HEART_INNER_COUNT = 450;
    const RING1_COUNT = 850;
    const RING2_COUNT = 750;
    const heartTotal = HEART_SHELL_COUNT + HEART_RIM_COUNT + HEART_INNER_COUNT + RING1_COUNT + RING2_COUNT;

    const heartPos = new Float32Array(heartTotal * 3);
    const heartNorm = new Float32Array(heartTotal * 3);
    const heartSize = new Float32Array(heartTotal);
    const heartPhase = new Float32Array(heartTotal);
    const heartRole = new Float32Array(heartTotal);
    const heartMix = new Float32Array(heartTotal);

    const HEART_SCALE_X = 3.85;
    const HEART_SCALE_Y = 3.65;
    const HEART_SCALE_Z = 2.05;
    const HEART_CX = 0.0;
    const HEART_CY = 0.06;

    const heartCurve2D = (u) => {
      const su = Math.sin(u);
      const cu = Math.cos(u);
      const hx = 16 * su * su * su;
      const hy = 13 * cu - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u);
      return [hx / 16, (hy + 2.2) / 15.2];
    };

    const ARC_STEPS = 512;
    const heartArcCdf = new Float64Array(ARC_STEPS + 1);
    let [prevBx, prevBy] = heartCurve2D(0);
    for (let i = 1; i <= ARC_STEPS; i++) {
      const u = (i / ARC_STEPS) * TAU;
      const [bx, by] = heartCurve2D(u);
      const ds = Math.hypot((bx - prevBx) * HEART_SCALE_X, (by - prevBy) * HEART_SCALE_Y);
      heartArcCdf[i] = heartArcCdf[i - 1] + ds;
      prevBx = bx;
      prevBy = by;
    }
    const totalArcLen = heartArcCdf[ARC_STEPS] || 1;
    for (let i = 1; i <= ARC_STEPS; i++) {
      heartArcCdf[i] /= totalArcLen;
    }
    const sampleUniformU = (t) => {
      let lo = 0;
      let hi = ARC_STEPS;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (heartArcCdf[mid] < t) lo = mid;
        else hi = mid;
      }
      const c0 = heartArcCdf[lo];
      const c1 = heartArcCdf[hi];
      const frac = c1 > c0 ? (t - c0) / (c1 - c0) : 0;
      return ((lo + frac) / ARC_STEPS) * TAU;
    };

    const sampleHeartPoint = (u, theta, side, radiusScale) => {
      const su = Math.sin(u);
      const cu = Math.cos(u);
      const [bx, by] = heartCurve2D(u);

      const dhx = 48 * su * su * cu;
      const dhy = -13 * su + 10 * Math.sin(2 * u) + 6 * Math.sin(3 * u) + 4 * Math.sin(4 * u);
      const tx = (dhx / 16) * HEART_SCALE_X;
      const ty = (dhy / 15.2) * HEART_SCALE_Y;
      const tLen = Math.hypot(tx, ty);
      let n2x;
      let n2y;
      if (tLen < 1e-4) {
        const dx = bx - HEART_CX;
        const dy = by - HEART_CY;
        const dLen = Math.hypot(dx, dy) || 1;
        n2x = dx / dLen;
        n2y = dy / dLen;
      } else {
        n2x = -ty / tLen;
        n2y = tx / tLen;
      }

      const rho = Math.sin(theta) * radiusScale;
      const depthProfile = 0.86 + 0.14 * su * su;
      const px = (HEART_CX + (bx - HEART_CX) * rho) * HEART_SCALE_X;
      const py = (HEART_CY + (by - HEART_CY) * rho) * HEART_SCALE_Y;
      const pz = side * Math.cos(theta) * depthProfile * HEART_SCALE_Z * radiusScale;

      const nx = n2x * Math.sin(theta);
      const ny = n2y * Math.sin(theta);
      const nz = side * Math.cos(theta) * (HEART_SCALE_X / (HEART_SCALE_Z * depthProfile)) * 0.52;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      return [px, py, pz, nx / nLen, ny / nLen, nz / nLen];
    };

    let hIdx = 0;
    for (let i = 0; i < HEART_SHELL_COUNT; i++) {
      const u = sampleUniformU(heartRng.rand());
      const theta = Math.pow(heartRng.rand(), 0.36) * (Math.PI * 0.5);
      const side = heartRng.rand() < 0.5 ? -1 : 1;
      const jitter = heartRng.between(0.988, 1.012);
      const [px, py, pz, nx, ny, nz] = sampleHeartPoint(u, theta, side, jitter);
      heartPos[hIdx * 3] = px;
      heartPos[hIdx * 3 + 1] = py;
      heartPos[hIdx * 3 + 2] = pz;
      heartNorm[hIdx * 3] = nx;
      heartNorm[hIdx * 3 + 1] = ny;
      heartNorm[hIdx * 3 + 2] = nz;
      heartSize[hIdx] = heartRng.between(0.036, 0.105);
      heartPhase[hIdx] = heartRng.between(0, TAU);
      heartRole[hIdx] = 0;
      heartMix[hIdx] = heartRng.rand();
      hIdx++;
    }

    for (let i = 0; i < HEART_RIM_COUNT; i++) {
      const u = sampleUniformU((i + heartRng.rand()) / HEART_RIM_COUNT);
      const theta = Math.PI * 0.5 - Math.pow(heartRng.rand(), 1.65) * 0.36;
      const side = heartRng.rand() < 0.5 ? -1 : 1;
      const radiusScale = heartRng.rand() < 0.22
        ? heartRng.between(1.00, 1.055)
        : heartRng.between(0.965, 1.010);
      const [px, py, pz, nx, ny, nz] = sampleHeartPoint(u, theta, side, radiusScale);
      heartPos[hIdx * 3] = px;
      heartPos[hIdx * 3 + 1] = py;
      heartPos[hIdx * 3 + 2] = pz;
      heartNorm[hIdx * 3] = nx;
      heartNorm[hIdx * 3 + 1] = ny;
      heartNorm[hIdx * 3 + 2] = nz;
      heartSize[hIdx] = heartRng.between(0.030, 0.092);
      heartPhase[hIdx] = heartRng.between(0, TAU);
      heartRole[hIdx] = 4;
      heartMix[hIdx] = heartRng.rand();
      hIdx++;
    }

    for (let i = 0; i < HEART_INNER_COUNT; i++) {
      const u = sampleUniformU(heartRng.rand());
      const theta = Math.pow(heartRng.rand(), 0.65) * (Math.PI * 0.5);
      const side = heartRng.rand() < 0.5 ? -1 : 1;
      const rScale = heartRng.between(0.55, 0.92);
      const [px, py, pz, nx, ny, nz] = sampleHeartPoint(u, theta, side, rScale);
      heartPos[hIdx * 3] = px;
      heartPos[hIdx * 3 + 1] = py;
      heartPos[hIdx * 3 + 2] = pz;
      heartNorm[hIdx * 3] = nx;
      heartNorm[hIdx * 3 + 1] = ny;
      heartNorm[hIdx * 3 + 2] = nz;
      heartSize[hIdx] = heartRng.between(0.048, 0.115);
      heartPhase[hIdx] = heartRng.between(0, TAU);
      heartRole[hIdx] = 1;
      heartMix[hIdx] = heartRng.rand();
      hIdx++;
    }

    const addOrbitRing = (count, roleId, rx, rz, rotZ, rotX) => {
      const cz = Math.cos(rotZ);
      const sz = Math.sin(rotZ);
      const cx = Math.cos(rotX);
      const sx = Math.sin(rotX);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU + heartRng.between(-0.06, 0.06);
        const spread = heartRng.rand() < 0.18 ? 0.11 : 0.035;
        const dr = heartRng.normal(0, spread);
        const x0 = Math.cos(ang) * (rx + dr);
        const y0 = heartRng.normal(0, spread * 0.85);
        const z0 = Math.sin(ang) * (rz + dr * 0.5);
        const x1 = x0 * cz - y0 * sz;
        const y1 = x0 * sz + y0 * cz;
        const y2 = y1 * cx - z0 * sx;
        const z2 = y1 * sx + z0 * cx;
        heartPos[hIdx * 3] = x1;
        heartPos[hIdx * 3 + 1] = y2;
        heartPos[hIdx * 3 + 2] = z2;
        heartNorm[hIdx * 3] = 0;
        heartNorm[hIdx * 3 + 1] = 1;
        heartNorm[hIdx * 3 + 2] = 0;
        heartSize[hIdx] = heartRng.rand() < 0.12 ? heartRng.between(0.095, 0.155) : heartRng.between(0.036, 0.088);
        heartPhase[hIdx] = ang;
        heartRole[hIdx] = roleId;
        heartMix[hIdx] = heartRng.rand();
        hIdx++;
      }
    };
    addOrbitRing(RING1_COUNT, 2, 6.75, 3.10, -0.34, 0.28);
    addOrbitRing(RING2_COUNT, 3, 6.10, 2.85, 0.40, -0.24);

    this.scatterHeartGeometry = new THREE.BufferGeometry();
    this.scatterHeartGeometry.setAttribute('position', new THREE.BufferAttribute(heartPos, 3));
    this.scatterHeartGeometry.setAttribute('aNormal', new THREE.BufferAttribute(heartNorm, 3));
    this.scatterHeartGeometry.setAttribute('aSize', new THREE.BufferAttribute(heartSize, 1));
    this.scatterHeartGeometry.setAttribute('aPhase', new THREE.BufferAttribute(heartPhase, 1));
    this.scatterHeartGeometry.setAttribute('aRole', new THREE.BufferAttribute(heartRole, 1));
    this.scatterHeartGeometry.setAttribute('aMix', new THREE.BufferAttribute(heartMix, 1));

    this.scatterHeartUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_treeVisible: { value: true },
      u_focusDim: { value: 0 },
      u_accent: { value: new THREE.Vector3(p2[0] / tintMax, p2[1] / tintMax, p2[2] / tintMax) },
    };
    this.scatterHeartMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.scatterHeartUniforms,
      vertexShader: SCATTER_HEART_VS,
      fragmentShader: SCATTER_HEART_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.scatterHeartPoints = new THREE.Points(this.scatterHeartGeometry, this.scatterHeartMaterial);
    this.scatterHeartPoints.frustumCulled = false;
    this.scatterHeartPoints.visible = false;

    // 仅写入深度的 3D 爱心实体遮挡网格，确保散开态后方照片与祝福语不会穿模遮挡前方爱心
    const U_SEG = 56;
    const T_SEG = 10;
    const hdVerts = [];
    const hdIdx = [];
    for (const side of [1, -1]) {
      const base = hdVerts.length / 3;
      for (let ti = 0; ti <= T_SEG; ti++) {
        const theta = (ti / T_SEG) * (Math.PI * 0.5);
        for (let ui = 0; ui <= U_SEG; ui++) {
          const u = sampleUniformU(ui / U_SEG);
          const [px, py, pz] = sampleHeartPoint(u, theta, side, 0.985);
          hdVerts.push(px, py, pz);
        }
      }
      const stride = U_SEG + 1;
      for (let ti = 0; ti < T_SEG; ti++) {
        for (let ui = 0; ui < U_SEG; ui++) {
          const a = base + ti * stride + ui;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          if (side > 0) {
            hdIdx.push(a, c, b, b, c, d);
          } else {
            hdIdx.push(a, b, c, b, d, c);
          }
        }
      }
    }
    this.scatterHeartDepthGeometry = new THREE.BufferGeometry();
    this.scatterHeartDepthGeometry.setAttribute('position', new THREE.Float32BufferAttribute(hdVerts, 3));
    this.scatterHeartDepthGeometry.setIndex(hdIdx);
    this.scatterHeartDepthMaterial = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    this.scatterHeartDepthMesh = new THREE.Mesh(this.scatterHeartDepthGeometry, this.scatterHeartDepthMaterial);
    this.scatterHeartDepthMesh.renderOrder = -10;
    this.scatterHeartDepthMesh.frustumCulled = false;
    this.scatterHeartDepthMesh.visible = false;

    this.group.add(this.points);
    this.group.add(this.starPoints);

    // 仅写入深度的沙漏实体遮挡网格，确保后方环绕照片绝不会遮挡沙漏主体与年份
    const lathePts = [];
    for (let i = 0; i <= 44; i++) {
      const y = HG_BASE_Y + (i / 44) * (HG_TOP_Y - HG_BASE_Y);
      const isCap = y <= 0.64 || y >= 9.03;
      const r = isCap ? 3.76 : hourglassRadius(y) * 0.96;
      lathePts.push(new THREE.Vector2(r, y));
    }
    this.hourglassDepthGeometry = new THREE.LatheGeometry(lathePts, 32);
    this.hourglassDepthMaterial = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    this.hourglassDepthMesh = new THREE.Mesh(this.hourglassDepthGeometry, this.hourglassDepthMaterial);
    this.hourglassDepthMesh.renderOrder = -10;
    this.hourglassDepthMesh.frustumCulled = false;
    this._hourglassRaycaster = new THREE.Raycaster();
    this._hourglassNdc = new THREE.Vector2();
    this._hourglassHitVec = new THREE.Vector3();
    this.group.add(this.bigSnowPoints);
    this.group.add(this.scatterOrnamentsPoints);
    this.group.add(this.scatterHeartPoints);
  }

  setAge(age) {
    const cleanAge = sanitizeAgeText(age);
    if (cleanAge === this.ageText) return;
    this.ageText = cleanAge;
    if (this.geometry.getAttribute('position')) {
      this.rebuild(this._lastQualityScale, this._lastSizeBoost);
    }
  }

  rebuild(qualityScale, sizeBoost = 1.14) {
    this._lastQualityScale = qualityScale;
    this._lastSizeBoost = sizeBoost;
    const rng = new RNG(2026);
    const extra = new RNG(8202026);
    const positions = [];
    const scatterPositions = [];
    const colorSpecs = [];
    const sizes = [];
    const phases = [];
    const kinds = [];
    const speeds = [];

    const n = (base) => Math.max(1, Math.round(base * qualityScale));

    const makeScatter = (tx, ty, tz, kind, rGen) => {
      if (kind === 4 || kind === 5 || kind === 12) {
        return [tx, ty, tz];
      }
      const angle = Math.atan2(tz, tx) + rGen.normal(0, 0.65) + ty * 0.22;
      const baseR =
        kind === 0 || kind === 13 || kind === 14
          ? rGen.between(6.5, 19.5)
          : rGen.between(3.2, 13.8);
      const phi = rGen.between(-0.68, 0.78);
      const sy = 4.6 + Math.sin(phi) * baseR * 0.68 + rGen.normal(0, 0.45);
      const horiz = Math.cos(phi) * baseR;
      return [horiz * Math.cos(angle), sy, horiz * Math.sin(angle)];
    };

    const add = (x, y, z, role, gain, blend, size, kind, speed = 0, rGen = rng) => {
      positions.push(x, y, z);
      const [sx, sy, sz] = makeScatter(x, y, z, kind, rGen);
      scatterPositions.push(sx, sy, sz);
      colorSpecs.push(role, gain, blend);
      sizes.push(size);
      phases.push(rGen.between(0, TAU));
      kinds.push(kind);
      speeds.push(speed);
    };

    // 1. 沙漏底盘柔和星尘垫 (kind 17，去除刺眼实线同心亮环)
    for (let i = 0; i < n(5500); i++) {
      const r = 3.99 * Math.sqrt(rng.rand());
      const a = rng.between(0, TAU);
      const y = rng.between(0.10, 0.22);
      const rimGlow = smooth((r - 3.02) / 0.97);
      const gain = rng.between(0.26, 0.58) * (0.62 + 0.38 * rimGlow);
      add(r * Math.cos(a), y, r * Math.sin(a), 0, gain, rimGlow * 0.48, rng.between(0.042, 0.084), 17);
    }

    // 2. 广阔星河地面星尘地毯（参考 003-圣诞树 的 12 道波纹环 + 满盘星尘 + 4 条螺旋臂）
    const rings = [2.4, 3.2, 4.1, 5.1, 6.2, 7.4, 8.7, 10.1, 11.6, 13.2, 14.9, 16.6];
    const ringWeight = rings.map((r) => Math.pow(r, 0.8));
    const ringSum = ringWeight.reduce((a, b) => a + b, 0);
    const pickRing = () => {
      let r = rng.rand() * ringSum;
      for (let i = 0; i < rings.length; i++) {
        r -= ringWeight[i];
        if (r <= 0) return i;
      }
      return rings.length - 1;
    };

    const pickGalaxyRole = (r, a, gen) => {
      const phase = (((a * 2.0 + r * 0.55) % TAU) + TAU) % TAU / TAU;
      if (gen.rand() < 0.10) return 4;
      if (phase < 0.25) return gen.rand() < 0.78 ? 0 : 4;
      if (phase < 0.50) return gen.rand() < 0.78 ? 2 : 1;
      if (phase < 0.75) return gen.rand() < 0.78 ? 1 : 2;
      return gen.rand() < 0.78 ? 3 : 2;
    };

    for (let i = 0; i < n(52000); i++) {
      const base = rings[pickRing()];
      const a = rng.between(0, TAU);
      let r =
        base +
        0.075 * Math.sin(3 * a + base * 0.8) +
        0.04 * Math.sin(7 * a - base) +
        rng.normal(0, 0.12 + base * 0.018);
      const edge = smooth((r - 10.5) / 6.5);
      const role = pickGalaxyRole(r, a, rng);
      const gain = r < 5.5
        ? rng.between(0.64, 1.14)
        : (r < 10.5 ? rng.between(0.42, 0.86) : rng.between(0.20, 0.48) * (1 - edge));
      r += 0.10 * Math.pow(Math.max(0, r - 10), 2);
      add(r * Math.cos(a), rng.normal(0.02, 0.045), r * Math.sin(a), role, gain, 0.24, rng.between(0.044, 0.092), 0);
    }

    for (let i = 0; i < n(36000); i++) {
      let r = Math.sqrt(rng.between(4, 16.6 * 16.6));
      const a = rng.between(0, TAU);
      const edge = smooth((r - 10.5) / 6.5);
      const tRing = clamp((r - 2.4) / 14.2, 0, 1);
      const role = pickGalaxyRole(r, a, rng);
      const gain = rng.between(0.32, 0.76) * (1.24 - 0.72 * tRing) * (1 - edge * 0.58);
      r += 0.10 * Math.pow(Math.max(0, r - 10), 2);
      add(r * Math.cos(a), rng.normal(0.01, 0.05), r * Math.sin(a), role, gain, 0.18, rng.between(0.042, 0.090), 0);
    }

    for (let i = 0; i < n(16000); i++) {
      const arm = rng.int(4);
      let r = rng.between(2.8, 16.0);
      const a = (arm * Math.PI) / 2 + r * 0.33 + rng.normal(0, 0.11);
      const tRing = clamp((r - 2.4) / 14.2, 0, 1);
      const f = rng.between(0.38, 0.92) * (1.20 - 0.68 * tRing) * (1 - smooth((r - 10.5) / 6.5) * 0.58);
      r += 0.10 * Math.pow(Math.max(0, r - 10), 2);
      const role = arm === 0
        ? (rng.rand() < 0.78 ? 0 : 4)
        : (arm === 1
          ? (rng.rand() < 0.78 ? 2 : 4)
          : (arm === 2
            ? (rng.rand() < 0.78 ? 1 : 0)
            : (rng.rand() < 0.78 ? 3 : 2)));
      add(r * Math.cos(a), rng.normal(0.04, 0.035), r * Math.sin(a), role, f, 0.20, rng.between(0.046, 0.095), 0);
    }

    for (let i = 0; i < n(2800); i++) {
      let r = Math.sqrt(rng.between(3.2 * 3.2, 16.2 * 16.2));
      const a = rng.between(0, TAU);
      const fade = 1 - smooth((r - 10.0) / 6.2);
      r += 0.10 * Math.pow(Math.max(0, r - 10), 2);
      const role = rng.pick([0, 2, 4, 1, 3]);
      add(r * Math.cos(a), rng.between(0.03, 0.12), r * Math.sin(a), role, 0.76 * fade, 0.2, rng.between(0.085, 0.175), 7);
    }

    for (let i = 0; i < n(3600); i++) {
      const r = Math.sqrt(extra.between(4.5 * 4.5, 16.5 * 16.5));
      const a = extra.between(0, TAU);
      const gain = extra.between(0.26, 0.62) * (1 - smooth((r - 9.8) / 6.5));
      const role = extra.pick([0, 2, 4, 1, 3]);
      add(r * Math.cos(a), extra.between(0.025, 0.10), r * Math.sin(a), role, gain, 0.2, extra.between(0.085, 0.165), 13, 0, extra);
    }

    for (let i = 0; i < n(1600); i++) {
      const r = Math.sqrt(extra.between(6.0 * 6.0, 20.5 * 20.5));
      const a = extra.between(0, TAU);
      const y = -Math.log(Math.max(1e-7, extra.rand())) + 0.08;
      const fade = (1 - smooth((r - 10) / 11)) * Math.exp(-y * 0.18);
      const role = extra.pick([0, 2, 4, 1, 3]);
      add(r * Math.cos(a), y, r * Math.sin(a), role, fade * extra.between(0.22, 0.52), 0.15, extra.between(0.075, 0.155), 14, extra.between(0.2, 0.65), extra);
    }

    // 3. 3D 宇宙时间沙漏精雕顶底端盖 + 三阶金丝边 + 放射刻线 + 双层星盘罗盘花 + 菱纹束腰金箍 + 8道纬线金环 + 双副环旋车立柱 (kind 19)
    const addCapPlate = (y0, y1, count, isTop) => {
      const discN = Math.round(n(count) * 0.36);
      const rimN = Math.max(40, n(count) - discN);
      for (let i = 0; i < discN; i++) {
        const r = 3.81 * Math.sqrt(rng.rand());
        const a = rng.between(0, TAU);
        const y = isTop ? lerpOr(y0, y1, rng.rand()) : lerpOr(y0, y1, Math.pow(rng.rand(), 0.75));
        const rimMix = smooth((r - 2.95) / 0.86);
        add(r * Math.cos(a), y, r * Math.sin(a), 0, rng.between(0.46, 0.94) * (0.65 + 0.56 * rimMix), rimMix, rng.between(0.028, 0.056), 19);
      }
      const rimBands = [
        [3.87, 0.0, 0.48],
        [3.65, isTop ? -0.04 : 0.04, 0.78],
        [3.31, isTop ? -0.072 : 0.072, 1.0],
      ];
      for (let i = 0; i < rimN; i++) {
        const a = rng.between(0, TAU);
        const bandPick = rng.rand();
        const band = bandPick < rimBands[0][2] ? rimBands[0] : (bandPick < rimBands[1][2] ? rimBands[1] : rimBands[2]);
        const r = band[0] + rng.normal(0, 0.007);
        const y = lerpOr(y0, y1, rng.rand()) + band[1];
        const bevel = Math.abs(Math.sin(((y - y0) / Math.max(0.01, y1 - y0)) * Math.PI));
        add(r * Math.cos(a), y, r * Math.sin(a), 0, rng.between(0.76, 1.30) * (0.74 + 0.34 * bevel), 0.60 + 0.36 * bevel, rng.between(0.026, 0.054), 19);
      }
      // 16 条端盖放射雕花刻线
      for (let s = 0; s < 16; s++) {
        const sa = (s / 16) * TAU;
        const spokeY = isTop ? y1 - 0.02 : y0 + 0.02;
        for (let i = 0; i < n(110); i++) {
          const r = rng.between(0.42, 3.78);
          const a = sa + rng.normal(0, 0.006);
          add(r * Math.cos(a), spokeY + rng.normal(0, 0.008), r * Math.sin(a), 4, rng.between(0.72, 1.18), 0.88, rng.between(0.026, 0.052), 19);
        }
      }
      // 外圈星盘表盘细环与 12 处罗马时辰刻度
      const dialY = isTop ? y1 - 0.015 : y0 + 0.015;
      for (let i = 0; i < n(900); i++) {
        const a = rng.between(0, TAU);
        const r = 2.45 + rng.normal(0, 0.007);
        add(r * Math.cos(a), dialY + rng.normal(0, 0.006), r * Math.sin(a), 4, rng.between(0.74, 1.18), 0.88, rng.between(0.024, 0.048), 19);
      }
      for (let h = 0; h < 12; h++) {
        const ha = (h / 12) * TAU;
        for (let i = 0; i < n(40); i++) {
          const r = rng.between(2.23, 2.65);
          add(r * Math.cos(ha + rng.normal(0, 0.005)), dialY + rng.normal(0, 0.006), r * Math.sin(ha + rng.normal(0, 0.005)), 4, rng.between(0.84, 1.28), 0.94, rng.between(0.026, 0.050), 19);
        }
      }
      // 内圈表盘细环与 8 芒星罗盘纹章
      for (let i = 0; i < n(550); i++) {
        const a = rng.between(0, TAU);
        const r = 1.48 + rng.normal(0, 0.006);
        add(r * Math.cos(a), dialY + rng.normal(0, 0.006), r * Math.sin(a), 4, rng.between(0.76, 1.22), 0.90, rng.between(0.024, 0.046), 19);
      }
      for (let s = 0; s < 8; s++) {
        const sa = (s / 8) * TAU;
        for (let i = 0; i < n(45); i++) {
          const r = rng.between(0.28, 1.42);
          add(r * Math.cos(sa + rng.normal(0, 0.005)), dialY + rng.normal(0, 0.006), r * Math.sin(sa + rng.normal(0, 0.005)), 4, rng.between(0.86, 1.32), 0.95, rng.between(0.024, 0.048), 19);
        }
      }
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * TAU;
        add(3.87 * Math.cos(a), (y0 + y1) * 0.5, 3.87 * Math.sin(a), 4, 1.24, 0.90, rng.between(0.046, 0.068), 11, rng.between(0.2, 0.8));
      }
    };
    const lerpOr = (a, b, t) => a + (b - a) * t;
    addCapPlate(HG_BASE_Y, 0.64, 17500, false);
    addCapPlate(9.03, HG_TOP_Y, 17500, true);

    // 双棱束腰精雕金箍 + 交叉菱格花丝 + 16 颗微光腰珠
    for (let i = 0; i < n(2600); i++) {
      const a = rng.between(0, TAU);
      const band = rng.rand();
      const y = band < 0.25 ? 4.71 + rng.normal(0, 0.005)
        : (band < 0.50 ? 4.97 + rng.normal(0, 0.005) : rng.between(4.71, 4.97));
      const ridge = band < 0.50 ? 0.054 : 0.038;
      const r = hourglassRadius(y) + ridge + rng.normal(0, 0.005);
      add(r * Math.cos(a), y, r * Math.sin(a), band < 0.50 ? 4 : 0, rng.between(0.84, 1.34), 0.90, rng.between(0.026, 0.052), 19);
    }
    for (let i = 0; i < n(900); i++) {
      const a = rng.between(0, TAU);
      const sign = i % 2 === 0 ? 1 : -1;
      const y = HG_WAIST_Y + sign * 0.11 * Math.sin(a * 8.0) + rng.normal(0, 0.004);
      const r = hourglassRadius(y) + 0.050 + rng.normal(0, 0.004);
      add(r * Math.cos(a), y, r * Math.sin(a), 4, rng.between(0.88, 1.32), 0.94, rng.between(0.024, 0.046), 19);
    }
    const waistPearlR = hourglassRadius(HG_WAIST_Y) + 0.062;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      add(waistPearlR * Math.cos(a), HG_WAIST_Y, waistPearlR * Math.sin(a), 4, 1.20, 0.90, rng.between(0.042, 0.060), 11, rng.between(0.2, 0.8));
    }
    // 8 道纤细纬线金丝环
    for (const ringY of [0.70, 1.91, 3.20, 3.96, 5.72, 6.48, 7.77, 8.98]) {
      const ringR = hourglassRadius(ringY) + 0.015;
      for (let i = 0; i < n(720); i++) {
        const a = rng.between(0, TAU);
        const r = ringR + rng.normal(0, 0.005);
        const y = ringY + rng.normal(0, 0.005);
        add(r * Math.cos(a), y, r * Math.sin(a), 0, rng.between(0.76, 1.24), 0.86, rng.between(0.026, 0.052), 19);
      }
    }
    // 4 根密集旋车鎏金立柱（7 道饰环 + 束腰双副细环）
    for (let k = 0; k < 4; k++) {
      const pa = Math.PI / 4 + (k * Math.PI) / 2;
      const px = 3.65 * Math.cos(pa);
      const pz = 3.65 * Math.sin(pa);
      for (let i = 0; i < n(1350); i++) {
        const y = rng.between(0.60, 9.09);
        const flute = 0.040 + 0.009 * Math.cos(y * 6.8);
        const localA = rng.between(0, TAU);
        const rr = Math.sqrt(rng.rand()) * flute;
        add(px + rr * Math.cos(localA), y, pz + rr * Math.sin(localA), 0, rng.between(0.72, 1.22), 0.78, rng.between(0.026, 0.052), 19);
      }
      for (const fy of [0.74, 2.11, 3.47, 4.84, 6.21, 7.57, 8.93]) {
        for (let j = 0; j < n(140); j++) {
          const fa = rng.between(0, TAU);
          const fr = 0.088 + rng.normal(0, 0.005);
          add(px + fr * Math.cos(fa), fy + rng.normal(0, 0.011), pz + fr * Math.sin(fa), 4, rng.between(0.88, 1.34), 0.94, rng.between(0.026, 0.050), 19);
        }
      }
      for (const fy of [4.66, 5.02]) {
        for (let j = 0; j < n(70); j++) {
          const fa = rng.between(0, TAU);
          const fr = 0.072 + rng.normal(0, 0.004);
          add(px + fr * Math.cos(fa), fy + rng.normal(0, 0.008), pz + fr * Math.sin(fa), 4, rng.between(0.84, 1.28), 0.92, rng.between(0.024, 0.046), 19);
        }
      }
    }

    // 4. 晶莹双层琉璃沙漏外壁 + 喉部内壁焦散层 + 24 条经线 + 2 道反向螺旋折射细丝 (kind 1 / kind 2)
    const glassCount = n(70000);
    for (let i = 0; i < glassCount; i++) {
      const u = rng.rand() * 2 - 1;
      const curved = Math.sign(u) * Math.pow(Math.abs(u), 0.82);
      const y = HG_WAIST_Y + curved * 4.22;
      const r = hourglassRadius(y) + rng.normal(0, 0.0065);
      const a = rng.between(0, TAU);
      const waistGlow = 1.0 - smooth(Math.abs(y - HG_WAIST_Y) / 1.60);
      const rimGlow = smooth((Math.abs(y - HG_WAIST_Y) - 2.90) / 1.35);
      const role = y > HG_WAIST_Y ? rng.pick([2, 1, 4, 3]) : rng.pick([0, 4, 2, 1, 3]);
      const gain = rng.between(0.42, 0.90) * (0.76 + 0.56 * waistGlow + 0.34 * rimGlow);
      add(r * Math.cos(a), y, r * Math.sin(a), role, gain, 0.34 + 0.52 * waistGlow, rng.between(0.028, 0.058), 1);
    }
    // 束腰内层双壁水晶焦散折射壁
    const innerGlassN = n(3200);
    for (let i = 0; i < innerGlassN; i++) {
      const y = rng.between(3.70, 5.98);
      const r = Math.max(0.24, hourglassRadius(y) - 0.055) + rng.normal(0, 0.005);
      const a = rng.between(0, TAU);
      const waistGlow = 1.0 - smooth(Math.abs(y - HG_WAIST_Y) / 1.15);
      const role = y > HG_WAIST_Y ? rng.pick([2, 4]) : rng.pick([0, 4]);
      add(r * Math.cos(a), y, r * Math.sin(a), role, rng.between(0.56, 1.04) * (0.65 + 0.45 * waistGlow), 0.72 + 0.24 * waistGlow, rng.between(0.024, 0.048), 1);
    }
    // 24 条竖向超细玻璃高光经线（立体折射感）
    const ribPts = Math.max(40, n(540));
    for (let k = 0; k < 24; k++) {
      const aBase = (k / 24) * TAU;
      for (let i = 0; i < ribPts; i++) {
        const y = rng.between(0.63, 9.05);
        const r = hourglassRadius(y) + rng.normal(0, 0.005);
        const a = aBase + rng.normal(0, 0.005);
        const role = k % 6 === 0 ? 4 : (k % 3 === 0 ? 3 : (y > HG_WAIST_Y ? 2 : 0));
        add(r * Math.cos(a), y, r * Math.sin(a), role, rng.between(0.76, 1.26), 0.82, rng.between(0.028, 0.056), 2);
      }
    }
    // 2 道反向缠绕的纤细螺旋琉璃折射光丝
    const helixN = n(1800);
    for (const dir of [-1, 1]) {
      for (let i = 0; i < helixN; i++) {
        const t = i / Math.max(1, helixN - 1);
        const y = lerpOr(0.68, 9.00, t) + rng.normal(0, 0.007);
        const r = hourglassRadius(y) + 0.004 + rng.normal(0, 0.004);
        const a = dir * t * TAU * 1.25 + (dir > 0 ? 0 : Math.PI * 0.5) + rng.normal(0, 0.005);
        const role = dir > 0 ? (y > HG_WAIST_Y ? 4 : 0) : (y > HG_WAIST_Y ? 2 : 3);
        add(r * Math.cos(a), y, r * Math.sin(a), role, rng.between(0.72, 1.18), 0.78, rng.between(0.026, 0.052), 2);
      }
    }

    // 5. 上腔螺旋漩涡星尘流沙池（凹面漏斗形 + 外沿弯月光环 + 涡心亮眼） (kind 3)
    const upperSandN = n(26000);
    for (let i = 0; i < upperSandN; i++) {
      const y = rng.between(5.00, 6.86);
      const maxR = hourglassRadius(y) * 0.90;
      const rNorm = Math.sqrt(rng.rand());
      const r = maxR * rNorm;
      const a = rng.between(0, TAU);
      const surfaceY = 5.95 + 0.83 * Math.pow(rNorm, 1.35) + 0.026 * Math.sin(rNorm * 24.0 - a * 2.0);
      if (y > surfaceY) {
        const py = Math.max(5.00, surfaceY - rng.between(0.0, 0.20));
        const pr = Math.min(r, hourglassRadius(py) * 0.90);
        const meniscus = rNorm > 0.88 ? 0.22 : 0.0;
        const vortex = rNorm < 0.22 ? 0.26 : 0.0;
        add(pr * Math.cos(a), py, pr * Math.sin(a), vortex > 0 ? 4 : rng.pick([2, 1, 4]), rng.between(0.84, 1.34) + meniscus + vortex, Math.min(1, 0.74 + meniscus + vortex * 0.6), rng.between(0.028, 0.058), 3);
      } else {
        add(r * Math.cos(a), y, r * Math.sin(a), rng.pick([2, 1, 3, 4]), rng.between(0.40, 0.82), 0.28, rng.between(0.028, 0.056), 3);
      }
    }

    // 6. 下腔雕纹金色堆积沙丘（层理流沙 + 放射棱脊 + 峰顶柔光） (kind 18)
    const lowerSandN = n(34000);
    for (let i = 0; i < lowerSandN; i++) {
      const rNorm = Math.sqrt(rng.rand());
      const a = rng.between(0, TAU);
      const coneTop = 2.88 - 1.28 * Math.pow(rNorm, 1.2) + 0.030 * Math.sin(a * 12.0) * rNorm * (1 - rNorm);
      const y = rng.rand() < 0.36
        ? coneTop - rng.between(0.0, 0.18)
        : rng.between(0.64, coneTop);
      const maxR = hourglassRadius(y) * 0.91;
      const r = maxR * rNorm;
      const isSurface = coneTop - y < 0.20;
      const strata = 0.08 * Math.sin(y * 18.0 + rNorm * 4.0);
      const apexSheen = isSurface && rNorm < 0.24 ? 0.24 : 0.0;
      const rimSettle = isSurface && rNorm > 0.88 ? 0.18 : 0.0;
      const gain = (isSurface ? rng.between(0.86, 1.34) + apexSheen + rimSettle : rng.between(0.46, 0.90)) + strata;
      const blend = isSurface ? Math.min(1, rng.between(0.58, 0.98) + apexSheen * 0.5) : rng.between(0.12, 0.50);
      add(r * Math.cos(a), Math.max(0.64, y), r * Math.sin(a), apexSheen > 0 ? 4 : 0, Math.max(0.2, gain), blend, rng.between(0.028, 0.058), 18);
    }

    // 7. 沙漏腰部倾泻而下的动态金沙细流 (kind 16)
    const streamN = n(6600);
    for (let i = 0; i < streamN; i++) {
      const u = rng.rand();
      const y = lerpOr(2.80, 5.44, u);
      const r = rng.between(0.020, 0.088);
      const a = rng.between(0, TAU);
      add(r * Math.cos(a), y, r * Math.sin(a), u, rng.between(0.88, 1.44), rng.between(0.28, 0.96), rng.between(0.028, 0.058), 16);
    }

    // 8. 沙漏双年份 3D 粒子雕塑：下腔新岁 (2027) + 上腔旧岁 (2026) (kind 15，始终朝向屏幕前方)
    const addYearParticles = (text, opts, role, baseCount) => {
      const { segments, totalLen } = buildAgeSegments(text, opts);
      if (!text || segments.length === 0) return;
      const count = n(baseCount);
      for (let i = 0; i < count; i++) {
        const targetLen = rng.rand() * totalLen;
        let lo = 0;
        let hi = segments.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (segments[mid].acc < targetLen) lo = mid + 1;
          else hi = mid;
        }
        const seg = segments[lo];
        const prevAcc = lo > 0 ? segments[lo - 1].acc : 0;
        const u = clamp((targetLen - prevAcc) / Math.max(1e-5, seg.acc - prevAcc), 0, 1);
        const cx = seg.x0 + (seg.x1 - seg.x0) * u;
        const cy = seg.y0 + (seg.y1 - seg.y0) * u;
        const angle = rng.between(0, TAU);
        const thickness = opts.thickness ?? 0.064;
        const radial = Math.sqrt(rng.rand()) * thickness;
        const x = cx + radial * Math.cos(angle);
        const y = cy + radial * Math.sin(angle);
        const z = opts.zCenter + rng.between(-0.06, 0.06);
        const rim = radial / thickness;
        add(x, y, z, role, rng.between(0.72, 1.12), 1 - rim, rng.between(0.038, 0.076), 15);
      }
    };
    const yearNum = Number(this.ageText);
    const prevYear = this.ageText && Number.isFinite(yearNum) && yearNum > 1 ? String(yearNum - 1) : '';
    addYearParticles(prevYear, { baseY: 7.56, zCenter: 0.36, digitH: 1.15, digitW: 0.58, gap: 0.14, thickness: 0.062 }, 2, 12000);
    addYearParticles(this.ageText, { baseY: 1.67, zCenter: 0.56, digitH: 1.28, digitW: 0.64, gap: 0.16, thickness: 0.066 }, 4, 18500);

    // 9. 沙漏腰部与顶盖柔和星芒 (kind 10，弱化过亮十字耀斑)
    for (let i = 0; i < n(65); i++) {
      const a = rng.between(0, TAU);
      const y = rng.between(0.72, 9.51);
      const r = hourglassRadius(y) + rng.between(0.10, 0.85);
      add(r * Math.cos(a), y, r * Math.sin(a), rng.pick([0, 1, 2, 4]), 0.85, 0.36, rng.between(0.16, 0.30), 10, rng.between(0.2, 1.3));
    }

    for (let i = 0; i < n(40); i++) {
      const r = rng.between(5.4, 15.0);
      const a = rng.between(0, TAU);
      const role = rng.pick([4, 0, 1, 3]);
      add(r * Math.cos(a), rng.between(0.05, 0.18), r * Math.sin(a), role, 0.78, 0.2, rng.between(0.15, 0.28), 10, rng.between(0.2, 1.2));
    }

    // 7. 遥远背景星辰 (kind 4)
    for (let i = 0; i < n(14000); i++) {
      const role = rng.pick([0, 2, 1, 3, 4]);
      add(
        rng.between(-45, 45),
        rng.between(-7, 33),
        rng.between(-45, 45),
        role,
        rng.between(0.45, 1.15),
        0.15,
        rng.between(0.09, 0.216),
        4
      );
    }

    // 8. 飘落星尘 (kind 5，移除大面积柔焦光斑杂光)
    for (let i = 0; i < n(3200); i++) {
      const role = rng.pick([0, 2, 1, 3, 4]);
      add(
        rng.between(-18, 18),
        rng.between(-4, 27),
        rng.between(-18, 18),
        role,
        rng.between(0.68, 1.25),
        0.2,
        rng.between(0.1125, 0.275),
        5,
        rng.between(0.45, 1.15)
      );
    }

    this.particleCount = positions.length / 3 + 1;
    this.uniforms.u_densityNormalizer.value = clamp(Math.pow(0.75 / qualityScale, 0.55), 0.75, 2.15);
    this.uniforms.u_sizeBoost.value = sizeBoost;

    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aScatterPos', new THREE.Float32BufferAttribute(scatterPositions, 3));
    this.geometry.setAttribute('aColorSpec', new THREE.Float32BufferAttribute(colorSpecs, 3));
    this.geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    this.geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
    this.geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
    this.geometry.computeBoundingSphere();

    return this.particleCount;
  }

  triggerPulse(worldPos) {
    this.uniforms.u_pulseOrigin.value.copy(worldPos);
    this.uniforms.u_pulseAge.value = 0;
    this.uniforms.u_pulseStrength.value = 1.0;
  }

  prepareCountdown() {
    this.uniforms.u_digits.value ??= createDigitTexture();
  }

  setTreeVisible(visible) {
    this.uniforms.u_treeVisible.value = visible;
    this.starPoints.visible = visible;
    this.starDepthPoints.visible = visible;
    this.hourglassDepthMesh.visible = Boolean(visible)
      && this.uniforms.u_scatter.value < 0.18
      && this.uniforms.u_intro.value > 0.35;
    this.scatterOrnamentsUniforms.u_treeVisible.value = visible;
    this.scatterOrnamentsPoints.visible = Boolean(visible)
      && this.uniforms.u_scatter.value > 0.10
      && this.uniforms.u_intro.value > 0.70;
    this.scatterHeartUniforms.u_treeVisible.value = visible;
    this.scatterHeartPoints.visible = Boolean(visible)
      && this.uniforms.u_scatter.value > 0.08
      && this.uniforms.u_intro.value > 0.70;
    this.scatterHeartDepthMesh.visible = Boolean(visible)
      && this.uniforms.u_scatter.value > 0.18
      && this.uniforms.u_intro.value > 0.70;
  }

  _syncScatterHeartDepth(elapsed, scatterFactor, introProgress) {
    const visible = Boolean(this.uniforms.u_treeVisible.value)
      && scatterFactor > 0.18
      && introProgress > 0.70;
    this.scatterHeartDepthMesh.visible = visible;
    if (!visible) return;
    const reveal = smooth((scatterFactor - 0.18) / 0.70) * smooth((introProgress - 0.68) / 0.26);
    const scaleIn = 0.45 + 0.55 * reveal;
    const bob = Math.sin(elapsed * 0.95) * 0.12;
    const beat = 1.0 + 0.020 * Math.sin(elapsed * 2.05) + 0.008 * Math.sin(elapsed * 4.10 + 0.55);
    const spin = Math.sin(elapsed * 0.55) * 0.24 + (1.0 - reveal) * 0.85;
    this.scatterHeartDepthMesh.position.set(0, 4.65 + bob, 0);
    this.scatterHeartDepthMesh.rotation.set(0, spin, 0);
    this.scatterHeartDepthMesh.scale.setScalar(scaleIn * beat);
    this.scatterHeartDepthMesh.updateMatrixWorld();
  }

  update(dt, elapsed, pixelScale, scatterFactor, introProgress = 1, countdown = -1, countdownRestore = 0, yearProgress = -1, focusDim = 0) {
    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_pixelScale.value = pixelScale;
    this.uniforms.u_scatter.value = scatterFactor;
    this.uniforms.u_intro.value = introProgress;
    this.uniforms.u_countdown.value = countdown;
    this.uniforms.u_countdownRestore.value = countdownRestore;
    this.uniforms.u_yearProgress.value = yearProgress;
    this.hourglassDepthMesh.visible = Boolean(this.uniforms.u_treeVisible.value)
      && scatterFactor < 0.18
      && introProgress > 0.35;
    this.scatterOrnamentsPoints.visible = Boolean(this.uniforms.u_treeVisible.value)
      && scatterFactor > 0.10
      && introProgress > 0.70;
    this.scatterHeartPoints.visible = Boolean(this.uniforms.u_treeVisible.value)
      && scatterFactor > 0.08
      && introProgress > 0.70;
    this._syncScatterHeartDepth(elapsed, scatterFactor, introProgress);

    this.starUniforms.u_time.value = elapsed;
    this.starUniforms.u_pixelScale.value = pixelScale;
    this.starUniforms.u_scatter.value = scatterFactor;
    this.starUniforms.u_intro.value = introProgress;
    this.starUniforms.u_countdownVisibility.value = 1 - smooth(countdown / 0.58) *
      (1 - smooth(scatterFactor)) * (1 - countdownRestore);

    this.bigSnowUniforms.u_time.value = elapsed;
    this.bigSnowUniforms.u_pixelScale.value = pixelScale;
    this.bigSnowUniforms.u_intro.value = introProgress;

    this.scatterOrnamentsUniforms.u_time.value = elapsed;
    this.scatterOrnamentsUniforms.u_pixelScale.value = pixelScale;
    this.scatterOrnamentsUniforms.u_scatter.value = scatterFactor;
    this.scatterOrnamentsUniforms.u_intro.value = introProgress;

    this.scatterHeartUniforms.u_time.value = elapsed;
    this.scatterHeartUniforms.u_pixelScale.value = pixelScale;
    this.scatterHeartUniforms.u_scatter.value = scatterFactor;
    this.scatterHeartUniforms.u_intro.value = introProgress;
    const dimK = 1 - Math.exp(-Math.max(dt, 0) * 7);
    this.scatterHeartUniforms.u_focusDim.value += (focusDim - this.scatterHeartUniforms.u_focusDim.value) * dimK;

    if (this.uniforms.u_pulseStrength.value > 0.001) {
      this.uniforms.u_pulseAge.value += dt;
      if (this.uniforms.u_pulseAge.value > 3.2) {
        this.uniforms.u_pulseStrength.value = 0;
      }
    }
  }

  setLerpedTheme(paletteVectors, starBody, starCore, skyGlow, ageColor) {
    for (let i = 0; i < 5; i++) {
      this.uniforms.u_palette.value[i].copy(paletteVectors[i]);
    }
    if (ageColor) {
      this.uniforms.u_ageColor.value.copy(ageColor);
    }
    if (skyGlow) {
      this.uniforms.u_skyAtmo.value.copy(skyGlow);
    }
    this.uniforms.u_starBody.value.copy(starBody);
    this.uniforms.u_starCore.value.copy(starCore);
    this.starUniforms.u_starBody.value.copy(starBody);
    this.starUniforms.u_starCore.value.copy(starCore);

    const p2 = paletteVectors[2];
    const tintMax = Math.max(1, p2.x, p2.y, p2.z);
    this.bigSnowUniforms.u_tint.value.set(p2.x / tintMax, p2.y / tintMax, p2.z / tintMax);
    this.scatterHeartUniforms.u_accent.value.set(p2.x / tintMax, p2.y / tintMax, p2.z / tintMax);
  }

  starBodyDepthAtNDC(camera, ndcX, ndcY, width, height, hardwarePointLimit) {
    const u = this.starUniforms;
    const reveal = smooth((u.u_intro.value - 0.70) / 0.22) * u.u_countdownVisibility.value;
    if (reveal <= 0.001) return Infinity;

    const star = this._starHitPoint.fromBufferAttribute(this.starGeometry.getAttribute('position'), 0);
    star.y = THREE.MathUtils.lerp(star.y, STAR_SCATTER_HEIGHT, smooth(u.u_scatter.value));
    camera.updateMatrixWorld();
    this.starPoints.localToWorld(star).applyMatrix4(camera.matrixWorldInverse);
    const depth = -star.z;
    if (depth < camera.near || depth > camera.far) return Infinity;

    star.applyMatrix4(camera.projectionMatrix);
    const pop = reveal * (1 + 0.34 * Math.sin(Math.PI * reveal));
    const szScale = THREE.MathUtils.lerp(1.18, 1.62, smooth(u.u_scatter.value));
    const pointSize = clamp(szScale * STAR_UV_SCALE * u.u_pixelScale.value * pop / Math.max(depth, 0.1),
      2, Math.min(STAR_PIXEL_LIMIT, hardwarePointLimit));
    const units = STAR_UV_SCALE / (pointSize * STAR_OUTLINE_SCALE);
    const x = (ndcX - star.x) * width * units;
    const y = (ndcY - star.y) * height * units;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return Infinity;

    // 与深度着色器共用星形顶点，星芒范围内仍可命中后方照片。
    let inside = false;
    for (let i = 0; i < STAR_OUTLINE.length; i++) {
      const [ax, ay] = STAR_OUTLINE[i];
      const [bx, by] = STAR_OUTLINE[(i + 1) % STAR_OUTLINE.length];
      if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
    }
    return inside ? depth : Infinity;
  }

  hourglassDepthAtNDC(camera, ndcX, ndcY) {
    if (!this.hourglassDepthMesh?.visible || !camera) return Infinity;
    camera.updateMatrixWorld();
    this._hourglassRaycaster.setFromCamera(this._hourglassNdc.set(ndcX, ndcY), camera);
    const hits = this._hourglassRaycaster.intersectObject(this.hourglassDepthMesh, false);
    if (!hits.length) return Infinity;
    const depth = -this._hourglassHitVec.copy(hits[0].point).applyMatrix4(camera.matrixWorldInverse).z;
    return depth > camera.near && depth < camera.far ? depth : Infinity;
  }

  scatterHeartDepthAtNDC(camera, ndcX, ndcY) {
    if (!this.scatterHeartDepthMesh?.visible || !camera) return Infinity;
    camera.updateMatrixWorld();
    this.scatterHeartDepthMesh.updateMatrixWorld();
    this._hourglassRaycaster.setFromCamera(this._hourglassNdc.set(ndcX, ndcY), camera);
    const hits = this._hourglassRaycaster.intersectObject(this.scatterHeartDepthMesh, false);
    if (!hits.length) return Infinity;
    const depth = -this._hourglassHitVec.copy(hits[0].point).applyMatrix4(camera.matrixWorldInverse).z;
    return depth > camera.near && depth < camera.far ? depth : Infinity;
  }

  dispose() {
    this.uniforms.u_digits.value?.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.starGeometry.dispose();
    this.starMaterial.dispose();
    this.starDepthPoints.material.dispose();
    this.hourglassDepthGeometry.dispose();
    this.hourglassDepthMaterial.dispose();
    this.bigSnowGeometry.dispose();
    this.bigSnowMaterial.dispose();
    this.scatterOrnamentsGeometry.dispose();
    this.scatterOrnamentsMaterial.dispose();
    this.scatterHeartGeometry.dispose();
    this.scatterHeartMaterial.dispose();
    this.scatterHeartDepthGeometry.dispose();
    this.scatterHeartDepthMaterial.dispose();
  }
}
