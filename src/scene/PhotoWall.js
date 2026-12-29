import * as THREE from 'three';
import { helixPoint } from './TreeParticles.js';
import {
  ORBIT_CENTER_Y,
  ORBIT_RADII,
  computeOrbitPosition,
  orbitSpeedForTier,
  trackCountForPhotos,
} from './RibbonMesh.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const GOLDEN_ANGLE = 2.399963229728653;
const TURN = Math.PI * 2;
const FLIP_SECONDS = 1.20;

/**
 * 3D 照片挂件墙：
 * - 运行在独立的 post-composite photoScene 中，材质 toneMapped = false，
 *   不受粒子 Bloom 泛光与色调映射影响，色彩真实通透。
 * - 当无可见照片时完全跳过渲染，零性能损耗。
 */
const SHAPE_ORDER = ['circle', 'heart', 'star', 'roundedRect'];

function buildSilhouetteShape(kind) {
  const shape = new THREE.Shape();
  if (kind === 'heart') {
    const segs = 48;
    for (let i = 0; i <= segs; i++) {
      const t = (i / segs) * TURN;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const x = hx / 33;
      const y = hy / 33 + 0.055;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    return shape;
  }
  if (kind === 'star') {
    const rOuter = 0.52;
    const rInner = 0.28;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? rOuter : rInner;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r - 0.015;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    return shape;
  }
  // roundedRect
  const h = 0.42;
  const r = 0.13;
  shape.moveTo(-h + r, -h);
  shape.lineTo(h - r, -h);
  shape.quadraticCurveTo(h, -h, h, -h + r);
  shape.lineTo(h, h - r);
  shape.quadraticCurveTo(h, h, h - r, h);
  shape.lineTo(-h + r, h);
  shape.quadraticCurveTo(-h, h, -h, h - r);
  shape.lineTo(-h, -h + r);
  shape.quadraticCurveTo(-h, -h, -h + r, -h);
  return shape;
}

function buildRimFromPoints(points, halfDepth = 0.022) {
  const n = points.length;
  const positions = [];
  const indices = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    positions.push(p.x, p.y, -halfDepth);
    positions.push(p.x, p.y, halfDepth);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createShapeFrameTexture(points, renderer) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext?.('2d', { colorSpace: 'srgb' }) || c.getContext?.('2d');
  if (ctx && typeof ctx.createLinearGradient === 'function' && points?.length) {
    const toPx = (p) => [size * 0.5 + (p.x / 1.24) * size, size * 0.5 - (p.y / 1.24) * size];
    const trace = () => {
      ctx.beginPath();
      points.forEach((p, idx) => {
        const [px, py] = toPx(p);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
    };
    ctx.save();
    ctx.shadowColor = 'rgba(255, 224, 152, 0.78)';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = 'rgba(255, 224, 152, 0.55)';
    ctx.lineWidth = 18;
    ctx.lineJoin = 'round';
    trace();
    ctx.stroke();
    ctx.restore();

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#f8dfaf');
    grad.addColorStop(0.28, '#d9a85b');
    grad.addColorStop(0.55, '#9d7236');
    grad.addColorStop(0.8, '#ebc587');
    grad.addColorStop(1, '#b17e3c');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 13;
    ctx.lineJoin = 'round';
    trace();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 244, 212, 0.85)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    trace();
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  return tex;
}

const DEMO_MEMORIES = [
  { id: 'demo-lantern', title: '岁末暖灯', sub: 'WARM LANTERNS', c0: '#2d1521', c1: '#8b3e2f', c2: '#f6c86e', motif: 'lantern' },
  { id: 'demo-firework', title: '星河烟火', sub: 'STARLIGHT SKY', c0: '#0d192e', c1: '#1e3c58', c2: '#ffd984', motif: 'firework' },
  { id: 'demo-hearth', title: '围炉夜话', sub: 'COZY NIGHT', c0: '#1f1612', c1: '#59331e', c2: '#f8be6f', motif: 'hearth' },
  { id: 'demo-journey', title: '奔赴新程', sub: 'NEW HORIZON', c0: '#0d221c', c1: '#1e5442', c2: '#f5d27a', motif: 'horizon' },
  { id: 'demo-joy', title: '岁岁常欢愉', sub: 'ETERNAL JOY', c0: '#23162b', c1: '#4f2c5c', c2: '#f7c5df', motif: 'blossom' },
  { id: 'demo-dawn', title: '新光启幕', sub: 'FIRST DAWN', c0: '#0e1d1e', c1: '#234c49', c2: '#ffe194', motif: 'moon' },
];

function paintMemoryCardCanvas(spec) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  if (!canvas) return null;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext?.('2d', { colorSpace: 'srgb' }) || canvas.getContext?.('2d');
  if (!ctx || typeof ctx.createLinearGradient !== 'function') return null;

  const bg = ctx.createLinearGradient(0, 0, size * 0.85, size);
  bg.addColorStop(0, spec.c0);
  bg.addColorStop(0.58, spec.c1);
  bg.addColorStop(1, '#120f17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Soft glowing core halo
  const glow = ctx.createRadialGradient(size * 0.5, size * 0.42, 12, size * 0.5, size * 0.42, 220);
  glow.addColorStop(0, spec.c2 + 'dd');
  glow.addColorStop(0.28, spec.c2 + '4d');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Delicate stardust bokeh
  let seed = spec.title.charCodeAt(0) * 137 + 91;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size * 0.88;
    const r = 1.2 + rand() * 3.8;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,248,220,0.82)' : spec.c2 + '99';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TURN);
    ctx.fill();
  }

  // Distinct minimalist artistic motif per memory card
  ctx.save();
  if (spec.motif === 'lantern') {
    for (const [lx, ly, lr] of [[190, 200, 34], [310, 175, 42], [250, 250, 28]]) {
      ctx.fillStyle = '#ffdf88';
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr * 0.72, lr, 0, 0, TURN);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,90,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, ly + lr);
      ctx.lineTo(lx, ly + lr + 22);
      ctx.stroke();
    }
  } else if (spec.motif === 'firework') {
    ctx.strokeStyle = spec.c2;
    ctx.lineWidth = 2.2;
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * TURN;
      ctx.globalAlpha = 0.45 + rand() * 0.5;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 16, 200 + Math.sin(a) * 16);
      ctx.lineTo(256 + Math.cos(a) * (88 + rand() * 38), 200 + Math.sin(a) * (88 + rand() * 38));
      ctx.stroke();
    }
  } else if (spec.motif === 'hearth') {
    ctx.fillStyle = '#fff0b8';
    ctx.beginPath();
    ctx.moveTo(256, 128);
    ctx.bezierCurveTo(306, 186, 304, 256, 256, 266);
    ctx.bezierCurveTo(208, 256, 206, 186, 256, 128);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,160,72,0.55)';
    ctx.beginPath();
    ctx.ellipse(256, 274, 96, 16, 0, 0, TURN);
    ctx.fill();
  } else if (spec.motif === 'horizon') {
    ctx.fillStyle = 'rgba(8, 20, 18, 0.65)';
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.quadraticCurveTo(130, 238, 260, 286);
    ctx.quadraticCurveTo(390, 224, 512, 312);
    ctx.lineTo(512, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff4c8';
    ctx.beginPath();
    ctx.arc(256, 226, 40, 0, TURN);
    ctx.fill();
  } else if (spec.motif === 'blossom') {
    ctx.fillStyle = 'rgba(255,220,238,0.88)';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TURN - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(256 + Math.cos(a) * 34, 208 + Math.sin(a) * 34, 24, 16, a, 0, TURN);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe59c';
    ctx.beginPath();
    ctx.arc(256, 208, 12, 0, TURN);
    ctx.fill();
  } else {
    ctx.fillStyle = '#fff6d6';
    ctx.beginPath();
    ctx.arc(256, 202, 58, 0, TURN);
    ctx.fill();
    ctx.fillStyle = spec.c1;
    ctx.beginPath();
    ctx.arc(278, 188, 52, 0, TURN);
    ctx.fill();
  }
  ctx.restore();

  // Warm inner border ring
  ctx.strokeStyle = 'rgba(255, 234, 184, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.43, 0, TURN);
  ctx.stroke();

  if (typeof ctx.fillText === 'function') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 248, 228, 0.96)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 12;
    ctx.font = '400 48px "Ma Shan Zheng", "Long Cang", "STKaiti", "KaiTi", serif';
    ctx.fillText(spec.title, size / 2, size * 0.72);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 230, 178, 0.72)';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(spec.sub, size / 2, size * 0.80);
  }
  return canvas;
}

export class PhotoWall {
  constructor(renderer) {
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.items = [];
    this.visible = true;
    this.anyOpacityVisible = false;
    this.themeAccent = new THREE.Color('#f9dda0');

    this._camDir = new THREE.Vector3();
    this._targetPos = new THREE.Vector3();
    this._lookDummy = new THREE.Object3D();
    this._orbitDummy = new THREE.Object3D();
    this._orbitLookAt = new THREE.Vector3();
    this._orbitPos = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._localRay = new THREE.Ray();
    this._inverse = new THREE.Matrix4();

    this.photoRadius = 0.46;
    this.frameSize = 1.24;
    this.sharedPhotoGeom = new THREE.CircleGeometry(this.photoRadius, 64);
    this.sharedBackGeom = this.sharedPhotoGeom.clone();
    const backUv = this.sharedBackGeom.getAttribute('uv');
    for (let i = 0; i < backUv.count; i++) backUv.setX(i, 1 - backUv.getX(i));
    this.sharedFrameGeom = new THREE.CircleGeometry(this.frameSize * 0.5, 64);
    this.sharedFrameTex = this._createLuminousRingTexture();
    this.sharedRimGeom = new THREE.CylinderGeometry(0.505, 0.505, 0.038, 64, 1, true);
    this.sharedRimGeom.rotateX(Math.PI / 2);

    this.shapeKits = {
      circle: {
        photoGeom: this.sharedPhotoGeom,
        backGeom: this.sharedBackGeom,
        frameGeom: this.sharedFrameGeom,
        frameTex: this.sharedFrameTex,
        rimGeom: this.sharedRimGeom,
      },
    };
    for (const kind of ['heart', 'star', 'roundedRect']) {
      const shape = buildSilhouetteShape(kind);
      const pts = shape.getPoints(48);
      const photoGeom = new THREE.ShapeGeometry(shape, 16);
      const posAttr = photoGeom.getAttribute('position');
      const uvAttr = photoGeom.getAttribute('uv');
      if (posAttr && uvAttr) {
        const uvSpan = kind === 'star' ? 1.04 : 0.96;
        for (let i = 0; i < posAttr.count; i++) {
          uvAttr.setXY(
            i,
            clamp(posAttr.getX(i) / uvSpan + 0.5, 0, 1),
            clamp(posAttr.getY(i) / uvSpan + 0.5, 0, 1)
          );
        }
        uvAttr.needsUpdate = true;
      }
      const backGeom = photoGeom.clone();
      const backUvAttr = backGeom.getAttribute('uv');
      for (let i = 0; i < backUvAttr.count; i++) {
        backUvAttr.setX(i, 1 - backUvAttr.getX(i));
      }
      const rimGeom = buildRimFromPoints(pts, 0.022);
      const frameGeom = new THREE.PlaneGeometry(this.frameSize, this.frameSize);
      const frameTex = createShapeFrameTexture(pts, this.renderer);
      this.shapeKits[kind] = { photoGeom, backGeom, frameGeom, frameTex, rimGeom };
    }
    this._sortList = [];
    this._layoutList = [];
  }

  hasVisiblePhotos() {
    return this.visible && this.items.length > 0;
  }

  getTrackCount() {
    return trackCountForPhotos(this.visible ? this.items.length : 0);
  }

  getUserItems() {
    return this.items.filter((it) => !it.isDemo);
  }

  clearDemoPhotos() {
    const kept = [];
    let removed = false;
    for (const item of this.items) {
      if (item.isDemo) {
        this._disposeItem(item);
        removed = true;
      } else {
        kept.push(item);
      }
    }
    if (removed) {
      this.items = kept;
      this._relayout();
    }
  }

  seedDefaultMemoryPhotos() {
    if (this.getUserItems().length > 0) return;
    if (this.items.some((it) => it.isDemo)) return;
    for (const spec of DEMO_MEMORIES) {
      const canvas = paintMemoryCardCanvas(spec);
      this.addPhoto({
        id: spec.id,
        dataUrl: '',
        isDemo: true,
        canvas,
      });
    }
  }

  shouldRender() {
    return this.hasVisiblePhotos() && this.anyOpacityVisible;
  }

  setVisible(val) {
    this.visible = Boolean(val);
    if (!this.visible) {
      this.anyOpacityVisible = false;
      this.group.visible = false;
    }
  }

  setThemeAccent(hexColor) {
    this.themeAccent.set(hexColor);
    const ringTint = new THREE.Color('#ffffff').lerp(this.themeAccent, 0.15);
    for (const item of this.items) {
      item.frameMat.color.copy(ringTint);
    }
  }

  _createLuminousRingTexture() {
    const size = 512;
    const cx = size / 2;
    const cy = size / 2;
    const rInner = this.photoRadius / this.frameSize * size - 2;
    const rOuter = 209;

    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d', { colorSpace: 'srgb' }) || c.getContext('2d');

    // 光晕从金属外沿起笔，圆内留给照片。
    const halo = ctx.createRadialGradient(cx, cy, rOuter - 1, cx, cy, 246);
    halo.addColorStop(0, 'rgba(255, 220, 151, 0.18)');
    halo.addColorStop(0.45, 'rgba(255, 210, 125, 0.06)');
    halo.addColorStop(1, 'rgba(255, 190, 80, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 246, 0, TURN);
    ctx.arc(cx, cy, rOuter - 1, 0, TURN);
    ctx.fill('evenodd');

    // 2. 亮眼金属流金圆环主体
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
    ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
    ctx.clip('evenodd');

    const goldGrad = ctx.createLinearGradient(cx - rOuter, cy - rOuter, cx + rOuter, cy + rOuter);
    goldGrad.addColorStop(0, '#f8dfaf');
    goldGrad.addColorStop(0.24, '#d9a85b');
    goldGrad.addColorStop(0.5, '#8f642f');
    goldGrad.addColorStop(0.76, '#ebc587');
    goldGrad.addColorStop(1, '#a27035');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(0, 0, size, size);

    // 圆环中部高亮流光带
    const ringMid = (rInner + rOuter) * 0.5;
    const sheen = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
    sheen.addColorStop(0, 'rgba(255, 237, 194, 0.12)');
    sheen.addColorStop(0.58, 'rgba(255, 242, 215, 0.31)');
    sheen.addColorStop(1, 'rgba(255, 232, 188, 0.10)');
    ctx.strokeStyle = sheen;
    ctx.lineWidth = rOuter - rInner;
    ctx.beginPath();
    ctx.arc(cx, cy, ringMid, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 3. 内外高光金边描线
    ctx.strokeStyle = 'rgba(255, 235, 190, 0.66)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 229, 179, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rInner + 2.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 242, 213, 0.58)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter - 5, -2.38, -1.72);
    ctx.stroke();

    const frameTex = new THREE.CanvasTexture(c);
    frameTex.colorSpace = THREE.SRGBColorSpace;
    frameTex.generateMipmaps = true;
    frameTex.minFilter = THREE.LinearMipmapLinearFilter;
    frameTex.magFilter = THREE.LinearFilter;
    frameTex.anisotropy = Math.min(8, this.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
    return frameTex;
  }

  addPhoto({ id, dataUrl, isDemo = false, canvas = null }) {
    if (!isDemo) {
      this.clearDemoPhotos();
    }
    if (this.items.some((it) => it.id === id)) return;

    const cardGroup = new THREE.Group();
    cardGroup.scale.setScalar(0.001);
    cardGroup.visible = false;

    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(16, this.renderer?.capabilities?.getMaxAnisotropy?.() || 8);

    if (canvas) {
      tex.image = canvas;
      tex.needsUpdate = true;
    } else {
      // 居中裁剪为正方形画布，确保各种宽高比照片都能完美填满圆形徽章
      const img = new Image();
      if (/^https?:\/\//i.test(dataUrl)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) * 0.5;
        const sy = (img.height - side) * 0.5;
        const outSize = Math.min(1024, Math.max(384, side));
        const sq = document.createElement('canvas');
        sq.width = outSize;
        sq.height = outSize;
        const sctx = sq.getContext('2d', { colorSpace: 'srgb' }) || sq.getContext('2d');
        if (sctx) {
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = 'high';
          sctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
          tex.image = sq;
        } else {
          tex.image = img;
        }
        tex.needsUpdate = true;
      };
      img.src = dataUrl;
    }

    const photoMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      toneMapped: false,
      depthWrite: false,
      depthTest: true,
    });
    const shapeKind = SHAPE_ORDER[this.items.length % SHAPE_ORDER.length];
    const kit = this.shapeKits[shapeKind] || this.shapeKits.circle;
    const photoMesh = new THREE.Mesh(kit.photoGeom, photoMat);
    photoMesh.position.z = 0.022;
    const coin = new THREE.Group();
    const metal = new THREE.MeshBasicMaterial({
      color: '#b88948',
      transparent: true,
      toneMapped: false,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    const rim = new THREE.Mesh(kit.rimGeom, metal);
    const back = new THREE.Mesh(kit.backGeom, photoMat);
    back.rotation.y = Math.PI;
    back.position.z = -photoMesh.position.z;

    const ringTint = new THREE.Color('#ffffff').lerp(this.themeAccent, 0.15);
    const frameMat = new THREE.MeshBasicMaterial({
      map: kit.frameTex,
      color: ringTint,
      transparent: true,
      opacity: 0,
      toneMapped: false,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    const frameMesh = new THREE.Mesh(kit.frameGeom, frameMat);

    coin.add(rim, frameMesh, back, photoMesh);
    cardGroup.add(coin);
    this.group.add(cardGroup);

    const seed = (this.items.length * 1.618 + 0.37) % 1;
    this.items.push({
      id,
      dataUrl,
      isDemo: Boolean(isDemo),
      shapeKind,
      orbitR: 6.1,
      orbitAngle: 0,
      orbitTier: 0,
      cardW: 1.10,
      cardH: 1.10,
      cardGroup,
      coin,
      rim,
      back,
      metal,
      frameMesh,
      photoMesh,
      photoMat,
      frameMat,
      tex,
      treeBase: new THREE.Vector3(),
      scatterBase: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      screenPos: new THREE.Vector2(),
      baseScreenPos: new THREE.Vector2(),
      screenRadius: 0,
      depth: 0,
      phase: seed * Math.PI * 2,
      isFocused: false,
      hasOrbitInit: false,
      flipTime: FLIP_SECONDS,
      flipStart: 0,
      currentOpacity: 0,
      sortDepth: 0,
    });

    this._relayout();
  }

  removePhoto(id) {
    const idx = this.items.findIndex((it) => it.id === id);
    if (idx === -1) return;
    const [item] = this.items.splice(idx, 1);
    this._disposeItem(item);
    if (this.items.length === 0) {
      this.anyOpacityVisible = false;
      this.group.visible = false;
      this._sortList.length = 0;
    } else {
      this._relayout();
    }
  }

  clear() {
    for (const item of this.items) {
      this._disposeItem(item);
    }
    this.items = [];
    this.anyOpacityVisible = false;
    this.group.visible = false;
    this._sortList.length = 0;
  }

  _disposeItem(item) {
    this.group.remove(item.cardGroup);
    item.tex.dispose();
    item.photoMat.dispose();
    item.frameMat.dispose();
    item.metal.dispose();
  }

  _relayout() {
    const total = this.items.length;
    if (!total) return;

    const tracks = Math.max(1, trackCountForPhotos(total));
    const baseCount = Math.floor(total / tracks);
    const extra = total % tracks;
    let cursor = 0;
    for (let tier = 0; tier < tracks; tier++) {
      const tierCount = baseCount + (tier < extra ? 1 : 0);
      const r = ORBIT_RADII[tier];
      for (let slot = 0; slot < tierCount; slot++) {
        const item = this.items[cursor++];
        const a = (slot / tierCount) * TURN + 0.35 + tier * 0.55;
        item.orbitR = r;
        item.orbitAngle = a;
        item.orbitTier = tier;
        computeOrbitPosition(r, a, item.treeBase);
        if (!item.hasOrbitInit) {
          item.cardGroup.position.copy(item.treeBase);
        }
      }
    }

    for (let i = 0; i < total; i++) {
      const item = this.items[i];
      // 星云态画廊环布局
      const sa = (i / total) * Math.PI * 2 + 0.4;
      const sr = 6.8 + (i % 3) * 1.5;
      const sy = 2.2 + ((i * 0.618) % 1) * 5.0;
      item.scatterBase.set(sr * Math.cos(sa), sy, sr * Math.sin(sa));
    }
  }

  pickNearestToScreenPoint(camera, ndcX = 0, ndcY = 0, excludeId = null, maxDist = Infinity) {
    if (!this.items.length) return null;
    let bestId = null;
    let bestDist = Infinity;

    for (const item of this.items) {
      if (this.items.length > 1 && item.id === excludeId) continue;
      if (Number.isFinite(maxDist) && !item.cardGroup.visible) continue;
      item.cardGroup.getWorldPosition(this._worldPos);
      this._projVec.copy(this._worldPos).project(camera);
      // 过滤相机背面的点
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;
      const d = Math.hypot(this._projVec.x - ndcX, this._projVec.y - ndcY);
      if (d <= maxDist && d < bestDist) {
        bestDist = d;
        bestId = item.id;
      }
    }
    return bestId || (Number.isFinite(maxDist) ? null : this.items[0].id);
  }

  focusFlipRemaining(photoId) {
    const item = this.items.find((photo) => photo.id === photoId);
    if (!item) return 0;
    return item.isFocused ? FLIP_SECONDS - item.flipTime : FLIP_SECONDS;
  }

  pickAtScreenPoint(camera, ndcX, ndcY, viewportHeight, padding = 0, occlusionDepth = Infinity) {
    if (!this.shouldRender() || Math.abs(ndcX) > 1 || Math.abs(ndcY) > 1) return null;
    camera.updateMatrixWorld();
    this._raycaster.setFromCamera(this._pointer.set(ndcX, ndcY), camera);
    const focalHeight = camera.projectionMatrix.elements[5] * viewportHeight * 0.5;
    let directId = null;
    let nearest = Infinity;
    let edgeId = null;
    let ambiguousEdge = false;

    for (const item of this.items) {
      if (!item.cardGroup.visible || item.currentOpacity < 0.16) continue;
      item.photoMesh.updateWorldMatrix(true, false);
      const matrix = item.photoMesh.matrixWorld;
      const viewDepth = -this._worldPos.setFromMatrixPosition(matrix).applyMatrix4(camera.matrixWorldInverse).z;
      if (viewDepth <= camera.near || viewDepth >= camera.far) continue;

      // 在徽章自己的平面内测半径，跟随实际缩放、角度及远近。
      const ray = this._localRay.copy(this._raycaster.ray).applyMatrix4(this._inverse.copy(matrix).invert());
      if (Math.abs(ray.direction.z) < 1e-5) continue;
      const t = -ray.origin.z / ray.direction.z;
      if (t <= 0) continue;
      ray.at(t, this._worldPos);
      const radius = Math.hypot(this._worldPos.x, this._worldPos.y);
      if (Number.isFinite(occlusionDepth)) {
        const hitDepth = -this._worldPos.applyMatrix4(matrix).applyMatrix4(camera.matrixWorldInverse).z;
        if (hitDepth > occlusionDepth) continue;
      }
      const scale = item.cardGroup.scale.x;
      const distance = t * scale;
      if (radius <= this.photoRadius && distance < nearest) {
        directId = item.id;
        nearest = distance;
      } else if (padding && radius > this.photoRadius &&
        radius <= this.photoRadius + (padding * viewDepth) / (focalHeight * scale)) {
        ambiguousEdge ||= edgeId !== null;
        edgeId = item.id;
      }
    }
    return directId || (ambiguousEdge ? null : edgeId);
  }

  _spaceCards(camera, morph, scale, tanHalfFov) {
    // 保留 3D 轨道深度，用相机平面的小幅偏移给相邻圆片腾出间距。
    const layout = this._layoutList;
    layout.length = 0;
    const aspect = camera.aspect;
    const compact = aspect < 0.9;
    let fitX = 1;
    let fitY = compact ? 1.22 : 1;
    for (const item of this.items) {
      item.depth = -this._projVec.copy(item.targetPos).applyMatrix4(camera.matrixWorldInverse).z;
      if (item.depth <= camera.near) continue;
      const halfHeight = item.depth * tanHalfFov;
      this._projVec.copy(item.targetPos).project(camera);
      item.screenPos.set(this._projVec.x * aspect, this._projVec.y);
      item.screenRadius = Math.min(0.28, this.frameSize * 0.44 * scale / halfHeight);
      if (compact) {
        const margin = item.screenRadius + 0.025;
        fitX = Math.min(fitX, (aspect - margin) / Math.max(0.01, Math.abs(item.screenPos.x)));
        fitY = Math.min(fitY, (0.84 - margin) / Math.max(0.01, Math.abs(item.screenPos.y)));
      } else if (Math.abs(item.screenPos.x) > aspect || Math.abs(item.screenPos.y) > 1) {
        continue;
      }
      item.baseScreenPos.copy(item.screenPos);
      layout.push(item);
    }

    for (const item of layout) {
      item.screenPos.x *= Math.max(0, fitX);
      item.screenPos.y *= fitY;
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < layout.length; i++) {
        const a = layout[i];
        for (let j = i + 1; j < layout.length; j++) {
          const b = layout[j];
          const dx = b.screenPos.x - a.screenPos.x;
          const dy = b.screenPos.y - a.screenPos.y;
          const gap = a.screenRadius + b.screenRadius + 0.026;
          const distance = Math.hypot(dx, dy);
          if (distance >= gap) continue;
          const push = (gap - distance) * 0.5;
          const x = distance > 1e-6 ? dx / distance * push : push;
          const y = distance > 1e-6 ? dy / distance * push : 0;
          a.screenPos.x = clamp(a.screenPos.x - x, -aspect + a.screenRadius, aspect - a.screenRadius);
          a.screenPos.y = clamp(a.screenPos.y - y, -1 + a.screenRadius, 1 - a.screenRadius);
          b.screenPos.x = clamp(b.screenPos.x + x, -aspect + b.screenRadius, aspect - b.screenRadius);
          b.screenPos.y = clamp(b.screenPos.y + y, -1 + b.screenRadius, 1 - b.screenRadius);
        }
      }
    }

    this._camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    this._camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    for (const item of layout) {
      const worldFactor = item.depth * tanHalfFov * morph;
      item.targetPos.addScaledVector(this._camRight, (item.screenPos.x - item.baseScreenPos.x) * worldFactor);
      item.targetPos.addScaledVector(this._camUp, (item.screenPos.y - item.baseScreenPos.y) * worldFactor);
    }
  }

  update(dt, elapsed, camera, mode, focusedId, scatterFactor, introProgress, hoveredId = null, hiddenForCountdown = false) {
    if (!this.hasVisiblePhotos()) {
      this.anyOpacityVisible = false;
      this.group.visible = false;
      this._sortList.length = 0;
      return;
    }

    const introReveal = smoothstep(0.74, 0.98, introProgress);
    if (introReveal <= 0.001) {
      for (const item of this.items) item.hasOrbitInit = false;
      this.anyOpacityVisible = false;
      this.group.visible = false;
      this._lastIntroProgress = introProgress;
      return;
    }
    this.group.visible = true;

    const morph = smoothstep(0.0, 1.0, scatterFactor);
    const orbitUnfurl = 0.32 + 0.68 * smoothstep(0.36, 0.92, introProgress);
    const scatterReveal = smoothstep(0.18, 0.72, scatterFactor);
    const spinScatter = elapsed * 0.025;
    const cosS = Math.cos(spinScatter);
    const sinS = Math.sin(spinScatter);

    camera.updateMatrixWorld();
    camera.getWorldDirection(this._camDir);
    const fovRad = (camera.fov * Math.PI) / 180;
    const tanHalfFov = Math.tan(fovRad * 0.5);
    let maxOpacity = 0;
    this._sortList.length = 0;
    const baseScatterSize = camera.aspect >= 0.9 ? 1.85 : 1.38;
    const orbitScale = (camera.aspect >= 0.9 ? 0.94 : 0.77) * introReveal
      * clamp(Math.sqrt(8 / Math.max(1, this.items.length)), 0.76, 1.0);
    const galleryScale = (0.05 + baseScatterSize * scatterReveal) * introReveal
      * Math.min(1, 0.80 + camera.aspect * 0.20)
      * clamp(Math.sqrt(14 / this.items.length), 0.72, 1);

    for (const item of this.items) {
      const floatPhase = elapsed * 0.65 + item.phase;
      // 严格沿着倾斜椭圆轨道运动，与时间沙漏周围的金色光环完全共面
      const a = item.orbitAngle + elapsed * orbitSpeedForTier(item.orbitTier || 0);
      computeOrbitPosition((item.orbitR || ORBIT_RADII[0]) * orbitUnfurl, a, this._orbitPos);
      const tx = this._orbitPos.x;
      const ty = this._orbitPos.y;
      const tz = this._orbitPos.z;

      const sx = item.scatterBase.x * cosS - item.scatterBase.z * sinS + Math.cos(floatPhase * 0.73) * 0.18;
      const sz = item.scatterBase.x * sinS + item.scatterBase.z * cosS;
      const sy = item.scatterBase.y + Math.sin(floatPhase) * 0.20;
      item.targetPos.set(tx + (sx - tx) * morph, ty + (sy - ty) * morph, tz + (sz - tz) * morph);
    }
    if (scatterReveal > 0.01) this._spaceCards(camera, morph, galleryScale, tanHalfFov);

    for (const item of this.items) {
      const isFocused = mode === 'FOCUS' && item.id === focusedId;
      const isHovered = (mode === 'SCATTER' || mode === 'TREE') && item.id === hoveredId;
      const targetScale = isFocused ? 1 : (orbitScale + (galleryScale - orbitScale) * morph);
      const viewDepthNow = -this._projVec.copy(item.targetPos).applyMatrix4(camera.matrixWorldInverse).z;
      const depthNorm = clamp((viewDepthNow - 14.0) / 18.0, 0, 1);
      const orbitOpacity = 0.74 - 0.24 * depthNorm;
      const baseOpacity = isHovered ? 0.96 : (orbitOpacity + (1.0 - orbitOpacity) * morph);
      const targetOpacity = hiddenForCountdown
        ? 0
        : (isFocused ? 1 : (mode === 'FOCUS' ? 0.16 : baseOpacity) * introReveal);
      const targetPos = this._targetPos.copy(item.targetPos);

      if (isFocused) {
        // 聚焦照片尺寸调整为原来的 80%（约占屏幕 51% 高度 / 59% 宽度）
        const fitW = (item.cardW * 0.5) / (0.59 * tanHalfFov * Math.max(0.55, camera.aspect));
        const fitH = (item.cardH * 0.5) / (0.51 * tanHalfFov);
        const focusDist = clamp(Math.max(fitW, fitH), 1.65, 5.8);

        targetPos.copy(camera.position).addScaledVector(this._camDir, focusDist);
        if (!item.isFocused) {
          item.flipTime = 0;
          item.flipStart = item.coin.rotation.y % TURN;
        }
      }
      item.isFocused = isFocused;
      if (item.flipTime < FLIP_SECONDS) {
        item.flipTime = Math.min(FLIP_SECONDS, item.flipTime + dt);
        const t = item.flipTime / FLIP_SECONDS;
        const end = (2 + Math.ceil(item.flipStart / TURN)) * TURN;
        item.coin.rotation.y = THREE.MathUtils.lerp(item.flipStart, end, smoothstep(0, 1, t));
        item.coin.rotation.z = 0.12 * Math.sin(Math.PI * t);
      }

      this._lookDummy.position.copy(targetPos);
      this._lookDummy.lookAt(camera.position);
      if (!isFocused && morph > 0.01) this._lookDummy.rotateZ(0.037 * morph * Math.sin(elapsed * 0.65 + item.phase));

      if (!isFocused && !isHovered && morph < 0.99) {
        // 沙漏环绕态保持端正微侧的立体朝向，不随意晃动倾斜
        this._orbitDummy.position.copy(targetPos);
        this._orbitLookAt.set(
          targetPos.x * 0.25 + camera.position.x * 0.75,
          ORBIT_CENTER_Y * 0.25 + camera.position.y * 0.75,
          targetPos.z * 0.25 + camera.position.z * 0.75
        );
        this._orbitDummy.lookAt(this._orbitLookAt);
        this._orbitDummy.quaternion.slerp(this._lookDummy.quaternion, morph);
        this._lookDummy.quaternion.copy(this._orbitDummy.quaternion);
      }

      const posSpeed = 1 - Math.exp(-dt * (isFocused ? 6.2 : 5.5));
      if (!item.hasOrbitInit) {
        item.cardGroup.position.copy(targetPos);
        item.cardGroup.quaternion.copy(this._lookDummy.quaternion);
        item.cardGroup.scale.setScalar(targetScale);
        item.hasOrbitInit = true;
      } else if (mode === 'TREE' && morph < 0.002 && !isFocused) {
        if (item.cardGroup.position.distanceToSquared(targetPos) < 0.16 || introProgress < 0.99 || (this._lastIntroProgress ?? 0) < 0.99) {
          item.cardGroup.position.copy(targetPos);
        } else {
          item.cardGroup.position.lerp(targetPos, 1 - Math.exp(-dt * 9.0));
        }
        item.cardGroup.quaternion.slerp(this._lookDummy.quaternion, posSpeed);
        const curScale = item.cardGroup.scale.x;
        const nextScale = curScale + (targetScale - curScale) * posSpeed;
        item.cardGroup.scale.setScalar(nextScale);
      } else {
        item.cardGroup.position.lerp(targetPos, posSpeed);
        item.cardGroup.quaternion.slerp(this._lookDummy.quaternion, posSpeed);
        const curScale = item.cardGroup.scale.x;
        const nextScale = curScale + (targetScale - curScale) * posSpeed;
        item.cardGroup.scale.setScalar(nextScale);
      }

      const opSpeed = hiddenForCountdown ? (1 - Math.exp(-dt * 18)) : (1 - Math.exp(-dt * 8));
      item.currentOpacity += (targetOpacity - item.currentOpacity) * opSpeed;
      if (targetOpacity === 0 && item.currentOpacity < 0.01) {
        item.currentOpacity = 0;
      }
      if (hiddenForCountdown && item.currentOpacity === 0) {
        item.hasOrbitInit = false;
      }

      const visibleCard = item.currentOpacity > 0.004;
      item.cardGroup.visible = visibleCard;
      if (visibleCard) {
        item.photoMat.opacity = item.currentOpacity;
        item.metal.opacity = item.currentOpacity;
        item.frameMat.opacity += (item.currentOpacity * (isHovered ? 1 : 0.88) - item.frameMat.opacity) * (1 - Math.exp(-dt * 12));
        item.sortDepth = isFocused ? -1 : -this._projVec.copy(item.cardGroup.position).applyMatrix4(camera.matrixWorldInverse).z;
        this._sortList.push(item);
        maxOpacity = Math.max(maxOpacity, item.currentOpacity);
      }
    }

    // 按相机深度由远到近叠放，聚焦照片始终在最上层。
    if (this._sortList.length > 0) {
      this._sortList.sort((a, b) => b.sortDepth - a.sortDepth);
      for (let i = 0; i < this._sortList.length; i++) {
        const it = this._sortList[i];
        const order = i * 4;
        it.rim.renderOrder = order;
        it.frameMesh.renderOrder = order + 1;
        it.back.renderOrder = order + 2;
        it.photoMesh.renderOrder = order + 3;
      }
    }

    this.anyOpacityVisible = maxOpacity > 0.004;
    this.group.visible = this.anyOpacityVisible;
    this._lastIntroProgress = introProgress;
  }

  dispose() {
    this.clear();
    this.sharedPhotoGeom.dispose();
    this.sharedBackGeom.dispose();
    this.sharedFrameGeom.dispose();
    this.sharedFrameTex.dispose();
    this.sharedRimGeom.dispose();
    for (const kind of ['heart', 'star', 'roundedRect']) {
      const kit = this.shapeKits?.[kind];
      if (!kit) continue;
      kit.photoGeom.dispose();
      kit.backGeom.dispose();
      kit.frameGeom.dispose();
      kit.frameTex.dispose();
      kit.rimGeom.dispose();
    }
  }
}
