import * as THREE from 'three';

export const MAX_PHOTOS_PER_TRACK = 8;
export const ORBIT_CENTER_Y = 4.78;
export const ORBIT_TILT_X = 0.16;
export const ORBIT_TILT_Z = 0.28;
export const ORBIT_RADII = [5.95, 7.35, 8.75, 10.15, 11.55, 12.95];

export function trackCountForPhotos(count) {
  if (!count || count <= 0) return 0;
  return Math.min(ORBIT_RADII.length, Math.ceil(count / MAX_PHOTOS_PER_TRACK));
}

export function orbitSpeedForTier(tier) {
  return 0.14 - tier * 0.014;
}

export function computeOrbitPosition(radius, angle, out) {
  const lx = radius * 1.14 * Math.cos(angle);
  const lz = radius * 0.96 * Math.sin(angle);
  const y1 = lz * Math.sin(ORBIT_TILT_X);
  const z1 = lz * Math.cos(ORBIT_TILT_X);
  out.set(
    lx * Math.cos(ORBIT_TILT_Z) + y1 * Math.sin(ORBIT_TILT_Z),
    -lx * Math.sin(ORBIT_TILT_Z) + y1 * Math.cos(ORBIT_TILT_Z) + ORBIT_CENTER_Y,
    z1
  );
  return out;
}

const RIBBON_VS = /* glsl */ `
uniform float u_time;
uniform float u_intro;
uniform float u_trackCount;

attribute float aEdge;
attribute float aProgress;
attribute float aTier;

out float v_edge;
out float v_progress;
out float v_facing;
out float v_tier;

void main() {
  if (aTier >= u_trackCount - 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_edge = aEdge;
    v_progress = aProgress;
    v_facing = 0.0;
    v_tier = aTier;
    return;
  }

  vec3 p = position;
  float unfurl = smoothstep(0.36, 0.92, u_intro);
  p.xz *= mix(0.32, 1.0, unfurl);

  // Explicit scalar tilt matching computeOrbitPosition (ORBIT_TILT_X=0.16, ORBIT_TILT_Z=0.28)
  float cx = cos(0.16);
  float sx = sin(0.16);
  float cz = cos(0.28);
  float sz = sin(0.28);
  float y1 = p.y * cx + p.z * sx;
  float z1 = -p.y * sx + p.z * cx;
  float x2 = p.x * cz + y1 * sz;
  float y2 = -p.x * sz + y1 * cz + 4.78;
  p = vec3(x2, y2, z1);

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  vec4 axisClip = projectionMatrix * vec4(modelViewMatrix[3].xyz + modelViewMatrix[1].xyz * p.y, 1.0);
  v_facing = clamp((axisClip.w - clip.w) / max(length(p.xz), 0.05), -1.0, 1.0);
  v_edge = aEdge;
  v_progress = aProgress;
  v_tier = aTier;
}
`;

const RIBBON_FS = /* glsl */ `
uniform float u_time;
uniform float u_scatter;
uniform float u_intro;
uniform float u_trackCount;
uniform vec3 u_ribbonColor;

in float v_edge;
in float v_progress;
in float v_facing;
in float v_tier;

out vec4 fragColor;

void main() {
  if (v_tier >= u_trackCount - 0.5) discard;
  float fadeScatter = 1.0 - smoothstep(0.0, 0.45, u_scatter);
  if (fadeScatter <= 0.001) discard;

  float reveal = smoothstep(0.34, 0.94, u_intro);
  if (reveal <= 0.001) discard;

  float edgeBase = max(1e-4, 1.0 - abs(v_edge));
  float center = pow(edgeBase, 1.55);
  float coreFilament = pow(edgeBase, 4.5);
  float shimmer = 0.80 + 0.20 * sin(v_progress * 44.0 - u_time * 2.2 + v_tier * 1.9);
  float depth = 0.44 + 0.56 * smoothstep(-0.65, 0.65, v_facing);

  float c1 = fract(u_time * ((0.14 - v_tier * 0.014) / 6.2831853) + v_tier * 0.27);
  float d1 = v_progress - c1;
  if (d1 > 0.5) d1 -= 1.0; else if (d1 < -0.5) d1 += 1.0;
  float c2 = fract(c1 + 0.5);
  float d2 = v_progress - c2;
  if (d2 > 0.5) d2 -= 1.0; else if (d2 < -0.5) d2 += 1.0;
  float d1k = d1 * 12.0;
  float d2k = d2 * 14.0;
  float comet = (exp(-d1k * d1k) + exp(-d2k * d2k) * 0.78)
    * smoothstep(0.55, 1.0, u_intro) * fadeScatter;

  vec3 warmGold = vec3(3.15, 2.48, 1.28);
  vec3 softHalo = mix(u_ribbonColor, warmGold, 0.52 - 0.10 * mod(v_tier, 2.0));

  float intensity = (0.11 * center + 0.26 * coreFilament) * shimmer * fadeScatter * reveal;
  vec3 col = softHalo * depth * intensity
           + (softHalo * 0.36 + vec3(0.24, 0.20, 0.12)) * comet * (0.45 * center + 0.65 * coreFilament) * depth;

  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  float alpha = intensity + comet * center * 0.10;
  if (isnan(alpha) || isinf(alpha)) alpha = 0.0;
  fragColor = vec4(clamp(col, vec3(0.0), vec3(24.0)), clamp(alpha, 0.0, 1.0));
}
`;

const TRAIL_DOT_VS = /* glsl */ `
uniform float u_time;
uniform float u_intro;
uniform float u_trackCount;

attribute float aRadius;
attribute float aAngle;
attribute float aTier;
attribute float aSize;
attribute float aPhase;

out float v_alpha;
out float v_tier;

void main() {
  if (aTier >= u_trackCount - 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    v_tier = aTier;
    return;
  }

  float a = aAngle + u_time * (0.14 - aTier * 0.014);
  vec3 p = vec3(aRadius * 1.14 * cos(a), 0.0, aRadius * 0.96 * sin(a));
  float unfurl = smoothstep(0.36, 0.92, u_intro);
  p.xz *= mix(0.32, 1.0, unfurl);

  float cx = cos(0.16);
  float sx = sin(0.16);
  float cz = cos(0.28);
  float sz = sin(0.28);
  float y1 = p.y * cx + p.z * sx;
  float z1 = -p.y * sx + p.z * cx;
  float x2 = p.x * cz + y1 * sz;
  float y2 = -p.x * sz + y1 * cz + 4.78;
  p = vec3(x2, y2, z1);

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPos;
  gl_PointSize = clamp(aSize * 210.0 / max(-mvPos.z, 2.0), 1.6, 7.5);
  v_alpha = 0.50 + 0.50 * sin(u_time * 2.8 + aPhase);
  v_tier = aTier;
}
`;

const TRAIL_DOT_FS = /* glsl */ `
uniform float u_scatter;
uniform float u_intro;
uniform float u_trackCount;
uniform vec3 u_ribbonColor;

in float v_alpha;
in float v_tier;
out vec4 fragColor;

void main() {
  if (v_tier >= u_trackCount - 0.5) discard;
  float fade = (1.0 - smoothstep(0.0, 0.45, u_scatter)) * smoothstep(0.34, 0.94, u_intro);
  if (fade <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float glow = exp(-r2 * 6.0) + 0.25 * exp(-r2 * 2.2);
  vec3 col = mix(u_ribbonColor, vec3(3.15, 2.55, 1.45), 0.55 - 0.10 * mod(v_tier, 2.0));
  fragColor = vec4(col * glow * v_alpha * fade * 0.65, glow * v_alpha * fade * 0.65);
}
`;

export class RibbonMesh {
  constructor(initialTheme) {
    this.geometry = this._buildGeometry();
    this.uniforms = {
      u_time: { value: 0 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_trackCount: { value: 0 },
      u_ribbonColor: { value: new THREE.Vector3(...initialTheme.ribbonColor) },
    };

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: RIBBON_VS,
      fragmentShader: RIBBON_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;

    this.trailGeometry = this._buildTrailPointsGeometry();
    this.trailMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: TRAIL_DOT_VS,
      fragmentShader: TRAIL_DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailPoints = new THREE.Points(this.trailGeometry, this.trailMaterial);
    this.trailPoints.frustumCulled = false;
    this.mesh.add(this.trailPoints);
  }

  _buildTrailPointsGeometry() {
    const radii = ORBIT_RADII;
    const perRing = 220;
    const total = radii.length * perRing;
    const pos = new Float32Array(total * 3);
    const rad = new Float32Array(total);
    const ang = new Float32Array(total);
    const tier = new Float32Array(total);
    const size = new Float32Array(total);
    const phase = new Float32Array(total);
    let seed = 202741;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    let idx = 0;
    for (let s = 0; s < radii.length; s++) {
      for (let i = 0; i < perRing; i++) {
        rad[idx] = radii[s] + (rand() - 0.5) * 0.26;
        ang[idx] = (i / perRing) * Math.PI * 2 + (rand() - 0.5) * 0.14;
        tier[idx] = s;
        size[idx] = 0.20 + rand() * 0.42;
        phase[idx] = rand() * Math.PI * 2;
        idx++;
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aRadius', new THREE.BufferAttribute(rad, 1));
    geom.setAttribute('aAngle', new THREE.BufferAttribute(ang, 1));
    geom.setAttribute('aTier', new THREE.BufferAttribute(tier, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    return geom;
  }

  _buildGeometry() {
    const segments = 160;
    const radii = ORBIT_RADII;
    const positions = [];
    const edges = [];
    const progresses = [];
    const tiers = [];
    const indices = [];

    for (let s = 0; s < radii.length; s++) {
      const offset = positions.length / 3;
      const rBase = radii[s];
      const rx = rBase * 1.14;
      const rz = rBase * 0.96;
      const halfH = 0.18 + (s % 2) * 0.08;

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const angle = t * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        for (const side of [-1, 1]) {
          positions.push(rx * cosA, side * halfH, rz * sinA);
          edges.push(side);
          progresses.push(t);
          tiers.push(s);
        }
      }

      for (let i = 0; i < segments; i++) {
        const b = offset + i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
    geom.setAttribute('aProgress', new THREE.Float32BufferAttribute(progresses, 1));
    geom.setAttribute('aTier', new THREE.Float32BufferAttribute(tiers, 1));
    geom.setIndex(indices);
    return geom;
  }

  update(elapsed, scatterFactor, ribbonColor, introProgress = 1, trackCount = 0) {
    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_scatter.value = scatterFactor;
    this.uniforms.u_intro.value = introProgress;
    this.uniforms.u_trackCount.value = trackCount;
    this.uniforms.u_ribbonColor.value.copy(ribbonColor);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.trailGeometry?.dispose();
    this.trailMaterial?.dispose();
  }
}
