import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(e1 - e0, 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};

class RNG {
  constructor(seed = 202703) {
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

export const DEFAULT_SCATTER_PHRASES = [
  '万事胜意',
  '岁岁平安',
  '所求皆如愿',
  '所行化坦途',
  '愿一切美好都如期而至',
  '多喜乐 长安宁',
  '日富一日',
  '年富一年',
  '暴富暴美',
  '新的一年 一起发财',
  '自由 热爱',
  '风和日暖',
  '未来可期',
  '万事顺遂',
  '好运连连',
  '星河长明',
  '繁花似锦',
  '心想事成',
  '吉羊赴新',
  '顺遂无虞',
  '皆得所愿',
  '长乐未央',
  '熠熠生辉',
  '满载而归',
  '前程似锦',
  '喜乐安康',
  '岁岁无忧',
  '人间烟火',
  '山海皆可平',
  '奔赴山海',
  '不负韶华',
  '星光璀璨',
  '温柔以待',
  '如约而至',
  '万象更新',
  '吉星高照',
  '财源滚滚',
  '花开富贵',
  '平安顺遂',
  '快乐常伴',
  '诸事顺意',
  '梦想成真',
  '向阳而生',
  '烟火向星辰',
];

const HERO_FONT = '"Ma Shan Zheng", "Long Cang", "STKaiti", "KaiTi", serif';
const DRIFT_FONT = '"Long Cang", "Kaiti SC", "STKaiti", "KaiTi", serif';

/**
 * Generates the layered 3D literary New Year blessing layout for SCATTER mode:
 * - 3 Hero centerpiece calligraphic phrases (staggered diagonally: 新年快乐 / {year} / 好运常在)
 * - 5 Featured flanking wishes
 * - 44 Poetic drifting phrases spanning a full 360-degree celestial shell
 */
export function buildBlessingLayout(year = '2027', customLines = []) {
  const cleanYear = String(year ?? '').replace(/\D+/g, '').slice(0, 4) || '2027';
  const items = [];

  // 1. Staggered hero centerpiece cluster framing the central 3D heart (+X is screen-left, -X is screen-right, -Z is closer)
  items.push(
    { id: 'hero-0', text: '新年快乐', tier: 'hero', pos: [5.4, 8.25, -1.6], scale: 1.32, roll: -0.025, phase: 0.2, orbitSpeed: 0.0, bobAmp: 0.14 },
    { id: 'hero-1', text: cleanYear, tier: 'hero', pos: [-5.1, 7.85, -1.8], scale: 1.50, roll: 0.0, phase: 1.4, orbitSpeed: 0.0, bobAmp: 0.12 },
    { id: 'hero-2', text: '好运常在', tier: 'hero', pos: [5.0, 0.95, -1.5], scale: 1.26, roll: 0.022, phase: 2.6, orbitSpeed: 0.0, bobAmp: 0.14 },
  );

  // 2. Featured flanking titles (wide framing around the staggered hero cluster)
  items.push(
    { id: 'feat-0', text: '平安喜乐', tier: 'featured', pos: [7.6, 7.2, -0.5], scale: 1.02, roll: -0.030, phase: 0.9, orbitSpeed: 0.022, bobAmp: 0.16 },
    { id: 'feat-1', text: '奉旨发财', tier: 'featured', pos: [-7.6, 7.2, -0.5], scale: 1.02, roll: 0.030, phase: 2.1, orbitSpeed: 0.022, bobAmp: 0.16 },
    { id: 'feat-2', text: '瑞羊迎春好前程', tier: 'featured', pos: [-4.8, 0.85, -1.3], scale: 0.94, roll: 0.0, phase: 3.3, orbitSpeed: 0.0, bobAmp: 0.10 },
    { id: 'feat-3', text: '岁岁常欢愉', tier: 'featured', pos: [8.2, 3.7, -0.3], scale: 0.90, roll: -0.022, phase: 4.5, orbitSpeed: 0.024, bobAmp: 0.16 },
    { id: 'feat-4', text: '年年皆胜意', tier: 'featured', pos: [-8.2, 3.7, -0.3], scale: 0.90, roll: 0.022, phase: 5.4, orbitSpeed: 0.024, bobAmp: 0.16 },
  );

  // 3. Drifting literary phrases (blend up to 4 unique concise custom lines <= 10 chars first)
  const pool = [...DEFAULT_SCATTER_PHRASES];
  const seen = new Set([
    ...items.map((x) => x.text),
    ...pool,
  ]);
  const sanitizedCustom = [];
  if (Array.isArray(customLines)) {
    for (const raw of customLines) {
      const text = String(raw ?? '').trim().replace(/\s+/g, ' ');
      if (!text || text.length > 10 || seen.has(text)) continue;
      seen.add(text);
      sanitizedCustom.push(text);
      if (sanitizedCustom.length >= 4) break;
    }
  }
  const driftTexts = [...sanitizedCustom, ...pool].slice(0, DEFAULT_SCATTER_PHRASES.length);
  const rng = new RNG(202703);
  const total = driftTexts.length;

  for (let i = 0; i < total; i++) {
    // Golden-angle azimuth spacing pushed outside inner hero sanctuary, faster cohesive swirl
    const az = i * 2.399963229728653 + rng.between(-0.16, 0.16);
    const radius = rng.between(7.8, 17.2);
    const yLayer = (i % 7) / 6;
    const y = -0.4 + yLayer * 11.0 + rng.between(-0.45, 0.45);
    const lenFactor = driftTexts[i].length >= 8 ? 1.04 : (driftTexts[i].length <= 4 ? 0.86 : 0.94);

    items.push({
      id: `drift-${i}`,
      text: driftTexts[i],
      tier: 'drift',
      pos: [Math.cos(az) * radius, clamp(y, -0.4, 10.6), Math.sin(az) * radius],
      scale: rng.between(0.62, 0.84) * lenFactor,
      roll: rng.between(-0.048, 0.048),
      phase: rng.between(0, TAU),
      orbitSpeed: rng.between(0.052, 0.105) * (i % 2 === 0 ? 1 : -1),
      bobAmp: rng.between(0.14, 0.30),
    });
  }

  return items;
}

const ATLAS_W = 2048;
const ATLAS_H = 1408;
const LARGE_W = 512;
const LARGE_H = 160;
const LARGE_COLS = 4;
const DRIFT_W = 384;
const DRIFT_H = 120;
const DRIFT_COLS = 5;
const DRIFT_Y0 = 320;

const BLESSING_VS = /* glsl */ `
uniform vec4 u_uvRect;
varying vec2 vUv;
void main() {
  vUv = vec2(mix(u_uvRect.x, u_uvRect.z, uv.x), mix(u_uvRect.y, u_uvRect.w, uv.y));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BLESSING_FS = /* glsl */ `
uniform sampler2D u_map;
uniform vec3 u_textColor;
uniform vec3 u_glowColor;
uniform float u_alpha;
uniform float u_time;
uniform float u_phase;
uniform float u_boost;
varying vec2 vUv;

void main() {
  if (u_alpha <= 0.004) discard;
  vec4 tex = texture2D(u_map, vUv);
  if (tex.a <= 0.008) discard;

  // White core strokes carry theme textColor; outer soft halo carries theme glowColor
  float core = smoothstep(0.45, 0.88, tex.a);
  float breath = 0.90 + 0.10 * sin(u_time * 1.45 + u_phase);
  vec3 col = mix(u_glowColor, u_textColor, core) * breath * u_boost;
  gl_FragColor = vec4(col, tex.a * u_alpha);
}
`;

function drawFourPointStar(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = size * 0.22;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? size : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class ScatterBlessings {
  constructor(initialTheme = null, renderer = null) {
    this.group = new THREE.Group();
    this.group.frustumCulled = false;

    this._renderer = renderer;
    this._atlasCanvas = null;
    this.atlasTexture = null;

    this.year = '2027';
    this.customLines = [];
    this.entries = [];
    this.currentAlpha = 0;
    this.focusDim = 1;
    this._disposed = false;

    this._textColor = new THREE.Color(initialTheme?.textColor || '#fdeef4');
    this._glowColor = new THREE.Color(initialTheme?.accent || '#f9b8cf');
    this._targetTextColor = this._textColor.clone();
    this._targetGlowColor = this._glowColor.clone();

    this._sharedUniforms = {
      u_map: { value: null },
      u_textColor: { value: this._textColor },
      u_glowColor: { value: this._glowColor },
      u_time: { value: 0 },
    };

    this._camPos = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._targetPos = new THREE.Vector3();
    this._targetQuat = new THREE.Quaternion();
    this._rollQuat = new THREE.Quaternion();
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._localRay = new THREE.Ray();
    this._inverse = new THREE.Matrix4();

    this.sharedPlane = new THREE.PlaneGeometry(1, 1);
    this._rebuildEntries();

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!this._disposed) this._redrawTextures();
      }).catch(() => {});
    }
  }

  warmUp(renderer = null) {
    if (renderer) this._renderer = renderer;
    if (this.atlasTexture && typeof this._renderer?.initTexture === 'function') {
      this._renderer.initTexture(this.atlasTexture);
    }
  }

  shouldRender() {
    return this.currentAlpha > 0.005;
  }

  setTheme(theme) {
    if (!theme) return;
    if (theme.textColor) this._targetTextColor.set(theme.textColor);
    if (theme.accent) this._targetGlowColor.set(theme.accent);
  }

  setYear(year) {
    const clean = String(year ?? '').replace(/\D+/g, '').slice(0, 4) || '2027';
    if (clean === this.year) return;
    this.year = clean;
    this._rebuildEntries();
  }

  setCustomLines(lines) {
    const next = Array.isArray(lines) ? lines.map((l) => String(l ?? '').trim()).filter(Boolean) : [];
    const prevKey = this.customLines.join('|');
    const nextKey = next.join('|');
    if (prevKey === nextKey) return;
    this.customLines = next;
    this._rebuildEntries();
  }

  _computeAtlasCell(meta, largeIndex, driftIndex) {
    const isLarge = meta.tier === 'hero' || meta.tier === 'featured';
    const w = isLarge ? LARGE_W : DRIFT_W;
    const h = isLarge ? LARGE_H : DRIFT_H;
    const x = isLarge
      ? (largeIndex % LARGE_COLS) * LARGE_W
      : (driftIndex % DRIFT_COLS) * DRIFT_W;
    const y = isLarge
      ? Math.floor(largeIndex / LARGE_COLS) * LARGE_H
      : DRIFT_Y0 + Math.floor(driftIndex / DRIFT_COLS) * DRIFT_H;
    const uvRect = new THREE.Vector4(
      (x + 1) / ATLAS_W,
      1 - (y + h - 1) / ATLAS_H,
      (x + w - 1) / ATLAS_W,
      1 - (y + 1) / ATLAS_H
    );
    return { x, y, w, h, uvRect };
  }

  _ensureAtlasCanvas() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    if (!this._atlasCanvas) {
      const canvas = document.createElement('canvas');
      if (!canvas) return null;
      canvas.width = ATLAS_W;
      canvas.height = ATLAS_H;
      this._atlasCanvas = canvas;
    }
    const ctx = this._atlasCanvas.getContext?.('2d');
    if (!ctx || typeof ctx.fillText !== 'function' || typeof ctx.strokeText !== 'function' || typeof ctx.measureText !== 'function') {
      return null;
    }
    return ctx;
  }

  _drawPhraseCell(ctx, meta, cell) {
    const { x, y, w, h } = cell;
    const isHero = meta.tier === 'hero';
    const isLarge = isHero || meta.tier === 'featured';
    const isNumeric = /^\d{4}$/.test(meta.text);
    const fontFamily = isHero ? HERO_FONT : DRIFT_FONT;
    const fontScale = h / (isLarge ? 200 : 160);
    let fontSize = (isHero
      ? (isNumeric ? 132 : 108)
      : (meta.tier === 'featured' ? (meta.text.length >= 6 ? 70 : 88) : (meta.text.length >= 8 ? 50 : 68))) * fontScale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${fontSize}px ${fontFamily}`;

    const maxTextW = w * 0.84;
    const measured = ctx.measureText(meta.text)?.width || 0;
    if (measured > maxTextW && measured > 0) {
      fontSize = Math.max(22, Math.floor(fontSize * (maxTextW / measured)));
      ctx.font = `400 ${fontSize}px ${fontFamily}`;
    }

    const cx = x + w * 0.5;
    const cy = y + h * 0.52;

    // 1. Soft outer luminous halo (absorbs theme glow color in fragment shader)
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.92)';
    ctx.shadowBlur = isHero ? 16 : 11;
    ctx.lineWidth = isHero ? 5 : 3.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.strokeText(meta.text, cx, cy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.fillText(meta.text, cx, cy);
    ctx.restore();

    // 2. Crisp calligraphic brushwork core
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(meta.text, cx, cy);
    ctx.restore();

    // 3. Delicate 4-point starlight sparkles tucked around hero & featured blessings
    if (isLarge) {
      const halfSpan = Math.min(w * 0.43, Math.max(w * 0.22, (ctx.measureText(meta.text)?.width || 0) * 0.56));
      drawFourPointStar(ctx, cx - halfSpan - 10 * fontScale, cy - fontSize * 0.36, (isHero ? 14 : 10) * fontScale, 'rgba(255,255,255,0.95)');
      drawFourPointStar(ctx, cx + halfSpan + 12 * fontScale, cy + fontSize * 0.30, (isHero ? 12 : 9) * fontScale, 'rgba(255,255,255,0.88)');
      if (isHero) {
        drawFourPointStar(ctx, cx + halfSpan - 16 * fontScale, cy - fontSize * 0.42, 7 * fontScale, 'rgba(255,255,255,0.78)');
      }
    }

    ctx.restore();
  }

  _uploadAtlas() {
    if (!this._atlasCanvas) return null;
    if (!this.atlasTexture) {
      const tex = new THREE.CanvasTexture(this._atlasCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      this.atlasTexture = tex;
      this._sharedUniforms.u_map.value = tex;
    }
    this.atlasTexture.needsUpdate = true;
    this.warmUp();
    return this.atlasTexture;
  }

  _clearEntries() {
    for (const entry of this.entries) {
      this.group.remove(entry.mesh);
      entry.material.dispose();
    }
    this.entries = [];
  }

  _rebuildEntries() {
    this._clearEntries();
    const layout = buildBlessingLayout(this.year, this.customLines);
    const ctx = this._ensureAtlasCanvas();
    if (ctx) ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);

    let largeIndex = 0;
    let driftIndex = 0;
    for (const meta of layout) {
      const isLarge = meta.tier === 'hero' || meta.tier === 'featured';
      const cell = this._computeAtlasCell(meta, largeIndex, driftIndex);
      if (isLarge) largeIndex++;
      else driftIndex++;
      if (ctx) this._drawPhraseCell(ctx, meta, cell);

      const material = new THREE.ShaderMaterial({
        uniforms: {
          u_map: this._sharedUniforms.u_map,
          u_textColor: this._sharedUniforms.u_textColor,
          u_glowColor: this._sharedUniforms.u_glowColor,
          u_time: this._sharedUniforms.u_time,
          u_uvRect: { value: cell.uvRect },
          u_alpha: { value: 0 },
          u_phase: { value: meta.phase },
          u_boost: { value: 1.0 },
        },
        vertexShader: BLESSING_VS,
        fragmentShader: BLESSING_FS,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
        blending: THREE.NormalBlending,
      });

      const aspect = cell.w / cell.h;
      const height = 1.65 * meta.scale;
      const mesh = new THREE.Mesh(this.sharedPlane, material);
      mesh.scale.set(height * aspect, height, 1);
      mesh.position.set(meta.pos[0], meta.pos[1], meta.pos[2]);
      mesh.renderOrder = meta.tier === 'hero' ? 3 : (meta.tier === 'featured' ? 2 : 1);
      mesh.frustumCulled = false;

      const baseRadius = Math.hypot(meta.pos[0], meta.pos[2]);
      const baseAngle = Math.atan2(meta.pos[2], meta.pos[0]);
      const baseHeight = 1.65 * meta.scale;
      this.group.add(mesh);
      this.entries.push({
        meta,
        cell,
        mesh,
        material,
        baseRadius,
        baseAngle,
        baseY: meta.pos[1],
        aspect,
        currentPos: new THREE.Vector3(meta.pos[0], meta.pos[1], meta.pos[2]),
        currentQuat: new THREE.Quaternion(),
        currentScale: baseHeight,
        currentAlpha: 0,
        currentBoost: 1.0,
        sortDepth: 0,
        isFocused: false,
      });
    }

    if (ctx) this._uploadAtlas();
  }

  _redrawTextures() {
    const ctx = this._ensureAtlasCanvas();
    if (!ctx) return;
    ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    for (const entry of this.entries) {
      this._drawPhraseCell(ctx, entry.meta, entry.cell);
    }
    this._uploadAtlas();
  }

  pickAtScreenPoint(camera, ndcX, ndcY) {
    if (!this.shouldRender() || !camera || Math.abs(ndcX) > 1 || Math.abs(ndcY) > 1) return null;
    camera.updateMatrixWorld();
    this._raycaster.setFromCamera(this._pointer.set(ndcX, ndcY), camera);
    let bestId = null;
    let bestDepth = Infinity;

    for (const entry of this.entries) {
      if (!entry.mesh.visible || entry.currentAlpha < 0.25) continue;
      entry.mesh.updateWorldMatrix(true, false);
      const matrix = entry.mesh.matrixWorld;
      const ray = this._localRay.copy(this._raycaster.ray).applyMatrix4(this._inverse.copy(matrix).invert());
      if (Math.abs(ray.direction.z) < 1e-5) continue;
      const t = -ray.origin.z / ray.direction.z;
      if (t <= 0) continue;
      ray.at(t, this._worldPos);
      if (Math.abs(this._worldPos.x) > 0.46 || Math.abs(this._worldPos.y) > 0.42) continue;

      const hitDepth = -this._worldPos.applyMatrix4(matrix).applyMatrix4(camera.matrixWorldInverse).z;
      if (hitDepth <= camera.near || hitDepth >= camera.far) continue;
      if (hitDepth < bestDepth) {
        bestDepth = hitDepth;
        bestId = entry.meta.id;
      }
    }
    return bestId ? { id: bestId, depth: bestDepth } : null;
  }

  update(dt, elapsed, camera, scatterFactor, introProgress, mode, portrait = false, focusedId = null, hoveredId = null) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    const k = 1 - Math.exp(-safeDt * 4.5);
    this._textColor.lerp(this._targetTextColor, k);
    this._glowColor.lerp(this._targetGlowColor, k);
    this._sharedUniforms.u_time.value = elapsed;

    const reveal = smoothstep(0.20, 0.88, scatterFactor) * smoothstep(0.65, 1.0, introProgress);
    const hasFocusedBlessing = mode === 'FOCUS' && Boolean(focusedId) && this.entries.some((e) => e.meta.id === focusedId);
    const targetFocusDim = mode === 'FOCUS' ? (hasFocusedBlessing ? 0.15 : 0.20) : 1.0;
    this.focusDim += (targetFocusDim - this.focusDim) * (1 - Math.exp(-safeDt * 6.0));
    this.currentAlpha = hasFocusedBlessing ? Math.max(reveal, this.focusDim) : reveal * this.focusDim;

    if (!this.shouldRender()) {
      this.group.visible = false;
      for (const entry of this.entries) {
        entry.mesh.visible = false;
        entry.currentAlpha = 0;
        entry.isFocused = false;
      }
      return;
    }
    this.group.visible = true;

    if (camera?.position) this._camPos.copy(camera.position);
    if (camera?.updateMatrixWorld) camera.updateMatrixWorld();
    if (camera?.getWorldDirection) camera.getWorldDirection(this._camDir);
    else this._camDir.set(0, 0, 1);

    const hasCameraMatrices = Boolean(camera?.matrixWorldInverse && camera?.projectionMatrix);
    const nearDist = camera?.near || 0.1;
    const farDist = camera?.far || 180;
    const fovRad = ((camera?.fov || 47) * Math.PI) / 180;
    const tanHalfFov = Math.tan(fovRad * 0.5);
    const camAspect = Math.max(0.55, camera?.aspect || 16 / 9);
    const portraitScale = portrait ? 0.82 : 1.0;
    const posSpeed = 1 - Math.exp(-safeDt * 6.4);
    const hoverSpeed = 1 - Math.exp(-safeDt * 11.0);
    const alphaSpeed = 1 - Math.exp(-safeDt * 7.2);

    for (const entry of this.entries) {
      const { meta, mesh, material, baseRadius, baseAngle, baseY, aspect } = entry;
      const isFocused = mode === 'FOCUS' && meta.id === focusedId;
      const isHovered = mode === 'SCATTER' && meta.id === hoveredId;

      const angle = baseAngle + elapsed * meta.orbitSpeed;
      const orbitX = Math.cos(angle) * baseRadius;
      const orbitZ = Math.sin(angle) * baseRadius;
      const orbitY = baseY + Math.sin(elapsed * 0.62 + meta.phase) * meta.bobAmp;

      let targetH = 1.65 * meta.scale * portraitScale;
      let targetAlpha = 0;
      let targetBoost = 1.0;

      if (isFocused) {
        // Zoom directly in front of camera (~58% viewport width / ~32% viewport height)
        const fitW = (targetH * aspect * 0.5) / (0.29 * tanHalfFov * camAspect);
        const fitH = (targetH * 0.5) / (0.16 * tanHalfFov);
        const focusDist = clamp(Math.max(fitW, fitH), 3.4, 12.0);
        this._targetPos.copy(this._camPos).addScaledVector(this._camDir, focusDist);
        if (camera?.quaternion) this._targetQuat.copy(camera.quaternion);
        targetAlpha = 1.0;
        targetBoost = 1.16;
      } else {
        this._targetPos.set(orbitX, orbitY, orbitZ);
        if (camera?.quaternion) {
          this._targetQuat.copy(camera.quaternion);
          this._rollQuat.setFromAxisAngle(this._zAxis, meta.roll + Math.sin(elapsed * 0.45 + meta.phase) * 0.015);
          this._targetQuat.multiply(this._rollQuat);
        }

        let depthFade = 1.0;
        if (meta.tier === 'drift') {
          this._worldPos.set(orbitX, orbitY, orbitZ);
          const dist = this._camPos.distanceTo(this._worldPos);
          depthFade = 0.28 + 0.72 * (1 - smoothstep(16.0, 38.0, dist));
          // Softly clear drifting phrases passing right behind/in front of the center hero cluster
          if (!isHovered && hasCameraMatrices && camera?.position && typeof camera.position.length === 'number') {
            this._worldPos.project(camera);
            const coreClear = Math.max(
              smoothstep(0.26, 0.48, Math.abs(this._worldPos.x)),
              smoothstep(0.44, 0.66, Math.abs(this._worldPos.y))
            );
            depthFade *= 0.14 + 0.86 * coreClear;
          }
        } else if (meta.tier === 'featured') {
          depthFade = 0.94;
        }

        if (isHovered) {
          targetH *= 1.14;
          targetAlpha = Math.max(reveal, reveal * depthFade * 1.18);
          targetBoost = 1.24;
        } else if (mode === 'FOCUS') {
          targetAlpha = reveal * 0.15 * depthFade;
        } else {
          targetAlpha = reveal * depthFade * (meta.tier === 'drift' ? 0.84 : 0.96);
        }
      }

      if (entry.currentAlpha <= 0.004 && !entry.isFocused) {
        entry.currentPos.copy(this._targetPos);
        entry.currentQuat.copy(this._targetQuat);
        entry.currentScale = targetH;
      } else {
        const rate = isFocused || isHovered ? posSpeed : (entry.isFocused ? posSpeed : hoverSpeed);
        entry.currentPos.lerp(this._targetPos, isFocused || entry.isFocused ? posSpeed : 1 - Math.exp(-safeDt * 9.0));
        entry.currentQuat.slerp(this._targetQuat, rate);
        entry.currentScale += (targetH - entry.currentScale) * (isHovered ? hoverSpeed : posSpeed);
      }

      entry.currentAlpha += (targetAlpha - entry.currentAlpha) * alphaSpeed;
      entry.currentBoost += (targetBoost - entry.currentBoost) * hoverSpeed;
      entry.isFocused = isFocused;

      let visible = isFocused || entry.currentAlpha > 0.004;
      if (visible && !isFocused && hasCameraMatrices) {
        const viewDepth = -this._projVec.copy(entry.currentPos).applyMatrix4(camera.matrixWorldInverse).z;
        this._worldPos.copy(entry.currentPos).project(camera);
        const inFrustum = viewDepth > nearDist
          && viewDepth < farDist
          && Math.abs(this._worldPos.x) <= 1.48
          && Math.abs(this._worldPos.y) <= 1.48;
        visible = inFrustum;
        if (visible) entry.sortDepth = viewDepth;
      } else if (visible) {
        if (isFocused) {
          entry.sortDepth = -2;
        } else if (camera?.matrixWorldInverse) {
          entry.sortDepth = -this._projVec.copy(entry.currentPos).applyMatrix4(camera.matrixWorldInverse).z;
        } else {
          entry.sortDepth = this._camPos.distanceTo(entry.currentPos);
        }
      }

      mesh.visible = visible;
      if (visible) {
        material.depthTest = !isFocused;
        mesh.position.copy(entry.currentPos);
        mesh.quaternion.copy(entry.currentQuat);
        mesh.scale.set(entry.currentScale * aspect, entry.currentScale, 1);
        const u = material.uniforms;
        u.u_alpha.value = entry.currentAlpha;
        u.u_boost.value = entry.currentBoost;
      }
    }
  }

  dispose() {
    this._disposed = true;
    this._clearEntries();
    if (this.atlasTexture) {
      this.atlasTexture.dispose();
      this.atlasTexture = null;
    }
    this._atlasCanvas = null;
    this._sharedUniforms.u_map.value = null;
    this.sharedPlane.dispose();
  }
}
