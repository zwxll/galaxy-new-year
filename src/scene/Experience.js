import * as THREE from 'three';
import { THEMES, QUALITY_PRESETS } from '../config/themes.js';
import { TreeParticles } from './TreeParticles.js';
import { RibbonMesh } from './RibbonMesh.js';
import { SparkBurst } from './SparkBurst.js';
import { ShootingStar } from './ShootingStar.js';
import { PhotoWall } from './PhotoWall.js';
import { PhotoFireworks } from './PhotoFireworks.js';
import { OpeningCountdown, OPENING_DURATION, OPENING_IMPACT_T } from './OpeningCountdown.js';
import { ScatterBlessings } from './ScatterBlessings.js';
import { canvasPoint, isLandscapeRotated } from '../ui/MobileLandscape.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const HOURGLASS_RISE_T = OPENING_IMPACT_T - 0.15;
const FIREWORK_COUNTDOWN_END = 3.46;

const QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const EXTRACT_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform float u_threshold;
varying vec2 vUv;

vec3 safeRgb(vec3 c, float limit) {
  float r = (c.r >= 0.0 && c.r < 1e4) ? min(c.r, limit) : 0.0;
  float g = (c.g >= 0.0 && c.g < 1e4) ? min(c.g, limit) : 0.0;
  float b = (c.b >= 0.0 && c.b < 1e4) ? min(c.b, limit) : 0.0;
  return vec3(r, g, b);
}

void main() {
  vec3 c = safeRgb(texture2D(u_scene, vUv).rgb, 24.0);
  gl_FragColor = vec4(max(c - vec3(u_threshold), vec3(0.0)), 1.0);
}
`;

const BLUR_FS = /* glsl */ `
uniform sampler2D u_tex;
uniform vec2 u_step;
varying vec2 vUv;

vec3 safeRgb(vec3 c, float limit) {
  float r = (c.r >= 0.0 && c.r < 1e4) ? min(c.r, limit) : 0.0;
  float g = (c.g >= 0.0 && c.g < 1e4) ? min(c.g, limit) : 0.0;
  float b = (c.b >= 0.0 && c.b < 1e4) ? min(c.b, limit) : 0.0;
  return vec3(r, g, b);
}

void main() {
  vec3 c = safeRgb(texture2D(u_tex, vUv).rgb, 24.0) * 0.2270270;
  c += safeRgb(texture2D(u_tex, vUv + u_step * 1.3846154).rgb, 24.0) * 0.3162162;
  c += safeRgb(texture2D(u_tex, vUv - u_step * 1.3846154).rgb, 24.0) * 0.3162162;
  c += safeRgb(texture2D(u_tex, vUv + u_step * 3.2307692).rgb, 24.0) * 0.0702703;
  c += safeRgb(texture2D(u_tex, vUv - u_step * 3.2307692).rgb, 24.0) * 0.0702703;
  gl_FragColor = vec4(safeRgb(c, 24.0), 1.0);
}
`;

const COMPOSITE_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform float u_bloomStrength;
uniform float u_exposure;
uniform float u_aspect;
uniform vec3 u_skyBase;
uniform vec3 u_skyGlow;
uniform vec3 u_floorHaze;
uniform vec3 u_auroraA;
uniform vec3 u_auroraB;
uniform vec3 u_nebulaA;
uniform vec3 u_nebulaB;
uniform float u_scatter;
uniform float u_yaw;
uniform float u_intro;
uniform float u_openingGlow;
uniform float u_time;
varying vec2 vUv;

vec3 safeRgb(vec3 c, float limit) {
  float r = (c.r >= 0.0 && c.r < 1e4) ? min(c.r, limit) : 0.0;
  float g = (c.g >= 0.0 && c.g < 1e4) ? min(c.g, limit) : 0.0;
  float b = (c.b >= 0.0 && c.b < 1e4) ? min(c.b, limit) : 0.0;
  return vec3(r, g, b);
}

void main() {
  vec3 sceneCol = safeRgb(texture2D(u_scene, vUv).rgb, 32.0);
  vec3 bloomCol = safeRgb(texture2D(u_bloom, vUv).rgb, 32.0);
  vec3 hdr = sceneCol + bloomCol * u_bloomStrength;
  vec3 color = vec3(1.0) - exp(-max(hdr, vec3(0.0)) * u_exposure);
  color = pow(max(color, vec3(0.0001)), vec3(1.04));

  vec2 uv = (vUv - 0.5) * vec2(u_aspect, 1.0);
  vec3 sky = u_skyBase + u_skyGlow * 0.50 * exp(-dot(uv, uv) * 1.45);
  vec2 floorCloud = uv - vec2(0.0, -0.34);
  float haze = exp(-((floorCloud.x * floorCloud.x) / 0.21 + (floorCloud.y * floorCloud.y) / 0.045));
  sky += u_floorHaze * 0.30 * haze;

  sky = sky / (1.0 + sky * 0.35);
  if (u_openingGlow > 0.002) {
    // Deep emerald green-gold aurora curtains above warm jade & gold mist (opening only, softened glare).
    float x = vUv.x * 2.0 - 1.0;
    float y = uv.y;
    float t = u_time * 0.32;
    float fold = x + 0.04 * sin(9.0*x + t) + 0.022 * sin(19.0*x - t) + y * 0.08;
    float base = 0.01 + 0.065 * sin(5.0*fold - t) + 0.024 * cos(13.0*fold + t);
    float dy = y - base;
    float rays = 0.50 + 0.23 * sin(42.0*fold + t) + 0.17 * cos(95.0*fold) + 0.10 * sin(185.0*fold);
    float veil = smoothstep(-0.09, 0.045, dy) * exp(-max(dy, 0.0)*5.2);
    vec3 curtain = mix(vec3(0.04, 0.36, 0.20), vec3(0.44, 0.34, 0.08), smoothstep(0.06, 0.29, dy));
    float edges = smoothstep(0.05, 0.6, abs(x));
    float h = y + 0.21 + 0.085 * sin(3.4*x + 0.6) - 0.04 * cos(t + 6.0*x);
    vec3 hazeTint = mix(vec3(0.05, 0.28, 0.14), vec3(0.46, 0.30, 0.07), smoothstep(-0.3, 0.3, x));
    vec3 night = sky * 0.48 + curtain * veil * (0.18 + 0.72 * rays) * (0.24 + 0.76 * edges) * 0.72;
    night += hazeTint * exp(-45.0 * h * h) * (0.15 + 0.42 * edges) * 0.72;
    night += vec3(0.05, 0.20, 0.11) * exp(-9.0 * x * x - 34.0 * (y - 0.33) * (y - 0.33)) * 0.72;
    sky = mix(sky, night, u_openingGlow);
  }
  // Keep bright foreground subjects (Golden Ram, fireworks, countdown digits) rich & saturated instead of washed out by sky
  float sceneLum = dot(color, vec3(0.299, 0.587, 0.114));
  sky *= 1.0 - 0.68 * smoothstep(0.06, 0.52, sceneLum) * u_openingGlow;
  float vig = 1.0 - 0.28 * smoothstep(0.28, 1.32, length(uv));
  vec3 finalCol = (color + sky) * vig;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(u_time * 13.7) * 64.0, vec2(0.06711056, 0.00583715))));
  finalCol += (ign - 0.5) * (1.35 / 255.0);
  gl_FragColor = vec4(max(finalCol, vec3(0.0)), 1.0);
}
`;

export class Experience {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onStatus = options.onStatus || (() => {});
    this.onError = options.onError || (() => {});
    this.onSpark = options.onSpark || (() => {});
    this.onCanvasTap = options.onCanvasTap || (() => {});
    this.onIntroStart = options.onIntroStart || (() => {});
    this.onIntroReveal = options.onIntroReveal || (() => {});
    this.onIntroComplete = options.onIntroComplete || (() => {});
    this.onFocusChange = options.onFocusChange || (() => {});
    this.onReticleUpdate = options.onReticleUpdate || (() => {});
    this.onPhotoFireworksChange = options.onPhotoFireworksChange || (() => {});
    this.onCrownBurst = options.onCrownBurst || (() => {});
    this.onFirstFrame = options.onFirstFrame || (() => {});
    this.onFireworkSound = options.onFireworkSound || (() => {});
    this.onCountdownTick = options.onCountdownTick || (() => {});
    this.onOpeningImpact = options.onOpeningImpact || (() => {});
    this.onOpeningProgress = options.onOpeningProgress || (() => {});
    this.playFireworkFinale = options.playFireworkFinale || (complete => complete());

    this.mobile =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) < 650;

    this.quality = 'medium';
    this.themeId = 'classicEmerald';
    this.targetTheme = THEMES[this.themeId];

    this.lerpState = {
      palette: this.targetTheme.palette.map((c) => new THREE.Vector3(...c)),
      ageColor: new THREE.Vector3(...(this.targetTheme.ageColor || [3.45, 0.92, 1.32])),
      starBody: new THREE.Vector3(...this.targetTheme.starBody),
      starCore: new THREE.Vector3(...this.targetTheme.starCore),
      skyBase: new THREE.Vector3(...this.targetTheme.skyBase),
      skyGlow: new THREE.Vector3(...this.targetTheme.skyGlow),
      floorHaze: new THREE.Vector3(...this.targetTheme.floorHaze),
      auroraA: new THREE.Vector3(...(this.targetTheme.auroraA || [0.06, 0.34, 0.32])),
      auroraB: new THREE.Vector3(...(this.targetTheme.auroraB || [0.24, 0.14, 0.42])),
      nebulaA: new THREE.Vector3(...(this.targetTheme.nebulaA || [0.42, 0.15, 0.32])),
      nebulaB: new THREE.Vector3(...(this.targetTheme.nebulaB || [0.38, 0.25, 0.11])),
      ribbonColor: new THREE.Vector3(...this.targetTheme.ribbonColor),
    };

    this.mode = 'TREE';
    this.modeBeforeFocus = 'TREE';
    this.focusedPhotoId = null;
    this.hoveredPhotoId = null;
    this.focusedBlessingId = null;
    this.hoveredBlessingId = null;
    this.photoFocusFromPinch = false;
    this.photoReleaseAt = Infinity;
    this.gesturePerformanceMode = false;
    this._handAim = new THREE.Vector2();
    this._reticleVisible = false;
    this._handDetected = false;
    this._handSmoothX = null;
    this._handSmoothY = null;
    this._handMovingX = false;
    this._handMovingY = false;
    this.scatterFactor = 0;
    this.countdownElapsed = null;
    this._lastCountdownDigit = null;
    this.fireworkCountdown = false;
    this.yearTransitionProgress = 0;
    this.yearTransitionActive = false;
    this.yearTransitionDuration = 4.2;
    this.finaleActive = false;
    this._finaleFrameToggle = false;
    this.autoRotate = true;

    this.introDuration = 4.2;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introStarBurstDone = false;
    this.introUiRevealed = false;
    this.introCompleted = false;
    this.openingElapsed = 0;
    this.openingHeld = Boolean(options.holdOpening);
    this.openingActive = !this.openingHeld && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    this.openingImpactDone = false;

    const baseDist = this._defaultDistance();
    this.yaw = -Math.PI * 0.85;
    this.pitch = 0.20;
    this.distance = baseDist * 1.22;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = baseDist;
    this.lastPortrait = this._isPortraitPhone();

    this.elapsed = 0;
    this.lastTs = 0;
    this._firstFrameEmitted = false;
    this.active = true;
    this.rafId = 0;
    this.renderW = 0;
    this.renderH = 0;

    // FPS 统计
    this.fpsFrames = 0;
    this.fpsWindowStart = performance.now();
    this.currentFps = 0;

    this.dragging = new Map();
    this.lastPinchDist = 0;
    this.pointerDownMeta = null;

    this._tmpVec = new THREE.Vector3();
    this._crownVec = new THREE.Vector3(0, 9.05, 0);
    this._impactVec = new THREE.Vector3(0, 0.35, 0);
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane();
    this._hitPoint = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._overlaySort = [];
    this._overlayPool = [];

    this._initRenderer();
    this._initScene();
    this._initPostprocessing();
    this._bindEvents();
    this.setQuality(this.quality);
    this._resize();
    this._warmUpScatterAssets();
    this._startLoop();
  }

  _warmUpScatterAssets() {
    this.scatterBlessings?.warmUp(this.renderer);
    if (typeof this.renderer?.compile !== 'function') return;
    const sb = this.scatterBlessings;
    const firstEntry = sb?.entries?.[0];
    const orn = this.treeParticles?.scatterOrnamentsPoints;
    const prevSbGroup = sb?.group?.visible;
    const prevFirstMesh = firstEntry?.mesh?.visible;
    const prevOrn = orn?.visible;
    try {
      if (sb?.group) sb.group.visible = true;
      if (firstEntry?.mesh) firstEntry.mesh.visible = true;
      if (orn) orn.visible = true;
      this.renderer.compile(this.scene, this.camera);
      this.renderer.compile(this.photoScene, this.camera);
    } finally {
      if (sb?.group) sb.group.visible = prevSbGroup;
      if (firstEntry?.mesh) firstEntry.mesh.visible = prevFirstMesh;
      if (orn) orn.visible = prevOrn;
    }
  }

  _isPortraitPhone() {
    return this.mobile && this.canvas.clientHeight > this.canvas.clientWidth * 1.1;
  }

  _defaultDistance() {
    return this._isPortraitPhone() ? 28.5 : 23.0;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    const gl = this.renderer.getContext();
    this.starPointLimit = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.photoScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(47, 1, 0.1, 180);

    this.treeParticles = new TreeParticles(this.targetTheme);
    this.ribbonMesh = new RibbonMesh(this.targetTheme);
    this.sparkBurst = new SparkBurst();
    this.openingCountdown = new OpeningCountdown();
    this.openingCountdown.setVisible(this.openingActive || this.openingHeld);
    this.scatterBlessings = new ScatterBlessings(this.targetTheme, this.renderer);
    this.shootingStars = [1.5, 4, 6.5].map((delay) => new ShootingStar(delay));
    this.photoWall = new PhotoWall(this.renderer);
    this.photoFireworks = new PhotoFireworks((playing, failed, completion) => {
      if (completion) {
        if (completion.hadPhotos) {
          this.scatterFactor = 1;
        }
        this.setMode('SCATTER');
      } else if (!playing && this.fireworkCountdown) {
        this.cancelCountdown();
      }
      this.onPhotoFireworksChange(playing, failed);
    }, undefined, this.playFireworkFinale, (kind, payload) => this.onFireworkSound?.(kind, payload));

    this.scene.add(this.treeParticles.group);
    this.scene.add(this.ribbonMesh.mesh);
    this.scene.add(this.openingCountdown.group);
    this.scene.add(this.sparkBurst.points);
    this.scene.add(...this.shootingStars.map((star) => star.mesh));
    this.treeParticles.starDepthPoints.renderOrder = -10;
    this.photoScene.add(this.treeParticles.starDepthPoints);
    this.photoScene.add(this.treeParticles.hourglassDepthMesh);
    this.photoScene.add(this.treeParticles.scatterHeartDepthMesh);
    this.photoScene.add(this.scatterBlessings.group);
    this.photoScene.add(this.photoWall.group);
  }

  _initPostprocessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_threshold: { value: 0.56 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: EXTRACT_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        u_tex: { value: null },
        u_step: { value: new THREE.Vector2(0.002, 0) },
      },
      vertexShader: QUAD_VS,
      fragmentShader: BLUR_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_bloom: { value: null },
        u_bloomStrength: { value: 0.44 },
        u_exposure: { value: 0.92 },
        u_aspect: { value: 1.0 },
        u_skyBase: { value: new THREE.Vector3(...this.targetTheme.skyBase) },
        u_skyGlow: { value: new THREE.Vector3(...this.targetTheme.skyGlow) },
        u_floorHaze: { value: new THREE.Vector3(...this.targetTheme.floorHaze) },
        u_auroraA: { value: new THREE.Vector3(...(this.targetTheme.auroraA || [0.06, 0.34, 0.32])) },
        u_auroraB: { value: new THREE.Vector3(...(this.targetTheme.auroraB || [0.24, 0.14, 0.42])) },
        u_nebulaA: { value: new THREE.Vector3(...(this.targetTheme.nebulaA || [0.42, 0.15, 0.32])) },
        u_nebulaB: { value: new THREE.Vector3(...(this.targetTheme.nebulaB || [0.38, 0.25, 0.11])) },
        u_scatter: { value: 0 },
        u_yaw: { value: 0 },
        u_intro: { value: 0 },
        u_openingGlow: { value: 0 },
        u_time: { value: 0 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.postScene.add(this.quadMesh);

    this.mainTarget = null;
    this.bloomA = null;
    this.bloomB = null;
    this.bloomReady = false;
  }

  _makeRenderTarget(w, h, useHalf, withDepth = false) {
    return new THREE.WebGLRenderTarget(w, h, {
      type: useHalf ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: withDepth,
      stencilBuffer: false,
    });
  }

  _rebuildTargets(w, h) {
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();

    const gl = this.renderer.getContext();
    const supportsHalf =
      this.renderer.capabilities.isWebGL2 &&
      Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

    this.mainTarget = this._makeRenderTarget(w, h, supportsHalf, true);
    this.bloomA = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf, false);
    this.bloomB = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf, false);
    this.bloomReady = true;
  }

  _emitStatus(ms) {
    this.onStatus({
      count: this.treeParticles.particleCount,
      ms,
      mode: this.mode,
      theme: this.targetTheme.name,
      fps: this.currentFps,
    });
  }

  setQuality(qualityId) {
    const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.medium;
    this.quality = preset.id;
    const scale = this.mobile ? preset.scaleMobile : preset.scaleDesktop;
    const t0 = performance.now();
    const count = this.treeParticles.rebuild(scale, preset.sizeBoost);
    this.openingCountdown?.rebuild(scale);
    const ms = Math.round(performance.now() - t0);
    this._resize();
    this.onStatus({
      count,
      ms,
      mode: this.mode,
      theme: this.targetTheme.name,
      fps: this.currentFps,
    });
  }

  setTheme(themeId) {
    if (!THEMES[themeId]) return;
    this.themeId = themeId;
    this.targetTheme = THEMES[themeId];
    this.photoWall.setThemeAccent(this.targetTheme.accent);
    this.scatterBlessings?.setTheme(this.targetTheme);
    this._emitStatus();
  }

  setAge(age) {
    this.treeParticles.setAge(age);
    this.scatterBlessings?.setYear(age);
    this.openingCountdown?.setYear?.(age);
    this._emitStatus();
  }

  setScatterBlessingLines(lines) {
    this.scatterBlessings?.setCustomLines(lines);
  }

  setMode(mode) {
    this.photoFireworks.stop();
    this.cancelCountdown();
    if (mode !== 'TREE' && this.openingActive) {
      this.openingActive = false;
      this.openingCountdown?.setVisible(false);
      if (this.camera.fov !== 47) {
        this.camera.fov = 47;
        this.camera.updateProjectionMatrix();
      }
      if (this.introProgress < 0.05) {
        this.introProgress = 1;
        this.introElapsed = this.introDuration;
        this.introUiRevealed = true;
        this.introCompleted = true;
        this.onIntroReveal();
      }
    }
    if (mode !== 'FOCUS') {
      this.focusedPhotoId = null;
      this.hoveredPhotoId = null;
      this.focusedBlessingId = null;
      this.hoveredBlessingId = null;
      this.photoFocusFromPinch = false;
      this.photoReleaseAt = Infinity;
      this.mode = mode === 'SCATTER' ? 'SCATTER' : 'TREE';
      this.modeBeforeFocus = this.mode;
    } else {
      this.mode = 'FOCUS';
    }
    if (this.mode !== 'SCATTER') {
      this.hoveredBlessingId = null;
      if (this.canvas?.style) this.canvas.style.cursor = '';
      this._reticleVisible = false;
      this.onReticleUpdate({ visible: false });
    }
    this.onFocusChange(this.focusedPhotoId);
    this._emitStatus();
  }

  startCountdown() {
    if (this.mode !== 'TREE') return;
    this.treeParticles.prepareCountdown();
    this.countdownElapsed = 0;
    this._lastCountdownDigit = 3;
    this.countdownReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.onCountdownTick?.(3);
  }

  startYearTransition(durationSec = 4.2) {
    this.yearTransitionDuration = Math.max(1.8, durationSec);
    this.yearTransitionProgress = 0;
    this.yearTransitionActive = true;
  }

  resetYearTransition() {
    this.yearTransitionProgress = 0;
    this.yearTransitionActive = false;
  }

  completeYearTransition() {
    this.yearTransitionProgress = 1;
    this.yearTransitionActive = false;
  }

  startPhotoFireworks(options) {
    this.completeYearTransition();
    if (this.openingActive) {
      this.openingActive = false;
      this.openingCountdown?.setVisible(false);
      if (this.camera.fov !== 47) {
        this.camera.fov = 47;
        this.camera.updateProjectionMatrix();
      }
    }
    if (!this.introCompleted) {
      this.introElapsed = this.introDuration;
      this.introProgress = 1;
      this.introCompleted = true;
      if (!this.introUiRevealed) {
        this.introUiRevealed = true;
        this.onIntroReveal?.();
      }
    }
    const photos = this.photoWall.items.map((item) => item.dataUrl).filter(Boolean);
    this.setMode('TREE');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.fireworkCountdown = options
      ? this.photoFireworks.start(photos, reducedMotion, this.mobile, options)
      : this.photoFireworks.start(photos, reducedMotion, this.mobile);
    return this.fireworkCountdown;
  }

  cancelCountdown() {
    this.countdownElapsed = null;
    this._lastCountdownDigit = null;
    this.fireworkCountdown = false;
  }

  _advanceCountdown(dt, treeReady) {
    if (!this.fireworkCountdown) return;
    if (this.countdownElapsed === null) {
      if (treeReady) this.startCountdown();
      return;
    }
    this.countdownElapsed += dt;
    if (this.countdownElapsed < 3) {
      const digit = 3 - Math.floor(Math.min(2.999, this.countdownElapsed));
      if (digit !== this._lastCountdownDigit) {
        this._lastCountdownDigit = digit;
        this.onCountdownTick?.(digit);
      }
    }
    const end = this.photoFireworks.hasPhotos ? 3 : FIREWORK_COUNTDOWN_END;
    if (this.countdownElapsed >= end) this.cancelCountdown();
  }

  setFinaleActive(active) {
    this.finaleActive = Boolean(active);
    this._finaleFrameToggle = false;
  }

  _updateTree(dt, pixelScale) {
    const phase = this.countdownElapsed ?? -1;
    const restore = this.fireworkCountdown ? THREE.MathUtils.smoothstep(phase, 3, FIREWORK_COUNTDOWN_END) : 0;
    let countdown = Math.min(3, phase);
    if (countdown >= 0 && this.countdownReducedMotion) {
      countdown = Math.min(3, Math.floor(countdown) + 0.75);
    }
    const ornamentScatter = Math.max(this.scatterFactor, clamp(countdown / 0.65, 0, 1) * (1 - restore));
    if (this.yearTransitionActive && !this.openingHeld) {
      this.yearTransitionProgress = Math.min(
        1,
        this.yearTransitionProgress + dt / this.yearTransitionDuration
      );
      if (this.yearTransitionProgress >= 1) {
        this.yearTransitionActive = false;
      }
    }
    const displayTime = this.openingHeld ? 1.45 : this.elapsed;
    this.treeParticles.update(
      dt,
      displayTime,
      pixelScale,
      this.scatterFactor,
      this.introProgress,
      countdown,
      restore,
      this.yearTransitionProgress,
      this.mode === 'FOCUS' ? 1 : 0
    );
    this.ribbonMesh.update(displayTime, ornamentScatter, this.lerpState.ribbonColor, this.introProgress, this.photoWall.getTrackCount());
  }

  resolvePhotoAtNDC(ndcX, ndcY, padding = 0) {
    if (this.fireworkCountdown || this.countdownElapsed != null) return null;
    const starDepth = this.treeParticles.starBodyDepthAtNDC(this.camera, ndcX, ndcY,
      this.renderW, this.renderH, this.starPointLimit);
    const hourglassDepth = this.treeParticles.hourglassDepthAtNDC?.(this.camera, ndcX, ndcY) ?? Infinity;
    const heartDepth = this.treeParticles.scatterHeartDepthAtNDC?.(this.camera, ndcX, ndcY) ?? Infinity;
    return this.photoWall.pickAtScreenPoint(
      this.camera,
      ndcX,
      ndcY,
      this.canvas.clientHeight,
      padding,
      Math.min(starDepth, hourglassDepth, heartDepth)
    );
  }

  resolveHandPhotoAtNDC(ndcX, ndcY) {
    return this.resolvePhotoAtNDC(ndcX, ndcY, 10);
  }

  focusPhoto(photoId, fromPinch = false) {
    if (!photoId || !this.photoWall.hasVisiblePhotos() ||
      !this.photoWall.items.some((item) => item.id === photoId)) return false;
    this.photoFireworks.stop();
    if (this.mode !== 'FOCUS') {
      this.modeBeforeFocus = this.mode;
    }
    this.focusedPhotoId = photoId;
    this.focusedBlessingId = null;
    this.hoveredPhotoId = null;
    this.hoveredBlessingId = null;
    if (this.canvas?.style) this.canvas.style.cursor = '';
    this._reticleVisible = false;
    this.photoFocusFromPinch = fromPinch;
    this.photoReleaseAt = Infinity;
    this.mode = 'FOCUS';
    // 立即刹住相机惯性，让聚焦照片稳稳停在镜头正前方
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetDistance = this.distance;
    this.onReticleUpdate({ visible: false });
    this.onFocusChange(photoId);
    this._emitStatus();
    return true;
  }

  focusBlessing(blessingId) {
    if (!blessingId || !this.scatterBlessings?.entries.some((e) => e.meta.id === blessingId)) return false;
    this.photoFireworks.stop();
    if (this.mode !== 'FOCUS') {
      this.modeBeforeFocus = this.mode;
    }
    this.focusedPhotoId = null;
    this.focusedBlessingId = blessingId;
    this.hoveredPhotoId = null;
    this.hoveredBlessingId = null;
    this.photoFocusFromPinch = false;
    this.photoReleaseAt = Infinity;
    this._reticleVisible = false;
    this.mode = 'FOCUS';
    if (this.canvas?.style) this.canvas.style.cursor = '';
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetDistance = this.distance;
    this.onReticleUpdate({ visible: false });
    this.onFocusChange(null);
    this._emitStatus();
    return true;
  }

  grabNearestPhoto(ndcX = 0, ndcY = 0, strictTarget = false) {
    if (!this.photoWall.hasVisiblePhotos()) return false;
    let id = null;
    if (strictTarget) {
      if (this.mode !== 'SCATTER') return false;
      const aim = this._reticleVisible ? this._handAim : null;
      id = aim && this.hoveredPhotoId;
      if (!id) {
        this.triggerSparkAtNDC(aim ? aim.x * 2 - 1 : ndcX, aim ? 1 - aim.y * 2 : ndcY);
        return false;
      }
    } else {
      id = this.photoWall.pickNearestToScreenPoint(this.camera, ndcX, ndcY, this.focusedPhotoId);
    }
    if (!id) return false;
    return this.focusPhoto(id, strictTarget);
  }

  releasePinchedPhoto() {
    if (this.mode !== 'FOCUS' || !this.photoFocusFromPinch) return;
    this.photoFocusFromPinch = false;
    const flipRemaining = this.photoWall.focusFlipRemaining(this.focusedPhotoId);
    if (flipRemaining > 0) {
      this.photoReleaseAt = this.elapsed + flipRemaining + 0.55;
    } else {
      this.exitFocus();
    }
  }

  exitFocus(nextMode) {
    if (this.mode !== 'FOCUS' && !this.focusedPhotoId && !this.focusedBlessingId) return;
    const target = nextMode || this.modeBeforeFocus || 'TREE';
    this.focusedPhotoId = null;
    this.focusedBlessingId = null;
    this.photoFocusFromPinch = false;
    this.photoReleaseAt = Infinity;
    this.mode = target === 'SCATTER' ? 'SCATTER' : 'TREE';
    this.onFocusChange(null);
    this._emitStatus();
  }

  setAutoRotate(v) {
    this.autoRotate = Boolean(v);
  }

  resetView() {
    this.focusedPhotoId = null;
    this.focusedBlessingId = null;
    this.hoveredBlessingId = null;
    if (this.canvas?.style) this.canvas.style.cursor = '';
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = this._defaultDistance();
    this.setMode('TREE');
  }

  releaseOpeningHold() {
    if (!this.openingHeld) return;
    this.openingHeld = false;
    this.openingElapsed = 0;
    this.openingActive = !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    this.openingImpactDone = false;
    this.openingCountdown?.reset();
    this.openingCountdown?.setVisible(this.openingActive);
    this.onOpeningProgress(this.openingActive, 0);
  }

  replayIntro() {
    this.focusedPhotoId = null;
    this.focusedBlessingId = null;
    this.hoveredBlessingId = null;
    if (this.canvas?.style) this.canvas.style.cursor = '';
    this.setMode('TREE');
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introStarBurstDone = false;
    this.introUiRevealed = false;
    this.introCompleted = false;
    this.openingElapsed = 0;
    this.openingHeld = false;
    this.openingActive = !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    this.openingImpactDone = false;
    this.openingCountdown?.reset();
    this.openingCountdown?.setVisible(this.openingActive);
    this.resetYearTransition();
    this.onOpeningProgress(this.openingActive, 0);
    const baseDist = this._defaultDistance();
    this.yaw = -Math.PI * 0.85;
    this.pitch = 0.20;
    this.distance = baseDist * 1.22;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = baseDist;
    this.onIntroStart();
  }

  triggerSparkAtClient(clientX, clientY) {
    this._setPointerNDC(clientX, clientY);
    this.triggerSparkAtNDC(this._ndc.x, this._ndc.y);
  }

  _setPointerNDC(clientX, clientY) {
    const [x, y] = canvasPoint(this.canvas, clientX, clientY);
    this._ndc.x = x / Math.max(1, this.canvas.clientWidth) * 2 - 1;
    this._ndc.y = 1 - y / Math.max(1, this.canvas.clientHeight) * 2;
  }

  triggerSparkAtNDC(ndcX, ndcY) {
    this._ndc.set(clamp(ndcX, -0.95, 0.95), clamp(ndcY, -0.95, 0.95));
    this._raycaster.setFromCamera(this._ndc, this.camera);

    const centerY = this._isPortraitPhone() ? 5.15 : 4.35;
    this._tmpVec.set(0, centerY, 0);
    this.camera.getWorldDirection(this._camDir);
    this._hitPlane.setFromNormalAndCoplanarPoint(this._camDir.negate(), this._tmpVec);

    if (this._raycaster.ray.intersectPlane(this._hitPlane, this._hitPoint)) {
      this._hitPoint.x = clamp(this._hitPoint.x, -8, 8);
      this._hitPoint.y = clamp(this._hitPoint.y, 0.3, 10.6);
      this._hitPoint.z = clamp(this._hitPoint.z, -8, 8);
    } else {
      this._hitPoint.copy(this._tmpVec);
    }

    this.sparkBurst.trigger(this._hitPoint, this.targetTheme.sparkColors);
    this.treeParticles.triggerPulse(this._hitPoint);
    this.onSpark(this._hitPoint, this._ndc.x);
  }

  applyHandInput(hand, dt) {
    const showReticle = Boolean(
      hand?.detected && this.mode === 'SCATTER' && this.photoWall.shouldRender()
    );

    if (showReticle) {
      const aim = this._handAim;
      if (!this._reticleVisible) {
        aim.set(hand.pointerX, hand.pointerY);
      } else if (!hand.aimFrozen) {
        const dx = hand.pointerX - aim.x;
        const dy = hand.pointerY - aim.y;
        const distance = Math.hypot(dx * this.canvas.clientWidth, dy * this.canvas.clientHeight);
        if (distance > 2.5) {
          const rate = 14 + 8 * clamp((distance - 8) / 48, 0, 1);
          const step = (1 - Math.exp(-dt * rate)) * (1 - 2.5 / distance);
          aim.x += dx * step;
          aim.y += dy * step;
        }
      }
      // 显示和命中共用同一准星坐标，捏合只读取已经显示的锁定结果。
      const previous = this.hoveredPhotoId;
      this.hoveredPhotoId = this.resolveHandPhotoAtNDC(aim.x * 2 - 1, 1 - aim.y * 2);
      if (this.hoveredPhotoId && !previous) {
        this.targetYaw = this.yaw;
        this.targetPitch = this.pitch;
        this.targetDistance = this.distance;
      }
      this._reticleVisible = true;
      this.onReticleUpdate({
        visible: true,
        x: aim.x,
        y: aim.y,
        locked: Boolean(this.hoveredPhotoId),
        pinching: Boolean(hand.pinching),
      });
    } else {
      this.hoveredPhotoId = null;
      this._reticleVisible = false;
      this.onReticleUpdate({ visible: false });
    }

    if (!hand || !hand.detected) {
      this._handDetected = false;
      this._handSmoothX = null;
      this._handSmoothY = null;
      this._handMovingX = false;
      this._handMovingY = false;
      return;
    }
    this._handDetected = true;
    // 瞄准和捏合期间暂停手势带动的镜头旋转与缩放，并同步锚点避免松手跳变。
    if (this.mode === 'FOCUS' || hand.pinching || (showReticle && (hand.aimFrozen || this.hoveredPhotoId))) {
      this._handSmoothX = hand.x;
      this._handSmoothY = hand.y;
      this._handMovingX = false;
      this._handMovingY = false;
      return;
    }
    if (this._handSmoothX == null || this._handSmoothY == null) {
      this._handSmoothX = hand.x;
      this._handSmoothY = hand.y;
      this._handMovingX = false;
      this._handMovingY = false;
    } else {
      const startDead = 0.012;
      const stopDead = 0.002;
      const yawGain = 1.65;
      const pitchGain = 0.68;
      const follow = 1 - Math.exp(-dt * 10.5);

      const diffX = hand.x - this._handSmoothX;
      if (!this._handMovingX && Math.abs(diffX) > startDead) {
        this._handMovingX = true;
      }
      if (this._handMovingX) {
        if (Math.abs(diffX) <= stopDead) {
          this._handSmoothX = hand.x;
          this._handMovingX = false;
        } else {
          const stepX = clamp(diffX * follow, -0.25, 0.25);
          this._handSmoothX += stepX;
          this.targetYaw -= stepX * yawGain;
        }
      }

      const diffY = hand.y - this._handSmoothY;
      if (!this._handMovingY && Math.abs(diffY) > startDead) {
        this._handMovingY = true;
      }
      if (this._handMovingY) {
        if (Math.abs(diffY) <= stopDead) {
          this._handSmoothY = hand.y;
          this._handMovingY = false;
        } else {
          const stepY = clamp(diffY * follow, -0.25, 0.25);
          this._handSmoothY += stepY;
          this.targetPitch = clamp(this.targetPitch + stepY * pitchGain, -0.08, 1.12);
        }
      }
    }
    if (hand.zoomFactor !== null && hand.zoomFactor !== undefined && this.mode !== 'FOCUS') {
      const desiredDist = 33.5 - hand.zoomFactor * (33.5 - 16.0);
      const zoomDamp = 1 - Math.exp(-dt * 4.5);
      this.targetDistance = clamp(
        this.targetDistance + (desiredDist - this.targetDistance) * zoomDamp,
        12,
        36
      );
    }
  }

  captureTreePosterFrame() {
    const prevYaw = this.yaw;
    const prevPitch = this.pitch;
    const prevDist = this.distance;
    const prevScatter = this.scatterFactor;
    const prevIntro = this.introProgress;
    const prevPhotoVisible = this.photoWall.visible;
    const prevAnyOpacity = this.photoWall.anyOpacityVisible;
    const prevGroupVisible = this.photoWall.group.visible;
    const cu = this.compositeMat.uniforms;
    const prevCompScatter = cu.u_scatter.value;
    const prevCompIntro = cu.u_intro.value;
    const prevCompOpeningGlow = cu.u_openingGlow.value;
    const prevCompYaw = cu.u_yaw.value;
    const prevOpeningVisible = Boolean(this.openingCountdown?.group?.visible);
    const prevFov = this.camera.fov;
    const pixelScale = (this.renderH * 0.5) / Math.tan((47 * Math.PI) / 360);

    try {
      this.yaw = -Math.PI / 2;
      this.pitch = 0.22;
      this.distance = this._isPortraitPhone() ? 34.5 : 29.5;
      this.scatterFactor = 0;
      this.introProgress = 1;
      cu.u_scatter.value = 0;
      cu.u_intro.value = 1;
      cu.u_openingGlow.value = 0;
      cu.u_yaw.value = this.yaw;
      this.openingCountdown?.setVisible(false);
      this.camera.fov = 47;
      this.camera.updateProjectionMatrix();
      this.photoWall.setVisible(false);
      this.treeParticles.update(0, this.elapsed, pixelScale, 0, 1, -1, 0, -1);
      this.ribbonMesh.update(this.elapsed, 0, this.lerpState.ribbonColor, 1, this.photoWall.getTrackCount());
      this._updateCamera(false, this._isPortraitPhone() ? 5.40 : 5.10);
      this._renderFrame(false);

      const glCanvas = this.renderer.domElement;
      const pic = document.createElement('canvas');
      pic.width = glCanvas.width;
      pic.height = glCanvas.height;
      const ctx = pic.getContext('2d');
      if (!ctx) throw new Error('无法创建海报画布');
      ctx.drawImage(glCanvas, 0, 0);
      return pic;
    } finally {
      this.yaw = prevYaw;
      this.pitch = prevPitch;
      this.distance = prevDist;
      this.scatterFactor = prevScatter;
      this.introProgress = prevIntro;
      this.photoWall.visible = prevPhotoVisible;
      this.photoWall.anyOpacityVisible = prevAnyOpacity;
      this.photoWall.group.visible = prevGroupVisible;
      cu.u_scatter.value = prevCompScatter;
      cu.u_intro.value = prevCompIntro;
      cu.u_openingGlow.value = prevCompOpeningGlow;
      cu.u_yaw.value = prevCompYaw;
      this.openingCountdown?.setVisible(prevOpeningVisible);
      this.camera.fov = prevFov;
      this.camera.updateProjectionMatrix();
      this._updateTree(0, pixelScale);
      this._updateCamera();
      this._renderFrame();
    }
  }

  captureScreenshot(greetingText, greetingStyle) {
    this._updateCamera();
    this._renderFrame();

    const glCanvas = this.renderer.domElement;
    const pic = document.createElement('canvas');
    pic.width = glCanvas.width;
    pic.height = glCanvas.height;
    const ctx = pic.getContext('2d');
    if (!ctx) throw new Error('无法创建图片绘图环境');

    ctx.drawImage(glCanvas, 0, 0);

    if (greetingText && greetingStyle) {
      const sx = pic.width / Math.max(1, this.canvas.clientWidth);
      const sy = pic.height / Math.max(1, this.canvas.clientHeight);
      const rect = greetingStyle.rect;
      const rotated = isLandscapeRotated();
      const [left, top] = canvasPoint(this.canvas, rotated ? rect.right : rect.left, rect.top);
      const textHeight = rotated ? rect.width : rect.height;
      const fontPx = Math.max(16, parseFloat(greetingStyle.fontSize) * sx);

      ctx.save();
      ctx.font = `italic ${fontPx}px ${greetingStyle.fontFamily}`;
      ctx.fillStyle = greetingStyle.color;
      ctx.shadowColor = greetingStyle.glowColor;
      ctx.shadowBlur = 14 * sx;
      ctx.textBaseline = 'alphabetic';

      const textX = greetingStyle.centered ? pic.width / 2 : left * sx;
      ctx.textAlign = greetingStyle.centered ? 'center' : 'left';
      ctx.fillText(greetingText, textX, (top + textHeight * 0.80) * sy);
      ctx.restore();
    }

    pic.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Happy-New-Year-2027-${this.themeId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  }

  _lerpTheme(dt) {
    const k = 1 - Math.exp(-dt * 5.2);
    const t = this.targetTheme;
    const tmp = this._tmpVec;

    for (let i = 0; i < 5; i++) {
      tmp.set(t.palette[i][0], t.palette[i][1], t.palette[i][2]);
      this.lerpState.palette[i].lerp(tmp, k);
    }
    this.lerpState.ageColor.lerp(tmp.set(...(t.ageColor || [3.45, 0.92, 1.32])), k);
    this.lerpState.starBody.lerp(tmp.set(...t.starBody), k);
    this.lerpState.starCore.lerp(tmp.set(...t.starCore), k);
    this.lerpState.skyBase.lerp(tmp.set(...t.skyBase), k);
    this.lerpState.skyGlow.lerp(tmp.set(...t.skyGlow), k);
    this.lerpState.floorHaze.lerp(tmp.set(...t.floorHaze), k);
    this.lerpState.auroraA.lerp(tmp.set(...(t.auroraA || [0.06, 0.34, 0.32])), k);
    this.lerpState.auroraB.lerp(tmp.set(...(t.auroraB || [0.24, 0.14, 0.42])), k);
    this.lerpState.nebulaA.lerp(tmp.set(...(t.nebulaA || [0.42, 0.15, 0.32])), k);
    this.lerpState.nebulaB.lerp(tmp.set(...(t.nebulaB || [0.38, 0.25, 0.11])), k);
    this.lerpState.ribbonColor.lerp(tmp.set(...t.ribbonColor), k);

    this.treeParticles.setLerpedTheme(
      this.lerpState.palette,
      this.lerpState.starBody,
      this.lerpState.starCore,
      this.lerpState.skyGlow,
      this.lerpState.ageColor
    );

    const cu = this.compositeMat.uniforms;
    cu.u_skyBase.value.copy(this.lerpState.skyBase);
    cu.u_skyGlow.value.copy(this.lerpState.skyGlow);
    cu.u_floorHaze.value.copy(this.lerpState.floorHaze);
    cu.u_auroraA.value.copy(this.lerpState.auroraA);
    cu.u_auroraB.value.copy(this.lerpState.auroraB);
    cu.u_nebulaA.value.copy(this.lerpState.nebulaA);
    cu.u_nebulaB.value.copy(this.lerpState.nebulaB);
  }

  _updateCamera(frameTree = true, targetYOverride = null) {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);

    const targetY = targetYOverride ?? (this._isPortraitPhone() ? 5.25 : 4.45);
    const wide = frameTree && !this.mobile && window.innerWidth > 820
      ? clamp((this.camera.aspect - 1.1) / 0.45, 0, 1)
      : 0;
    const distance = this.distance / (1 + 0.12 * wide * (1 - this.scatterFactor));
    this.camera.position.set(
      distance * cp * cy,
      targetY + distance * sp,
      distance * cp * sy
    );
    this.camera.lookAt(0, targetY, 0);
  }

  setGesturePerformanceMode(active) {
    const next = Boolean(active);
    if (this.gesturePerformanceMode === next) return;
    this.gesturePerformanceMode = next;
    this._resize();
  }

  _resize() {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);

    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    let dpr = Math.min(window.devicePixelRatio || 1, this.mobile ? Math.min(1.2, preset.maxDpr) : preset.maxDpr);
    let maxDim = this.mobile ? 960 : preset.maxDim;
    if (this.gesturePerformanceMode) {
      dpr = Math.min(dpr, this.mobile ? 0.95 : 1.15);
      maxDim = Math.min(maxDim, this.mobile ? 760 : 1280);
    }

    let w = Math.max(1, Math.round(cssW * dpr));
    let h = Math.max(1, Math.round(cssH * dpr));
    const capScale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(1, Math.round(w * capScale));
    h = Math.max(1, Math.round(h * capScale));

    const portrait = this._isPortraitPhone();
    if (portrait !== this.lastPortrait) {
      this.lastPortrait = portrait;
      this.targetDistance = this._defaultDistance();
    }

    if (w === this.renderW && h === this.renderH) return;
    this.renderW = w;
    this.renderH = h;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this._rebuildTargets(w, h);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.compositeMat.uniforms.u_aspect.value = w / h;
  }

  _renderFrame(drawPhotoFireworks = true) {
    const hideForOpening = this.openingHeld || (this.openingActive && this.openingElapsed < HOURGLASS_RISE_T);
    const hideTree = hideForOpening || (drawPhotoFireworks && this.photoFireworks.showingPhotos && !this.fireworkCountdown);
    this.treeParticles.setTreeVisible(!hideTree);
    this.ribbonMesh.mesh.visible = !hideTree && (this.scatterFactor ?? 0) < 0.85 && (this.photoWall.getTrackCount?.() ?? 1) > 0;

    // 1. 场景主渲染 -> mainTarget
    this.renderer.setRenderTarget(this.mainTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);

    if (this.bloomReady) {
      // 2. 高亮提取 -> bloomA (1/4 分辨率)
      this.extractMat.uniforms.u_scene.value = this.mainTarget.texture;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.postScene, this.postCamera);

      // 3. 水平 5-tap 高斯模糊 -> bloomB
      this.blurMat.uniforms.u_tex.value = this.bloomA.texture;
      this.blurMat.uniforms.u_step.value.set(1.0 / this.bloomA.width, 0);
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomB);
      this.renderer.render(this.postScene, this.postCamera);

      // 4. 垂直 5-tap 高斯模糊 -> bloomA
      this.blurMat.uniforms.u_tex.value = this.bloomB.texture;
      this.blurMat.uniforms.u_step.value.set(0, 1.0 / this.bloomB.height);
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.render(this.postScene, this.postCamera);
    }

    // 5. 最终合成色调映射与宇宙薄雾 -> 屏幕
    this.compositeMat.uniforms.u_scene.value = this.mainTarget.texture;
    this.compositeMat.uniforms.u_bloom.value = this.bloomReady ? this.bloomA.texture : this.mainTarget.texture;
    this.quadMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    // 6. 统一由远到近深度排序渲染散开祝福语与 3D 照片挂件（绕过 Bloom 与色调映射）
    const hidePhotos = Boolean(this.fireworkCountdown || this.countdownElapsed != null);
    if (this.photoWall.group) this.photoWall.group.visible = !hidePhotos && this.photoWall.anyOpacityVisible;
    if (!hideTree && ((!hidePhotos && this.photoWall.shouldRender()) || this.scatterBlessings?.shouldRender())) {
      this.renderer.clearDepth();
      this.renderer.render(this.photoScene, this.camera);
    }
    if (drawPhotoFireworks && this.photoFireworks.scene.visible) {
      this.renderer.render(this.photoFireworks.scene, this.photoFireworks.camera);
    }
  }

  _sortPhotoSceneOverlay() {
    const list = this._overlaySort;
    list.length = 0;
    const pool = this._overlayPool;
    let poolIdx = 0;
    const takeNode = (type, depth, item, entry) => {
      let node = pool[poolIdx];
      if (!node) {
        node = { type, depth, item, entry };
        pool[poolIdx] = node;
      } else {
        node.type = type;
        node.depth = depth;
        node.item = item;
        node.entry = entry;
      }
      poolIdx++;
      return node;
    };
    if (this.photoWall.shouldRender()) {
      for (const it of this.photoWall._sortList) {
        list.push(takeNode('photo', it.sortDepth, it, null));
      }
    }
    if (this.scatterBlessings?.shouldRender()) {
      for (const entry of this.scatterBlessings.entries) {
        if (entry.mesh.visible) {
          list.push(takeNode('blessing', entry.sortDepth, null, entry));
        }
      }
    }
    if (!list.length) return;
    list.sort((a, b) => b.depth - a.depth);
    let order = 10;
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      if (node.type === 'photo') {
        const it = node.item;
        it.rim.renderOrder = order;
        it.frameMesh.renderOrder = order + 1;
        it.back.renderOrder = order + 2;
        it.photoMesh.renderOrder = order + 3;
      } else {
        node.entry.mesh.renderOrder = order;
      }
      order += 5;
    }
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);

    this._onVisibility = () => {
      this.lastTs = 0;
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onContextLost = (e) => {
      e.preventDefault();
      this.active = false;
      this.onError('图形上下文丢失，请刷新页面重新加载星河。');
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);

    this._onPointerDown = (e) => {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
      this.dragging.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.dragging.size === 1) {
        this.pointerDownMeta = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      } else {
        this.pointerDownMeta = null;
      }
      if (this.dragging.size === 2) {
        const pts = [...this.dragging.values()];
        this.lastPinchDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      }
    };

    this._onPointerMove = (e) => {
      if (!this.dragging.has(e.pointerId)) {
        if (
          this.dragging.size === 0 &&
          (this.mode === 'TREE' || this.mode === 'SCATTER') &&
          this.introProgress >= 0.72 &&
          (this.photoWall.shouldRender() || this.scatterBlessings?.shouldRender())
        ) {
          this._setPointerNDC(e.clientX, e.clientY);
          const photoHit = this.photoWall.shouldRender()
            ? this.resolvePhotoAtNDC(this._ndc.x, this._ndc.y, 4)
            : null;
          const blessingHit = this.mode === 'SCATTER' && this.scatterBlessings?.shouldRender()
            ? this.scatterBlessings.pickAtScreenPoint(this.camera, this._ndc.x, this._ndc.y)
            : null;
          const heartDepth = this.mode === 'SCATTER'
            ? (this.treeParticles.scatterHeartDepthAtNDC?.(this.camera, this._ndc.x, this._ndc.y) ?? Infinity)
            : Infinity;
          const visibleBlessingHit = blessingHit && blessingHit.depth < heartDepth ? blessingHit : null;
          const photoDepth = photoHit
            ? (this.photoWall.items.find((it) => it.id === photoHit)?.sortDepth ?? Infinity)
            : Infinity;
          if (visibleBlessingHit && (!photoHit || visibleBlessingHit.depth < photoDepth)) {
            this.hoveredBlessingId = visibleBlessingHit.id;
          } else {
            this.hoveredBlessingId = null;
          }
          if (this.canvas?.style) this.canvas.style.cursor = photoHit || visibleBlessingHit ? 'pointer' : '';
        } else if (this.hoveredBlessingId || this.canvas?.style?.cursor) {
          this.hoveredBlessingId = null;
          if (this.canvas?.style) this.canvas.style.cursor = '';
        }
        return;
      }
      if (this.hoveredBlessingId || this.canvas?.style?.cursor) {
        this.hoveredBlessingId = null;
        if (this.canvas?.style) this.canvas.style.cursor = '';
      }
      const prev = this.dragging.get(e.pointerId);
      const dx = e.clientX - prev[0];
      const dy = e.clientY - prev[1];
      this.dragging.set(e.pointerId, [e.clientX, e.clientY]);

      if (this.pointerDownMeta) {
        const distFromDown = Math.hypot(e.clientX - this.pointerDownMeta.x, e.clientY - this.pointerDownMeta.y);
        if (distFromDown > 7) this.pointerDownMeta.moved = true;
      }

      if (this.dragging.size === 1) {
        const yawDir = e.pointerType === 'touch' || this.mobile ? 1 : -1;
        const rotated = isLandscapeRotated();
        this.targetYaw += (rotated ? dy : dx) * 0.0065 * yawDir;
        this.targetPitch = clamp(this.targetPitch + (rotated ? -dx : dy) * 0.0048, -0.08, 1.12);
      } else if (this.dragging.size === 2) {
        const pts = [...this.dragging.values()];
        const d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
        if (this.lastPinchDist) {
          this.targetDistance = clamp(this.targetDistance + (this.lastPinchDist - d) * 0.045, 12, 36);
        }
        this.lastPinchDist = d;
      }
    };

    this._onPointerUp = (e) => {
      const meta = this.pointerDownMeta;
      if (this.dragging.size === 1 && meta && !meta.moved && performance.now() - meta.t < 320) {
        if (e.type === 'pointerup') this.onCanvasTap();
        let handled = false;
        if (
          (this.photoWall.shouldRender() || this.scatterBlessings?.shouldRender()) &&
          (this.mode === 'TREE' || this.mode === 'SCATTER' || this.mode === 'FOCUS') &&
          this.introProgress >= 0.72
        ) {
          if (this.mode === 'FOCUS') {
            this.exitFocus();
            handled = true;
          } else {
            this._setPointerNDC(e.clientX, e.clientY);
            const photoHitId = this.photoWall.shouldRender()
              ? this.resolvePhotoAtNDC(this._ndc.x, this._ndc.y, 4)
              : null;
            const blessingHit = this.mode === 'SCATTER' && this.scatterBlessings?.shouldRender()
              ? this.scatterBlessings.pickAtScreenPoint(this.camera, this._ndc.x, this._ndc.y)
              : null;
            const heartDepth = this.mode === 'SCATTER'
              ? (this.treeParticles.scatterHeartDepthAtNDC?.(this.camera, this._ndc.x, this._ndc.y) ?? Infinity)
              : Infinity;
            const visibleBlessingHit = blessingHit && blessingHit.depth < heartDepth ? blessingHit : null;
            const photoDepth = photoHitId
              ? (this.photoWall.items.find((it) => it.id === photoHitId)?.sortDepth ?? Infinity)
              : Infinity;
            if (photoHitId && (!visibleBlessingHit || photoDepth <= visibleBlessingHit.depth)) {
              handled = this.focusPhoto(photoHitId);
            } else if (visibleBlessingHit) {
              handled = this.focusBlessing(visibleBlessingHit.id);
            }
          }
        }
        if (!handled) {
          this.triggerSparkAtClient(e.clientX, e.clientY);
        }
      }
      this.dragging.delete(e.pointerId);
      if (this.dragging.size < 2) this.lastPinchDist = 0;
      if (this.dragging.size === 0) this.pointerDownMeta = null;
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this.targetDistance = clamp(this.targetDistance + e.deltaY * 0.013, 12, 36);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _startLoop() {
    const tick = (now) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = this.lastTs ? Math.min((now - this.lastTs) / 1000, 0.08) : 0.016;
      this.lastTs = now;
      this.elapsed += dt;
      if (this.elapsed >= this.photoReleaseAt) this.exitFocus();

      // 开场星河 3->2->1 倒计时与花树生长动画推进
      const pixelScale = (this.renderH * 0.5) / Math.tan((47 * Math.PI) / 360);
      let openingCamera = null;
      if (this.openingHeld) {
        openingCamera = this.openingCountdown.getCameraState(
          1.45,
          this.targetDistance,
          this._isPortraitPhone()
        );
        this.onOpeningProgress(false, 0);
      } else if (this.openingActive) {
        this.openingElapsed += dt;
        openingCamera = this.openingCountdown.getCameraState(
          this.openingElapsed,
          this.targetDistance,
          this._isPortraitPhone()
        );
        if (!this.openingImpactDone && this.openingElapsed >= OPENING_IMPACT_T) {
          this.openingImpactDone = true;
          this.sparkBurst.trigger(this._impactVec, this.targetTheme.sparkColors);
          this.treeParticles.triggerPulse(this._impactVec);
          this.onOpeningImpact?.();
        }
        if (this.openingElapsed >= OPENING_DURATION) {
          this.openingActive = false;
          this.openingCountdown.setVisible(false);
          if (this.camera.fov !== 47) {
            this.camera.fov = 47;
            this.camera.updateProjectionMatrix();
          }
          openingCamera = null;
          this.onOpeningProgress(false, OPENING_DURATION);
        } else {
          this.onOpeningProgress(true, this.openingElapsed);
        }
      } else {
        this.onOpeningProgress(false, OPENING_DURATION);
      }

      if (!this.openingHeld && (!this.openingActive || this.openingElapsed >= HOURGLASS_RISE_T) && this.introProgress < 1) {
        this.introElapsed += dt;
        this.introProgress = Math.min(1, this.introElapsed / this.introDuration);

        if (!this.introStarBurstDone && this.introProgress >= 0.82) {
          this.introStarBurstDone = true;
          this.sparkBurst.trigger(this._crownVec, this.targetTheme.sparkColors);
          this.treeParticles.triggerPulse(this._crownVec);
          this.onCrownBurst?.();
        }
        if (!this.introUiRevealed && this.introProgress >= 0.80) {
          this.introUiRevealed = true;
          this.onIntroReveal();
        }
        if (this.introProgress >= 1 && !this.introCompleted) {
          this.introCompleted = true;
          this.onIntroComplete();
        }
      }

      if (!this.openingHeld && !this.openingActive && !this.dragging.size && !this._handDetected && this.autoRotate && this.mode !== 'FOCUS' && !this.hoveredPhotoId && !this.hoveredBlessingId) {
        const rotSpeed = this.mode === 'SCATTER' ? 0.032 : 0.035;
        this.targetYaw += dt * rotSpeed;
      }

      const camDamp = 1 - Math.exp(-dt * (this.introProgress < 0.9 ? 1.8 : (this._handDetected ? 8.5 : 11.0)));
      this.yaw += (this.targetYaw - this.yaw) * camDamp;
      this.pitch += (this.targetPitch - this.pitch) * camDamp;
      this.distance += (this.targetDistance - this.distance) * camDamp;

      const targetScatter =
        this.mode === 'SCATTER' || (this.mode === 'FOCUS' && this.modeBeforeFocus === 'SCATTER')
          ? 1.0
          : 0.0;
      const scatterRate = targetScatter < this.scatterFactor ? 1.05 : 2.8;
      this.scatterFactor += (targetScatter - this.scatterFactor) * (1 - Math.exp(-dt * scatterRate));
      const treeReady = this.introCompleted && this.scatterFactor < 0.03;
      this._advanceCountdown(dt, treeReady);
      const showReady = treeReady && !this.fireworkCountdown;
      this.photoFireworks.update(dt, showReady, this.renderW, this.renderH, this.targetTheme.accent);

      this._lerpTheme(dt);
      if (openingCamera) {
        if (Math.abs(this.camera.fov - openingCamera.fov) > 0.01) {
          this.camera.fov = openingCamera.fov;
          this.camera.updateProjectionMatrix();
        }
        this.camera.position.set(...openingCamera.pos);
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(...openingCamera.target);
        if (Math.abs(openingCamera.roll) > 0.0005) {
          this.camera.rotateZ(openingCamera.roll);
        }
        if (this.openingHeld) {
          this.openingCountdown.updatePreview(this.elapsed, this.camera, pixelScale);
        } else {
          this.openingCountdown.update(this.openingElapsed, this.camera, pixelScale, {
            onDigit: (digit) => this.onCountdownTick?.(digit),
          });
        }
      } else {
        this.camera.up.set(0, 1, 0);
        this._updateCamera();
      }

      const cu = this.compositeMat.uniforms;
      cu.u_time.value = this.openingHeld ? 1.45 : this.elapsed;
      cu.u_scatter.value = this.scatterFactor;
      cu.u_yaw.value = this.yaw;
      cu.u_intro.value = this.introProgress;
      cu.u_openingGlow.value = this.openingHeld
        ? 1.0
        : (this.openingActive ? this.openingCountdown.getHorizonGlow(this.openingElapsed) : 0);
      this._updateTree(dt, pixelScale);
      this.sparkBurst.update(dt, pixelScale);
      if (!this.openingHeld) {
        for (const star of this.shootingStars) {
          star.update(dt, this.camera, this.introProgress, this.lerpState.ribbonColor);
        }
      }
      const hidePhotosForCountdown = Boolean(this.fireworkCountdown || this.countdownElapsed != null);
      this.photoWall.update(
        dt,
        this.elapsed,
        this.camera,
        this.mode,
        this.focusedPhotoId,
        this.scatterFactor,
        this.introProgress,
        this.hoveredPhotoId,
        hidePhotosForCountdown
      );
      this.scatterBlessings?.update(
        dt,
        this.elapsed,
        this.camera,
        this.scatterFactor,
        this.introProgress,
        this.mode,
        this._isPortraitPhone(),
        this.focusedBlessingId,
        this.hoveredBlessingId
      );
      this._sortPhotoSceneOverlay();
      this._finaleFrameToggle = !this._finaleFrameToggle;
      if (!this.finaleActive || this._finaleFrameToggle) {
        this._renderFrame();
      }
      if (!this._firstFrameEmitted) {
        this._firstFrameEmitted = true;
        this.onFirstFrame();
      }

      // 每 500ms 刷新一次 FPS
      this.fpsFrames++;
      const fpsElapsed = now - this.fpsWindowStart;
      if (fpsElapsed >= 500) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / fpsElapsed);
        this.fpsFrames = 0;
        this.fpsWindowStart = now;
        this._emitStatus();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.quadMesh.geometry.dispose();
    this.treeParticles.dispose();
    this.ribbonMesh.dispose();
    this.openingCountdown?.dispose();
    this.scatterBlessings?.dispose();
    this.sparkBurst.dispose();
    for (const star of this.shootingStars) star.dispose();
    this.photoWall.dispose();
    this.photoFireworks.dispose();
    this.renderer.dispose();
  }
}
