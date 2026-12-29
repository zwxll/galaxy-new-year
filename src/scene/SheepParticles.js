import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(e1 - e0, 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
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
}

const STRIDE = 4.4;
const CADENCE = 1.55;
const STANCE = 0.22;
const TOUCHDOWN = [0.34, 0.49, 0, 0.15]; // Fore pair, then hind pair, in mesh order.
const HIP_HEIGHT = 1.07;

const HERO_RAM_SPEC = {
  name: 'hero',
  scale: 1.15,
  phaseOffset: 0.55,
  seed: 20271,
  coreCol: [0.18, 0.04, 0.01],     // Faint smoky ember-ruby shadow core
  midCol: [1.16, 0.59, 0.12],      // Rich molten amber-gold mid-tone
  rimCol: [2.40, 1.59, 0.52],      // Razor-sharp incandescent champagne-gold Fresnel rim
  hornCol: [2.15, 1.32, 0.32],     // Sculpted metallic gold keratin horns
  dustCol: [2.20, 1.63, 0.74],     // Ultra-fine silky gold-sand stardust
  accentCol: [2.95, 2.25, 0.95],   // Living incandescent eye glow & contour highlights
};

export const RAM_SPEED = HERO_RAM_SPEC.scale * STRIDE * CADENCE;
export const RAM_HEIGHT = HERO_RAM_SPEC.scale * HIP_HEIGHT;

// Each planted hoof travels backwards exactly as fast as the road. During
// recovery the sine correction returns the foot with matching touchdown speed.
function updateStride(u, cycle, contacts) {
  const g = TAU * cycle;
  u.u_gaitPhase.value = g;
  u.u_lift.value.set(-0.08 * Math.cos(g - TAU * 0.53), -0.08 * Math.cos(g - TAU * 0.19));
  for (let i = 0; i < 4; i++) {
    const front = i < 2;
    const phase = (cycle - TOUCHDOWN[i] + 1) % 1;
    const flight = Math.max(0, (phase - STANCE) / (1 - STANCE));
    const reach = STRIDE * (STANCE / 2 - phase + flight - Math.sin(TAU * flight) / TAU);
    const z = reach + (front ? 0.08 : -0.08);
    const lift = (front ? 0.66 : 0.56) * Math.sin(Math.PI * flight) ** 2
      + 0.20 * Math.sin(TAU * flight) ** 2;
    const down = HIP_HEIGHT + (front ? u.u_lift.value.x : u.u_lift.value.y) - lift;

    // Two-link inverse kinematics. The carpus and hock bend in opposite directions.
    const a = 0.68, b = 0.65;
    const fold = (front ? 1 : -1) * Math.acos(clamp((down * down + z * z - a * a - b * b) / (2 * a * b), -1, 1));
    const swing = -Math.atan2(z, down) - Math.atan2(b * Math.sin(fold), a + b * Math.cos(fold));
    u.u_legAngles.value[i].set(swing, fold);
    const scale = u.u_scale.value;
    contacts[i].set((i % 2 ? 0.22 : -0.22) * scale,
      u.u_center.value.z + (z - (front ? 0.02 : 1.48)) * scale,
      (1 - smoothstep(0.01, 0.19, lift)) * u.u_alpha.value);
  }
}

// The depth, surface and glitter passes use the same joint transforms.
const RAM_KINEMATICS_GLSL = /* glsl */ `
uniform vec2 u_legAngles[4];
uniform vec2 u_lift;
uniform float u_turn;

vec2 rotYZ(vec2 yz, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(yz.x * c - yz.y * s, yz.x * s + yz.y * c);
}

void applyRamKinematics(
  inout vec3 p,
  inout vec3 nrm,
  vec3 aPivot,
  float aPart,
  float aJoint,
  float g
) {
  int part = int(aPart + 0.5);
  // Follow shoulder and hip loading independently, flexing the back between them.
  float hipWeight = smoothstep(0.02, 1.48, -p.z);
  if (part >= 4) {
    vec2 angles = u_legAngles[part - 4];
    float fold = angles.y * aJoint;
    vec2 knee = vec2(-0.68, aPivot.z);
    p.yz = knee + rotYZ(p.yz - knee, fold);
    p.yz = aPivot.yz + rotYZ(p.yz - aPivot.yz, angles.x);
    nrm.yz = rotYZ(nrm.yz, angles.x + fold);
    hipWeight = part < 6 ? 0.0 : 1.0;
  } else if (part == 1 || part == 2) {
    if (part == 2) {
      float twitch = 0.12 * sin(1.38 * g + sign(aPivot.x)) * aJoint;
      p.yz = aPivot.yz + rotYZ(p.yz - aPivot.yz, twitch);
      nrm.yz = rotYZ(nrm.yz, twitch);
    }
    float w = part == 2 ? 1.0 : aJoint;
    float nod = (0.065 * sin(g - 0.9) + 0.062) * w;
    vec2 neck = vec2(0.32, 0.20);
    p.yz = neck + rotYZ(p.yz - neck, nod);
    nrm.yz = rotYZ(nrm.yz, nod);
    float turn = (u_turn + 0.035 * sin(g * 0.5)) * w;
    p.xz = vec2(0.0, 0.25) + rotYZ(p.xz - vec2(0.0, 0.25), turn);
    nrm.xz = rotYZ(nrm.xz, turn);
    hipWeight *= 1.0 - w;
  } else if (part == 3) {
    float flick = 0.22 * sin(g - aJoint);
    p.yz = aPivot.yz + rotYZ(p.yz - aPivot.yz, flick);
    nrm.yz = rotYZ(nrm.yz, flick);
  }
  p.y += mix(u_lift.x, u_lift.y, hipWeight);
}
`;

// Solid gold fleece and carved horn shaders
const MESH_VS = /* glsl */ `
uniform float u_time;
uniform float u_gaitPhase;
uniform float u_alpha;
uniform float u_scale;
uniform vec3 u_center;
uniform vec3 u_basisX;
uniform vec3 u_basisY;
uniform vec3 u_basisZ;

attribute vec3 aNormal;
attribute vec3 aPivot;
attribute float aPart;
attribute float aJoint;
attribute float aRole;
attribute float aFade;
attribute vec2 aUv;

out vec3 v_skin;
out vec3 v_worldPos;
out vec3 v_worldNrm;
out vec2 v_uv;
out float v_role;
out float v_fade;

${RAM_KINEMATICS_GLSL}

void main() {
  if (u_alpha <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 p = position;
  vec3 nrm = aNormal;
  applyRamKinematics(p, nrm, aPivot, aPart, aJoint, u_gaitPhase);

  vec3 worldPos = u_center + (u_basisX * p.x + u_basisY * p.y + u_basisZ * p.z) * u_scale;
  vec3 worldNrm = normalize(u_basisX * nrm.x + u_basisY * nrm.y + u_basisZ * nrm.z + vec3(0.0, 0.0001, 0.0));

  v_skin = position;
  v_worldPos = worldPos;
  v_worldNrm = worldNrm;
  v_uv = aUv;
  v_role = aRole;
  v_fade = aFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
}
`;

const MESH_DEPTH_FS = /* glsl */ `
uniform float u_alpha;
in float v_fade;
out vec4 fragColor;
void main() {
  if (u_alpha <= 0.002 || v_fade < 0.25) discard;
  fragColor = vec4(0.0);
}
`;

const MESH_SHELL_FS = /* glsl */ `
uniform float u_time;
uniform float u_alpha;
uniform vec3 u_coreCol;
uniform vec3 u_midCol;
uniform vec3 u_rimCol;
uniform vec3 u_hornCol;

in vec3 v_skin;
in vec3 v_worldPos;
in vec3 v_worldNrm;
in vec2 v_uv;
in float v_role;
in float v_fade;

out vec4 fragColor;

void main() {
  if (u_alpha <= 0.004 || v_fade <= 0.01) discard;
  vec3 N = normalize(v_worldNrm);
  vec3 V = normalize(cameraPosition - v_worldPos);

  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float rim = pow(max(1e-4, 1.0 - ndv), 1.6);
  vec3 key = normalize(vec3(0.36, 0.87, -0.30));
  float light = max(0.0, dot(N, key));
  // Noise stays on the undeformed surface as the ram runs.
  vec3 q = v_skin * vec3(124.0, 174.0, 116.0);
  q += 1.4 * sin(0.37 * q.yzx + 0.25 * q.zxy);
  vec3 cell = fract(floor(q) * vec3(0.1031, 0.1030, 0.0973));
  cell += dot(cell, cell.yzx + 33.33);
  float grain = fract((cell.x + cell.y) * cell.z);
  // Fade subpixel flecks at grazing angles to keep the fleece from crawling.
  float detail = 1.0 - smoothstep(2.0, 6.5, length(fwidth(q)));
  grain = mix(0.48, grain, detail);
  // Coarser locks stay visible at a distance, with softer short fibres over them.
  vec3 tuft = v_skin * vec3(23.0, 32.0, 25.0);
  float locks = sin(tuft.y + 1.6 * sin(tuft.x + tuft.z)) * cos(tuft.z + 1.2 * sin(tuft.y));
  float curl = sin(q.y + 2.3 * locks + 1.7 * sin(q.z)) * cos(q.z + 1.4 * sin(q.x));
  float fibre = sin(q.y * 1.9 - q.z * 0.47 + 2.7 * locks + curl);
  float fleece = 0.65 + 0.19 * locks + (0.24 * curl + 0.18 * fibre) * detail + 0.48 * grain * grain;
  float gleam = pow(max(1e-4, dot(N, normalize(V + key))), 9.0);
  vec3 col = u_coreCol * 0.6 + u_midCol * (0.16 + light * 0.83) * fleece;
  col += u_rimCol * (0.42 * gleam * fleece + 0.15 * grain);
  if (v_role > 3.5) {
    // Polished dark eyes and nostrils.
    col = vec3(0.019, 0.005, 0.002);
    if (v_role < 4.5) col += vec3(0.46, 0.21, 0.08) * gleam;
    rim = 0.0;
  } else if (v_role > 1.5) {
    float groove = 0.5 + 0.5 * cos(v_uv.x * 86.0 + 0.8 * sin(v_uv.y * 6.283));
    col = u_coreCol * 0.32 + u_hornCol * (0.42 + light * 0.78) * (0.45 + 0.70 * groove);
    col += u_rimCol * gleam * groove;
    rim *= 0.71;
  } else if (v_role > 0.5) {
    float cup = sin(v_uv.x * 3.14159) * abs(cos(v_uv.y * 6.283));
    col = mix(u_rimCol * (0.88 + light * 0.34), vec3(0.66, 0.25, 0.043), cup * cup);
    rim *= 0.56;
  } else {
    float face = smoothstep(0.62, 0.92, v_skin.y) * smoothstep(0.26, 0.69, v_skin.z);
    vec3 velvet = vec3(1.64, 1.06, 0.36) * (0.87 + 0.65 * light + 0.16 * grain);
    velvet += u_rimCol * (0.18 * gleam + 0.10 * grain);
    col = mix(col, velvet, face);
    float lip = v_skin.y - 0.864 + 0.082 * (v_skin.z - 1.0);
    col *= 1.0 - 0.90 * smoothstep(0.87, 0.96, v_skin.z) * (1.0 - smoothstep(0.002, 0.014, abs(lip)));
  }
  col += u_rimCol * (rim * 0.91 + 0.72 * smoothstep(0.52, 0.94, rim));
  fragColor = vec4(col, v_fade * u_alpha);
}
`;

// Ultra-fine sparkling gold-sand stardust coat (particles)
const SHEEP_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_gaitPhase;
uniform float u_alpha;
uniform float u_scale;
uniform vec3 u_center;
uniform vec3 u_basisX;
uniform vec3 u_basisY;
uniform vec3 u_basisZ;
uniform vec3 u_dustCol;
uniform vec3 u_hornCol;
uniform vec3 u_accentCol;

attribute vec3 aNormal;
attribute vec3 aPivot;
attribute float aPart;
attribute float aJoint;
attribute float aRole;
attribute float aSize;
attribute float aPhase;
attribute float aWisp;
attribute float aFade;

out vec3 v_color;
out float v_alpha;
out float v_role;

${RAM_KINEMATICS_GLSL}

void main() {
  if (u_alpha <= 0.002 || aFade <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  vec3 p = position;
  vec3 nrm = aNormal;
  applyRamKinematics(p, nrm, aPivot, aPart, aJoint, u_gaitPhase);

  // Delicate wind-swept silk-sand streaming backward off neck mane and chest
  if (aWisp > 0.01) {
    float wave = sin(u_time * 8.5 + aPhase - aWisp * 5.2);
    p.x += wave * 0.042 * aWisp;
    p.y += cos(u_time * 7.2 + aPhase) * 0.028 * aWisp;
    p.z -= aWisp * 0.14 * (0.55 + 0.45 * wave);
  }

  vec3 worldPos = u_center + (u_basisX * p.x + u_basisY * p.y + u_basisZ * p.z) * u_scale;
  vec3 worldNrm = normalize(u_basisX * nrm.x + u_basisY * nrm.y + u_basisZ * nrm.z + vec3(0.0, 0.0001, 0.0));
  worldPos += worldNrm * (aWisp > 0.01 ? 0.022 : 0.014) * u_scale;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  gl_Position = clip;

  vec3 viewDir = normalize(cameraPosition - worldPos);
  float rim = pow(clamp(1.0 - abs(dot(worldNrm, viewDir)), 1e-4, 1.0), 1.85);
  float topLight = 0.54 + 0.46 * max(0.0, worldNrm.y);
  int role = int(aRole + 0.5);
  float twk = 0.72 + 0.28 * sin(u_time * 12.0 + aPhase);

  vec3 col = u_dustCol * (0.60 + 0.74 * rim) * topLight;
  float boost = 0.65 + 2.8 * smoothstep(0.24, 0.30, aSize);
  // Thin out the projected glitter when the camera looks along the back.
  if (aPart < 1.5) boost *= 1.0 - 0.47 * abs(dot(viewDir, u_basisZ));
  float ptPx = clamp(aSize * u_scale * u_pixelScale * 0.19 / max(clip.w, 1.5), 1.3, 4.6);

  if (role == 1) {
    // Wind-swept mane and chest gold-sand wisps
    col = mix(u_dustCol, u_accentCol, 0.24 * rim) * (0.62 + 0.56 * rim) * (1.0 - 0.30 * aWisp);
    boost = 0.58;
    ptPx = clamp(aSize * u_scale * u_pixelScale * 0.11 / max(clip.w, 1.5), 1.0, 2.9);
  } else if (role == 2) {
    // Horn keel & sculpted annular keratin ridges
    col = u_hornCol * (0.72 + 0.85 * rim);
    boost = 0.34;
    ptPx = clamp(aSize * u_scale * u_pixelScale * 0.12 / max(clip.w, 1.5), 1.1, 3.4);
  } else if (role == 4) {
    // Catchlight on the polished eye.
    col = u_accentCol;
    boost = 1.65;
    ptPx = clamp(0.045 * u_scale * u_pixelScale / max(clip.w, 1.5), 2.0, 5.0);
  } else if (aSize > 0.30) {
    ptPx *= 3.05;
  }

  v_color = col * boost * twk;
  v_alpha = u_alpha * aFade * (aWisp > 0.01 ? (1.0 - 0.34 * aWisp) : 1.0);
  v_role = aSize > 0.30 ? 6.0 : aRole;
  gl_PointSize = ptPx;
}
`;

const SHEEP_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
in float v_role;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;

  if (v_role > 5.5) {
    float rays = exp(-26.0 * min(abs(p.x), abs(p.y))) * exp(-r2 * 3.5);
    fragColor = vec4(v_color, (exp(-r2 * 18.0) + 0.5 * rays) * v_alpha);
  } else {
    // Crisp ultra-fine sparkling gold-sand grain
    float g = exp(-r2 * 5.5);
    fragColor = vec4(v_color, g * v_alpha);
  }
}
`;

// Paired contours along +Z. Each row is [back Z, Y, underside Z, Y, half width].
// At the bend the outside travels farther than the throat. Independent splines
// keep the underside from folding over itself at the shoulder and jaw.
const PROFILE = [
  [-1.91, 0.09, -1.91, 0.09, 0.000],
  [-1.83, 0.32, -1.83,-0.12, 0.225],
  [-1.61, 0.47, -1.62,-0.25, 0.387],
  [-1.32, 0.49, -1.32,-0.24, 0.386],
  [-0.96, 0.49, -0.94,-0.31, 0.367],
  [-0.64, 0.52, -0.57,-0.36, 0.410],
  [-0.37, 0.58, -0.20,-0.34, 0.427],
  [-0.17, 0.69,  0.10,-0.24, 0.403],
  [-0.04, 0.86,  0.31,-0.04, 0.344],
  [ 0.05, 1.05,  0.42, 0.26, 0.282],
  [ 0.16, 1.21,  0.46, 0.55, 0.229],
  [ 0.33, 1.30,  0.48, 0.73, 0.209],
  [ 0.51, 1.30,  0.56, 0.81, 0.223],
  [ 0.65, 1.23,  0.69, 0.81, 0.200],
  [ 0.75, 1.15,  0.81, 0.80, 0.153],
  [ 0.92, 1.06,  0.94, 0.80, 0.129],
  [ 1.03, 0.98,  1.02, 0.83, 0.106],
  [ 1.06, 0.94,  1.055,0.87, 0.067],
  [ 1.07, 0.91,  1.07, 0.91, 0.000],
];
const back = new THREE.CatmullRomCurve3(PROFILE.map(([z, y,,, r]) => new THREE.Vector3(r, y, z)));
const belly = new THREE.CatmullRomCurve3(PROFILE.map(([,, z, y, r]) => new THREE.Vector3(r, y, z)));

function skinPoint(u, angle) {
  const top = back.getPoint(u), bottom = belly.getPoint(u);
  const s = Math.sin(angle), t = (1 + s) / 2;
  const station = u * (PROFILE.length - 1);
  const cheek = Math.exp(-((station - 12.7) ** 2) / 0.85);
  const socket = Math.exp(-((s - 0.24) ** 2) / 0.027);
  const width = top.x * (1 + cheek * (0.05 - 0.11 * socket));
  return new THREE.Vector3(width * Math.cos(angle), lerp(bottom.y, top.y, t), lerp(bottom.z, top.z, t));
}

function faceAnchor(side, eye) {
  const p = skinPoint((eye ? 12.96 : 15.94) / (PROFILE.length - 1), eye ? 0.24 : 0.21);
  p.x = side * (p.x + (eye ? 0.005 : 0.001));
  return p;
}

// Open, outward sweeping horns. No return spiral below the ears.
function hornCurve(side, u) {
  const cx = side * (0.105 + 0.83 * u);
  const cy = 1.19 + 0.43 * Math.sin(Math.PI * u) + 0.09 * u + 0.12 * u ** 9;
  const cz = 0.46 - 1.05 * u ** 1.33;
  const radius = (0.102 * (1 - u ** 1.20) + 0.003) * (1 + 0.035 * Math.sin(86 * u));
  return { cx, cy, cz, rx: radius, ry: radius * 1.10 };
}

// Hollow-cupped alert leaf-shaped ears angled outward & back
function earCurve(side, u) {
  const w = Math.max(0.008, Math.sin(clamp(u, 0.03, 0.99) * Math.PI));
  return {
    cx: side * (0.16 + u * 0.36),
    cy: 1.05 + 0.19 * u - 0.018 * w,
    cz: 0.44 - u * 0.39,
    rx: 0.035 * w,
    ry: 0.098 * w,
  };
}

function buildCurveFrames(sampleFn, ringCount) {
  const pts = [];
  for (let r = 0; r < ringCount; r++) pts.push(sampleFn(r / Math.max(1, ringCount - 1)));
  const frames = [];
  const tVec = new THREE.Vector3();
  const uVec = new THREE.Vector3();
  const vVec = new THREE.Vector3();
  const prevU = new THREE.Vector3();
  const ref = new THREE.Vector3();

  for (let r = 0; r < ringCount; r++) {
    const p0 = pts[Math.max(0, r - 1)];
    const p1 = pts[Math.min(ringCount - 1, r + 1)];
    tVec.set(p1.cx - p0.cx, p1.cy - p0.cy, p1.cz - p0.cz);
    if (tVec.lengthSq() < 1e-8) tVec.set(0, 0, 1);
    tVec.normalize();
    if (r === 0) {
      ref.set(Math.abs(tVec.y) < 0.90 ? 0 : 1, Math.abs(tVec.y) < 0.90 ? 1 : 0, 0);
      uVec.crossVectors(ref, tVec).normalize();
      vVec.crossVectors(tVec, uVec).normalize();
    } else {
      uVec.copy(prevU).addScaledVector(tVec, -prevU.dot(tVec));
      if (uVec.lengthSq() < 1e-8) {
        ref.set(Math.abs(tVec.y) < 0.90 ? 0 : 1, Math.abs(tVec.y) < 0.90 ? 1 : 0, 0);
        uVec.crossVectors(ref, tVec);
      }
      uVec.normalize();
      vVec.crossVectors(tVec, uVec).normalize();
    }
    prevU.copy(uVec);
    frames.push({
      u: r / Math.max(1, ringCount - 1),
      cx: pts[r].cx, cy: pts[r].cy, cz: pts[r].cz,
      rx: pts[r].rx, ry: pts[r].ry,
      ux: uVec.x, uy: uVec.y, uz: uVec.z,
      vx: vVec.x, vy: vVec.y, vz: vVec.z,
    });
  }
  return frames;
}

/**
 * Builds the continuous indexed 3D sculptural mesh for the running ram.
 */
export function buildSheepMeshGeometry() {
  const pos = [];
  const normals = [];
  const pivots = [];
  const parts = [];
  const joints = [];
  const roles = [];
  const fades = [];
  const uvs = [];
  const indices = [];

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const on = new THREE.Vector3();

  const emitGridIndices = (baseVertex, ringCount, segs) => {
    const stride = segs + 1;
    const pushTri = (i0, i1, i2) => {
      v0.fromArray(pos, i0 * 3);
      v1.fromArray(pos, i1 * 3);
      v2.fromArray(pos, i2 * 3);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      fn.crossVectors(e1, e2);
      on.set(
        normals[i0 * 3] + normals[i1 * 3] + normals[i2 * 3],
        normals[i0 * 3 + 1] + normals[i1 * 3 + 1] + normals[i2 * 3 + 1],
        normals[i0 * 3 + 2] + normals[i1 * 3 + 2] + normals[i2 * 3 + 2]
      );
      if (fn.dot(on) >= 0) indices.push(i0, i1, i2);
      else indices.push(i0, i2, i1);
    };
    for (let r = 0; r < ringCount - 1; r++) {
      for (let k = 0; k < segs; k++) {
        const a = baseVertex + r * stride + k;
        pushTri(a, a + 1, a + stride);
        pushTri(a + 1, a + stride + 1, a + stride);
      }
    }
  };

  const neckPivot = [0.0, 0.24, 0.56]; // pivot sits smoothly along chest-neck transition

  // A single indexed surface from rump to muzzle, including the withers.
  {
    const segs = 48, stride = segs + 1;
    const rings = (PROFILE.length - 1) * 6 + 1;
    for (let r = 0; r < rings; r++) {
      const u = r / (rings - 1);
      const joint = smoothstep(6, 11, r / 6);
      for (let k = 0; k <= segs; k++) {
        const point = skinPoint(u, k / segs * TAU);
        pos.push(point.x, point.y, point.z);
        pivots.push(...neckPivot);
        parts.push(joint > 0 ? 1 : 0);
        joints.push(joint);
        roles.push(0);
        fades.push(1);
        uvs.push(u, k / segs);
      }
    }
    // Both derivatives include the taper. Wrap the angular seam for smooth lighting.
    for (let i = 0; i < rings * stride; i++) {
      // The end rings collapse to single points with axial normals.
      if (i < stride || i >= (rings - 1) * stride) {
        normals.push(0, 0, i < stride ? -1 : 1);
        continue;
      }
      const k = i % stride;
      const next = k === segs ? i - segs + 1 : i + 1;
      const prev = k === 0 ? i + segs - 1 : i - 1;
      e1.fromArray(pos, next * 3).sub(v0.fromArray(pos, prev * 3));
      e2.fromArray(pos, (i + stride) * 3)
        .sub(v0.fromArray(pos, (i - stride) * 3));
      fn.crossVectors(e1, e2).normalize();
      normals.push(fn.x, fn.y, fn.z);
    }
    emitGridIndices(0, rings, segs);
  }

  // Helper for horns (D-shaped keel), ears, face, torso and limbs
  const appendShapedLoft = (sampleFn, ringCount, segs, part, pivot, jointFn, roleFn, fadeFn, shapeFn = null) => {
    const frames = buildCurveFrames(sampleFn, ringCount);
    const baseVertex = pos.length / 3;
    for (let r = 0; r < ringCount; r++) {
      const f = frames[r];
      const joint = jointFn(f.u);
      const role = roleFn(f.u);
      const fade = fadeFn(f.u);
      for (let k = 0; k <= segs; k++) {
        const v = k / segs;
        const a = v * TAU;
        let ca = Math.cos(a);
        let sa = Math.sin(a);
        if (shapeFn) {
          const mod = shapeFn(f.u, a, ca, sa);
          ca = mod.ca; sa = mod.sa;
        }
        const px = f.cx + f.ux * (f.rx * ca) + f.vx * (f.ry * sa);
        const py = f.cy + f.uy * (f.rx * ca) + f.vy * (f.ry * sa);
        const pz = f.cz + f.uz * (f.rx * ca) + f.vz * (f.ry * sa);
        let nx = f.ux * (ca / Math.max(0.015, f.rx)) + f.vx * (sa / Math.max(0.015, f.ry));
        let ny = f.uy * (ca / Math.max(0.015, f.rx)) + f.vy * (sa / Math.max(0.015, f.ry));
        let nz = f.uz * (ca / Math.max(0.015, f.rx)) + f.vz * (sa / Math.max(0.015, f.ry));
        const nLen = Math.hypot(nx, ny, nz) || 1;
        pos.push(px, py, pz);
        normals.push(nx / nLen, ny / nLen, nz / nLen);
        pivots.push(...pivot);
        parts.push(part);
        joints.push(joint);
        roles.push(role);
        fades.push(fade);
        uvs.push(f.u, v);
      }
    }
    // Correct radial normals for taper, particularly on the rounded rump
    // and hooves where the viewing angle changes during the tracking shot.
    const stride = segs + 1;
    for (let i = baseVertex; i < pos.length / 3; i++) {
      const prev = i - stride < baseVertex ? i : i - stride;
      const next = i + stride >= pos.length / 3 ? i : i + stride;
      e1.fromArray(pos, 3 * next).sub(v0.fromArray(pos, 3 * prev)).normalize();
      on.fromArray(normals, 3 * i).projectOnPlane(e1).normalize().toArray(normals, 3 * i);
    }
    emitGridIndices(baseVertex, ringCount, segs);
  };

  // 2. Twin Majestic Sweeping Ridged Horns (76 rings x 20 segs, D-shaped keel)
  for (const side of [-1, 1]) {
    appendShapedLoft(
      (u) => hornCurve(side, u),
      76, 20, 1, neckPivot,
      () => 1,
      () => 2,
      () => 1,
      (_u, _a, ca, sa) => {
        // Subtle D-shaped keel flattening inner side & sharpening frontal crest
        const keel = sa > 0 ? 1 + 0.14 * sa * sa : 0.92;
        return { ca: ca * (ca * side < 0 ? 0.78 : 1.05), sa: sa * keel };
      }
    );
  }

  // 3. Alert Hollow-Cupped Leaf Ears (12 x 12)
  for (const side of [-1, 1]) {
    appendShapedLoft(
      (u) => earCurve(side, u),
      22, 16, 2, [side * 0.16, 1.05, 0.44],
      (u) => u,
      () => 1,
      () => 1,
      (_u, _a, ca, sa) => {
        // Gently scoop/flatten the front pinna for realistic ear hollow
        const cup = ca < 0 ? ca * 0.45 : ca * 1.15;
        return { ca: cup, sa };
      }
    );
  }

  // Attach eyes and nostrils to the same rotating head as the facial surface.
  for (const side of [-1, 1]) {
    for (const isEye of [true, false]) {
      const center = faceAnchor(side, isEye);
      appendShapedLoft((u) => {
        const t = u * 2 - 1;
        const r = (isEye ? 0.038 : 0.016) * (1 - t * t) ** 0.82;
        const dz = t * (isEye ? 0.067 : 0.031);
        return { cx: center.x - side * dz * 0.27, cy: center.y - dz * 0.36,
          cz: center.z + dz, rx: r * 0.61, ry: r };
      }, 12, 16, 1, neckPivot, () => 1, () => isEye ? 4 : 5, () => 1);
    }
  }

  // Short upturned tail.
  appendShapedLoft((u) => ({
    cx: 0, cy: 0.20 + 0.24 * u, cz: -1.69 - 0.31 * u,
    rx: 0.09 * Math.sin(Math.PI * u), ry: 0.11 * Math.sin(Math.PI * u),
  }), 12, 12, 3, [0, 0.2, -1.69], (u) => u, () => 0, () => 1);

  // Cross sections from shoulder/haunch down to the hoof (height, forward offset, radius).
  for (let part = 4; part <= 7; part++) {
    const front = part < 6;
    const x = (part % 2 ? 1 : -1) * 0.22;
    const z = front ? -0.02 : -1.48;
    const profile = [
      [0.20, 0, 0.05], [0, 0, front ? 0.205 : 0.255],
      [-0.24, front ? -0.035 : 0.08, front ? 0.16 : 0.21],
      [-0.44, front ? -0.01 : 0.09, 0.115], [-0.60, front ? 0.03 : 0, 0.075],
      [-0.68, 0, 0.078], [-0.78, -0.01, 0.052],
      [-1.04, -0.01, 0.045], [-1.12, -0.01, 0.054],
      [-1.19, -0.015, 0.051], [-1.26, 0, 0.074], [-1.31, 0.014, 0.068],
      [-1.33, 0.0, 0.001],
    ];
    appendShapedLoft((u) => {
      const [cy, dz, r] = profile[Math.round(u * (profile.length - 1))];
      return { cx: x, cy, cz: z + dz, rx: r, ry: r * 0.82 };
    }, profile.length, 16, part, [x, 0, z],
    (u) => smoothstep(0.29, 0.55, u), (u) => u >= 0.83 ? 2 : 0, () => 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('aNormal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('aPivot', new THREE.Float32BufferAttribute(pivots, 3));
  geom.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geom.setAttribute('aJoint', new THREE.Float32BufferAttribute(joints, 1));
  geom.setAttribute('aRole', new THREE.Float32BufferAttribute(roles, 1));
  geom.setAttribute('aFade', new THREE.Float32BufferAttribute(fades, 1));
  geom.setAttribute('aUv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Samples the skin and adds mane wisps and two eye highlights.
 */
export function buildSheepGeometry(seed = 20271, mesh = buildSheepMeshGeometry()) {
  const rng = new RNG(seed);
  const pos = [];
  const normals = [];
  const pivots = [];
  const parts = [];
  const joints = [];
  const roles = [];
  const sizes = [];
  const phases = [];
  const wisps = [];
  const fades = [];

  const push = (x, y, z, nx, ny, nz, pivot, part, joint, role, size, wisp = 0, fade = 1) => {
    const nLen = Math.hypot(nx, ny, nz) || 1;
    pos.push(x, y, z);
    normals.push(nx / nLen, ny / nLen, nz / nLen);
    pivots.push(pivot[0], pivot[1], pivot[2]);
    parts.push(part);
    joints.push(joint);
    roles.push(role);
    sizes.push(size);
    phases.push(rng.between(0, TAU));
    wisps.push(wisp);
    fades.push(fade);
  };

  const neckPivot = [0.0, 0.24, 0.56];

  // Sample the actual skin so glitter follows the same bones and folds as the mesh.
  const { position, aNormal, aPivot, aPart, aJoint, aRole, aFade } = mesh.attributes;
  const index = mesh.index.array;
  for (let n = 0; n < 18000; n++) {
    const k = 3 * Math.floor(rng.rand() * index.length / 3);
    const i = index[k], j = index[k + 1], l = index[k + 2];
    const a = Math.sqrt(rng.rand()), b = a * rng.rand();
    const role = aRole.getX(i);
    if (role >= 4 || (position.getY(i) > 0.72 && position.getZ(i) > 0.52)) continue;
    const size = role > 0 ? 0.10 : rng.between(0.09, aPart.getX(i) >= 4 ? 0.22 : 0.323);
    const sample = (attr, axis = 0) => {
      const v = attr.array, d = attr.itemSize;
      return v[i * d + axis] * (1 - a) + v[j * d + axis] * (a - b) + v[l * d + axis] * b;
    };
    const wisp = role === 0 && aPart.getX(i) < 2 && rng.rand() < 0.22 ? rng.rand() * 0.48 : 0;
    push(sample(position), sample(position, 1), sample(position, 2),
      sample(aNormal), sample(aNormal, 1), sample(aNormal, 2),
      [aPivot.getX(i), aPivot.getY(i), aPivot.getZ(i)], aPart.getX(i), sample(aJoint),
      role, size, wisp, role === 1 ? 0.10 : sample(aFade));
  }

  for (const side of [-1, 1]) {
    const eye = faceAnchor(side, true);
    push(eye.x + side * 0.020, eye.y + 0.009, eye.z + 0.010,
      side, 0, 0, neckPivot, 1, 1, 4, 0.04);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('aNormal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('aPivot', new THREE.Float32BufferAttribute(pivots, 3));
  geom.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geom.setAttribute('aJoint', new THREE.Float32BufferAttribute(joints, 1));
  geom.setAttribute('aRole', new THREE.Float32BufferAttribute(roles, 1));
  geom.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geom.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geom.setAttribute('aWisp', new THREE.Float32BufferAttribute(wisps, 1));
  geom.setAttribute('aFade', new THREE.Float32BufferAttribute(fades, 1));
  geom.computeBoundingSphere();
  return geom;
}

export class SheepParticles {
  constructor() {
    this.group = new THREE.Group();
    this.group.frustumCulled = false;
    this.items = [];
    this.contacts = Array.from({ length: 4 }, () => new THREE.Vector3());
    this._fwd = new THREE.Vector3(0, 0, 1);
    this._right = new THREE.Vector3(1, 0, 0);
    this._up = new THREE.Vector3(0, 1, 0);
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._fallbackFwd = new THREE.Vector3(0, 0, 1);
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();

    const spec = HERO_RAM_SPEC;
    const meshGeom = buildSheepMeshGeometry();
    const dustGeom = buildSheepGeometry(spec.seed, meshGeom);

    const sharedUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_gaitPhase: { value: 0 },
      u_legAngles: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) },
      u_lift: { value: new THREE.Vector2() },
      u_turn: { value: 0 },
      u_alpha: { value: 1 },
      u_scale: { value: spec.scale },
      u_center: { value: new THREE.Vector3() },
      u_basisX: { value: new THREE.Vector3(1, 0, 0) },
      u_basisY: { value: new THREE.Vector3(0, 1, 0) },
      u_basisZ: { value: new THREE.Vector3(0, 0, 1) },
      u_coreCol: { value: new THREE.Vector3(...spec.coreCol) },
      u_midCol: { value: new THREE.Vector3(...spec.midCol) },
      u_rimCol: { value: new THREE.Vector3(...spec.rimCol) },
      u_hornCol: { value: new THREE.Vector3(...spec.hornCol) },
      u_dustCol: { value: new THREE.Vector3(...spec.dustCol) },
      u_accentCol: { value: new THREE.Vector3(...spec.accentCol) },
    };

    // Pass 1: Depth prepass (renderOrder 10)
    const depthMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: sharedUniforms,
      vertexShader: MESH_VS,
      fragmentShader: MESH_DEPTH_FS,
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
    const depthMesh = new THREE.Mesh(meshGeom, depthMat);
    depthMesh.renderOrder = 10;
    depthMesh.frustumCulled = false;

    // Pass 2: Gold fleece and facial features (renderOrder 11)
    const shellMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: sharedUniforms,
      vertexShader: MESH_VS,
      fragmentShader: MESH_SHELL_FS,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
    });
    const shellMesh = new THREE.Mesh(meshGeom, shellMat);
    shellMesh.renderOrder = 11;
    shellMesh.frustumCulled = false;

    // Pass 3: ultra-fine gold-sand stardust coat (renderOrder 12)
    const dustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: sharedUniforms,
      vertexShader: SHEEP_VS,
      fragmentShader: SHEEP_FS,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dustPoints = new THREE.Points(dustGeom, dustMat);
    dustPoints.renderOrder = 12;
    dustPoints.frustumCulled = false;

    this.group.add(depthMesh, shellMesh, dustPoints);
    this.items.push({
      spec,
      meshGeom,
      dustGeom,
      depthMat,
      shellMat,
      dustMat,
      depthMesh,
      shellMesh,
      dustPoints,
      uniforms: sharedUniforms,
    });
  }

  update(t, _camera, pixelScale, positions, velocities = null, alpha = 1, scaleMul = 1) {
    const visible = alpha > 0.002;
    this.group.visible = visible;
    if (!visible) {
      for (const contact of this.contacts) contact.z = 0;
      return;
    }

    const item = this.items[0];
    const u = item.uniforms;
    const p = Array.isArray(positions?.[0]) ? positions[0] : positions;
    const v = Array.isArray(velocities?.[0]) ? velocities[0] : velocities;
    if (p) u.u_center.value.set(p[0], p[1], p[2]);

    // True 3D orthonormal heading frame (+Z forward along velocity)
    if (v) {
      const len = Math.hypot(v[0], v[1], v[2]);
      if (len > 1e-4) this._fwd.set(v[0] / len, v[1] / len, v[2] / len);
      else this._fwd.copy(this._fallbackFwd);
    } else {
      this._fwd.copy(this._fallbackFwd);
    }

    if (Math.abs(this._fwd.y) > 0.94) {
      this._right.set(1, 0, 0);
      this._up.crossVectors(this._fwd, this._right).normalize();
      this._right.crossVectors(this._up, this._fwd).normalize();
    } else {
      this._right.crossVectors(this._worldUp, this._fwd).normalize();
      this._up.crossVectors(this._fwd, this._right).normalize();
    }

    const bank = v ? clamp(-v[0] * 0.032, -0.20, 0.20) : 0;
    if (Math.abs(bank) > 0.002) {
      const cb = Math.cos(bank);
      const sb = Math.sin(bank);
      this._tmpRight.copy(this._right);
      this._tmpUp.copy(this._up);
      this._right.copy(this._tmpRight).multiplyScalar(cb).addScaledVector(this._tmpUp, sb);
      this._up.copy(this._tmpUp).multiplyScalar(cb).addScaledVector(this._tmpRight, -sb);
    }

    u.u_time.value = t;
    u.u_pixelScale.value = pixelScale;
    u.u_turn.value = 0.97 * (1 - smoothstep(0.32, 2.10, t));
    u.u_alpha.value = alpha;
    u.u_scale.value = item.spec.scale * scaleMul;
    updateStride(u, t * CADENCE + item.spec.phaseOffset / TAU, this.contacts);
    u.u_basisX.value.copy(this._right);
    u.u_basisY.value.copy(this._up);
    u.u_basisZ.value.copy(this._fwd);
  }

  dispose() {
    for (const item of this.items) {
      item.meshGeom.dispose();
      item.dustGeom.dispose();
      item.depthMat.dispose();
      item.shellMat.dispose();
      item.dustMat.dispose();
    }
    this.items = [];
    this.contacts = Array.from({ length: 4 }, () => new THREE.Vector3());
  }
}
