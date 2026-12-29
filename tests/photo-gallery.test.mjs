import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { Experience } from '../src/scene/Experience.js';
import { PhotoWall } from '../src/scene/PhotoWall.js';
import { computeOrbitPosition, orbitSpeedForTier, trackCountForPhotos } from '../src/scene/RibbonMesh.js';
import { sampleFireworkImage } from '../src/scene/PhotoFireworks.js';
import { HandController } from '../src/interaction/HandController.js';
import { TreeParticles, hourglassRadius } from '../src/scene/TreeParticles.js';
import { THEMES } from '../src/config/themes.js';

function gallery() {
  const wall = new PhotoWall(null);
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 100);
  camera.position.set(0, 4.25, 23);
  camera.lookAt(0, 4.25, 0);
  camera.updateMatrixWorld();
  wall.addPhoto({ id: 'left', dataUrl: '' });
  wall.addPhoto({ id: 'right', dataUrl: '' });
  return { wall, camera };
}

const gradient = { addColorStop() {} };
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    return key.startsWith('create') ? () => gradient : () => {};
  },
});
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
globalThis.Image = class {};

test('a completed fireworks show scatters the scene while a cancelled or failed show keeps its mode', async (t) => {
  let finishFinale;
  const events = [];
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'TREE',
    scatterFactor: 0,
    targetTheme: THEMES.pinkGold,
    onPhotoFireworksChange(playing, failed) { events.push([playing, failed]); },
    playFireworkFinale(complete) { finishFinale = complete; },
    onFocusChange() {}, onReticleUpdate() {}, _emitStatus() {},
  });
  experience._initScene();
  const show = experience.photoFireworks;
  t.after(() => {
    for (const resource of [
      show, experience.photoWall, experience.treeParticles, experience.ribbonMesh,
      experience.sparkBurst, ...experience.shootingStars,
    ]) resource.dispose();
  });

  show.start([]);
  show.update(0.1, true, 390, 844);
  finishFinale();
  assert.equal(experience.mode, 'SCATTER');

  experience.setMode('TREE');
  show.start([]);
  show.update(0.1, true, 390, 844);
  show.stop();
  finishFinale();
  assert.equal(experience.mode, 'TREE');

  show.decode = async (photo) => {
    if (photo === 'bad') throw new Error('Unreadable photo');
    return sampleFireworkImage(new Uint8ClampedArray([180, 120, 90, 255]), 1, 1);
  };
  show.start(['valid', 'bad']);
  await new Promise(resolve => setImmediate(resolve));
  show.update(5, true, 390, 844);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(show.playing, false);
  assert.equal(show.showingPhotos, false);
  assert.equal(experience.mode, 'SCATTER');
  assert.equal(experience.scatterFactor, 1, 'after hidden photo fireworks complete, transition directly into SCATTER without flashing the hourglass');
  assert.deepEqual(events.at(-1), [false, false]);

  experience.setMode('TREE');
  show.start(['bad']);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(experience.mode, 'TREE');
  assert.deepEqual(events.at(-1), [false, true]);
});

test('the star masks photos behind its body and keeps photos in front selectable', () => {
  const { wall, camera } = gallery();
  const tree = new TreeParticles(Object.values(THEMES)[0]);
  camera.position.y = 5.1;
  camera.lookAt(0, 5.1, 0);
  camera.updateMatrixWorld();
  tree.update(0, 0, 360 / Math.tan(47 * Math.PI / 360), 1, 1);
  wall.anyOpacityVisible = true;
  wall.items.forEach((item, index) => {
    item.cardGroup.position.set(0, 5.1, index ? 2 : -2);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  });
  const experience = Object.assign(Object.create(Experience.prototype), {
    photoWall: wall, treeParticles: tree, camera, canvas: { clientHeight: 720 },
    renderW: 1280, renderH: 720, starPointLimit: 224,
  });
  assert.equal(tree.starDepthPoints.material.colorWrite, false);
  assert.equal(tree.starDepthPoints.material.depthWrite, true);
  assert.equal(wall.items[0].photoMat.depthTest, true);
  assert.equal(experience.resolvePhotoAtNDC(0, 0), 'right');
  wall.items[1].cardGroup.visible = false;
  assert.equal(experience.resolvePhotoAtNDC(0, 0), null);
  assert.equal(experience.resolveHandPhotoAtNDC(0, 0), null);
  assert.equal(tree.starBodyDepthAtNDC(camera, 0.15, 0, 1280, 720, 224), Infinity);
  tree.update(0, 0, 360 / Math.tan(47 * Math.PI / 360), 1, 0.3);
  assert.equal(experience.resolvePhotoAtNDC(0, 0), 'left');
  tree.dispose();
  wall.dispose();
});

test('the medallion back shows the same photo mirrored horizontally', () => {
  const { wall } = gallery();
  const { photoMesh, back } = wall.items[0];
  assert.equal(back.material, photoMesh.material);
  const frontUv = photoMesh.geometry.getAttribute('uv');
  const backUv = back.geometry.getAttribute('uv');
  for (let i = 0; i < frontUv.count; i++) {
    assert.ok(Math.abs(frontUv.getX(i) + backUv.getX(i) - 1) < 1e-7);
    assert.equal(frontUv.getY(i), backUv.getY(i));
  }
  wall.dispose();
});

test('pinch selects only the photo highlighted by the reticle', () => {
  const selected = [];
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'SCATTER',
    hoveredPhotoId: 'left',
    _reticleVisible: true,
    _handAim: new THREE.Vector2(0.5, 0.5),
    focusPhoto: (id, fromPinch) => selected.push([id, fromPinch]),
    photoWall: { hasVisiblePhotos: () => true },
    resolveHandPhotoAtNDC: () => 'right',
    triggerSparkAtNDC: () => {},
  });
  experience.grabNearestPhoto(0.25, 0, true);
  experience.hoveredPhotoId = null;
  experience.grabNearestPhoto(0.25, 0, true);
  experience.hoveredPhotoId = 'right';
  experience._reticleVisible = false;
  experience.grabNearestPhoto(0.25, 0, true);
  assert.deepEqual(selected, [['left', true]]);
});

test('gesture aim accepts the nearby rim but never pulls in a distant photo', () => {
  const { wall, camera } = gallery();
  wall.anyOpacityVisible = true;
  wall.items.forEach((item, index) => {
    item.cardGroup.position.set(index ? 2 : -2, 4.25, 0);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  });
  const experience = Object.assign(Object.create(Experience.prototype), {
    photoWall: wall, camera, canvas: { clientHeight: 720 },
    treeParticles: { starBodyDepthAtNDC: () => Infinity },
  });
  assert.equal(experience.resolvePhotoAtNDC(0.15, 0, 4), null);
  assert.equal(experience.resolveHandPhotoAtNDC(0.15, 0), 'right');
  assert.equal(experience.resolveHandPhotoAtNDC(0.20, 0), null);
  wall.items[1].cardGroup.visible = false;
  assert.equal(experience.resolveHandPhotoAtNDC(0.15, 0), null);
  wall.dispose();
});

test('the reticle ignores fine jitter, interpolates between hand samples and hit-tests its own position', () => {
  let displayed;
  let hitX;
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'SCATTER',
    canvas: { clientWidth: 1280, clientHeight: 720 },
    photoWall: { shouldRender: () => true },
    _handAim: new THREE.Vector2(),
    _reticleVisible: false,
    resolveHandPhotoAtNDC: (x) => { hitX = x; return null; },
    onReticleUpdate: (reticle) => { displayed = reticle; },
  });
  const hand = { detected: true, pointerX: 0.25, pointerY: 0.5, x: 0, y: 0, zoomFactor: null };
  const frame = () => experience.applyHandInput(hand, 1 / 60);
  frame();
  assert.equal(displayed.x, 0.25);
  hand.pointerX += 0.001;
  frame();
  assert.equal(displayed.x, 0.25);
  hand.pointerX = 0.75;
  frame();
  const firstStep = displayed.x;
  assert.ok(firstStep > 0.25 && firstStep < 0.75);
  frame();
  assert.ok(displayed.x > firstStep && displayed.x < 0.75);
  assert.equal(hitX, displayed.x * 2 - 1);
  hand.aimFrozen = true;
  const frozenX = displayed.x;
  frame();
  assert.equal(displayed.x, frozenX);
});

test('a quick release lets the flip finish, and a long hold releases immediately', () => {
  let exited = 0;
  let flipRemaining = 0.75;
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'FOCUS',
    focusedPhotoId: 'left',
    photoFocusFromPinch: true,
    photoReleaseAt: Infinity,
    elapsed: 3,
    photoWall: { focusFlipRemaining: () => flipRemaining },
    exitFocus: () => exited++,
  });
  experience.releasePinchedPhoto();
  assert.equal(exited, 0);
  assert.ok(experience.photoReleaseAt > 3.75);
  experience.photoFocusFromPinch = true;
  flipRemaining = 0;
  experience.releasePinchedPhoto();
  assert.equal(exited, 1);
});
test('the visible foreground circle owns overlaps and empty space does not snap to one', () => {
  const { wall, camera } = gallery();
  for (let i = 0; i < wall.items.length; i++) {
    const item = wall.items[i];
    item.cardGroup.position.set(0, 4.25, i * 2);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  }
  wall.anyOpacityVisible = true;
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720, 5), 'right');
  assert.equal(wall.pickAtScreenPoint(camera, 0.09, 0, 720, 5), null);
  wall.items[1].cardGroup.visible = false;
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720), 'left');
  wall.dispose();
});

test('the selected medallion completes two turns and settles face-forward', () => {
  const { wall, camera } = gallery();
  const angles = [];
  for (let i = 0; i < 90; i++) {
    wall.update(1 / 60, 4 + i / 60, camera, 'FOCUS', 'left', 1, 1);
    angles.push(wall.items[0].coin.rotation.y);
  }
  assert.ok(angles.some((angle) => Math.cos(angle) < -0.99));
  assert.ok(Math.max(...angles) >= 3.9 * Math.PI);
  assert.ok(Math.abs(Math.cos(angles.at(-1)) - 1) < 1e-8);
  assert.equal(wall.items[1].coin.rotation.y, 0);
  wall.dispose();
});

test('a circular edge has a small tolerance but two nearby edges never snap', () => {
  const { wall, camera } = gallery();
  wall.anyOpacityVisible = true;
  wall.items.forEach((item, index) => {
    item.cardGroup.position.set(index ? 0.49 : -0.49, 4.25, 0);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  });
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720, 5), null);
  wall.items[1].cardGroup.visible = false;
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720), null);
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720, 5), 'left');
  wall.dispose();
});

test('portrait gallery fits the orbit and separates visible photo centers', () => {
  const { wall, camera } = gallery();
  camera.aspect = 390 / 844;
  camera.updateProjectionMatrix();
  for (let i = 0; i < 10; i++) wall.addPhoto({ id: 'photo-' + i, dataUrl: '' });
  for (let i = 0; i < 80; i++) wall.update(1 / 60, 5 + i / 60, camera, 'SCATTER', null, 1, 1);
  for (const item of wall.items) {
    const point = item.cardGroup.position.clone().project(camera);
    assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1);
    assert.equal(wall.pickAtScreenPoint(camera, point.x, point.y, 844, 5), item.id);
  }
  wall.dispose();
});

test('pinch closures freeze the aim before contact and fire once until the fingers reopen', () => {
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 720 };
  const grabbed = [];
  let released = 0;
  const hand = new HandController({
    hasPhotos: () => true,
    onPinchGrab: (x) => grabbed.push(x),
    onPinchRelease: () => released++,
  });
  const landmarks = (x, ratio) => {
    const result = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.57 }));
    result[0].y = 0.65;
    result[9].y = 0.5;
    result[4].x = x - ratio * 0.075;
    result[8].x = x + ratio * 0.075;
    return result;
  };
  hand._processLandmarks(landmarks(0.70, 0.65), 100);
  hand._processLandmarks(landmarks(0.30, 0.40), 150);
  hand._processLandmarks(landmarks(0.30, 0.20), 200);
  hand._processLandmarks(landmarks(0.29, 0.47), 300);
  hand._processLandmarks(landmarks(0.29, 0.24), 400);
  assert.equal(grabbed.length, 1);
  assert.ok(grabbed[0] < -0.3);
  hand._processLandmarks(landmarks(0.29, 0.65), 500);
  hand._processLandmarks(landmarks(0.29, 0.65), 700);
  assert.equal(released, 1);
  hand._processLandmarks(landmarks(0.29, 0.24), 800);
  assert.equal(grabbed.length, 2);
});

test('a steady 3, 2, 1 gesture triggers fireworks once and resets on timeout or lost tracking', () => {
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 390, innerHeight: 844 };
  let shows = 0;
  const modes = [];
  const hand = new HandController({
    onFireworksGesture: () => shows++,
    onModeCommand: mode => modes.push(mode),
  });
  const pose = (count, at) => {
    const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.55 }));
    points[0].y = 0.65;
    points[9].y = 0.50;
    points[4].x = 0.34;
    for (const [index, tip] of [8, 12, 16, 20].entries()) {
      const x = 0.44 + 0.06 * index;
      points[tip - 2] = { x, y: 0.44 };
      points[tip] = { x, y: index < count ? 0.30 : 0.55 };
    }
    hand._processLandmarks(points, at);
    hand._processLandmarks(points, at + 160);
    hand._processLandmarks(points, at + 320);
  };

  pose(3, 100);
  pose(1, 500);
  pose(3, 1000);
  pose(2, 3800);
  pose(1, 4200);
  pose(3, 4700);
  pose(2, 5100);
  hand._processLandmarks(null, 5500);
  pose(1, 5600);
  assert.equal(shows, 0);

  pose(3, 6100);
  pose(2, 6500);
  pose(1, 6900);
  pose(1, 7300);
  assert.equal(shows, 1);
  assert.ok(!modes.includes('SCATTER'));
  pose(3, 7800);
  pose(2, 8200);
  pose(1, 8600);
  assert.equal(shows, 2);
  pose(4, 9000);
  assert.ok(modes.includes('SCATTER'));
});

test('HandController treats a balled fist as cake aggregation even when thumb touches index tip', () => {
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 720 };
  const labels = [];
  const modes = [];
  let grabs = 0;
  const hand = new HandController({
    hasPhotos: () => true,
    onGestureLabel: (label) => labels.push(label),
    onModeCommand: (mode) => modes.push(mode),
    onPinchGrab: () => { grabs++; },
  });

  const fistLandmarks = () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.56 }));
    lm[0] = { x: 0.5, y: 0.65 };
    lm[9] = { x: 0.5, y: 0.50 }; // palmSize = 0.15
    for (const tip of [8, 12, 16, 20]) {
      lm[tip - 2] = { x: 0.5, y: 0.51 }; // jointDistance = 0.14
      lm[tip] = { x: 0.5, y: 0.55 };     // tipDistance = 0.10 (< 0.14 - 0.012)
    }
    lm[4] = { x: 0.5, y: 0.54 }; // pinchRatio = 0.01 / 0.15 < 0.36
    return lm;
  };

  hand._processLandmarks(fistLandmarks(), 1000);
  hand._processLandmarks(fistLandmarks(), 1250);

  assert.equal(labels.at(-1), '握拳 · 聚合成沙漏');
  assert.deepEqual(modes, ['TREE']);
  assert.equal(grabs, 0);
  assert.equal(hand.handState.aimFrozen, false);
});

test('hand rotation moves smoothly across frames only when the hand moves and stops when still', () => {
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'TREE',
    canvas: { clientWidth: 1280, clientHeight: 720 },
    photoWall: { shouldRender: () => false },
    _handAim: new THREE.Vector2(),
    _reticleVisible: false,
    _handDetected: false,
    _handSmoothX: null,
    _handSmoothY: null,
    _handMovingX: false,
    _handMovingY: false,
    targetYaw: 0,
    targetPitch: 0.36,
    targetDistance: 24,
    onReticleUpdate: () => {},
  });

  // Holding the hand still far off-center does not spin the camera
  const hand = { detected: true, x: -0.8, y: 0.5, pointerX: 0.5, pointerY: 0.5, zoomFactor: null };
  experience.applyHandInput(hand, 1 / 60);
  experience.applyHandInput(hand, 1 / 60);
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience._handDetected, true);
  assert.equal(experience.targetYaw, 0);
  assert.equal(experience.targetPitch, 0.36);

  // Micro-jitter within the start deadzone is ignored
  hand.x = -0.79;
  hand.y = 0.51;
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience.targetYaw, 0);
  assert.equal(experience.targetPitch, 0.36);

  // Moving the hand interpolates smoothly across 60fps frames instead of jumping in one step
  hand.x = -0.5;
  hand.y = 0.3;
  experience.applyHandInput(hand, 1 / 60);
  const firstYaw = experience.targetYaw;
  assert.ok(firstYaw < -0.05 && firstYaw > -0.3);
  experience.applyHandInput(hand, 1 / 60);
  assert.ok(experience.targetYaw < firstYaw);

  // After settling at the new hand position, holding still stops further rotation
  for (let i = 0; i < 30; i++) experience.applyHandInput(hand, 1 / 60);
  assert.ok(experience.targetYaw < -0.45);
  assert.ok(experience.targetPitch < 0.36);
  const stoppedYaw = experience.targetYaw;
  const stoppedPitch = experience.targetPitch;
  experience.applyHandInput(hand, 1 / 60);
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience.targetYaw, stoppedYaw);
  assert.equal(experience.targetPitch, stoppedPitch);

  // Micro-jitter right after stopping still does not wake rotation
  hand.x = -0.492;
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience.targetYaw, stoppedYaw);

  // Moving while pinching syncs anchor and does not jump on release
  hand.pinching = true;
  hand.x = 0.4;
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience.targetYaw, stoppedYaw);
  hand.pinching = false;
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience.targetYaw, stoppedYaw);

  // Losing detection clears hand state and re-entering at a new spot does not jump
  hand.detected = false;
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience._handDetected, false);
  hand.detected = true;
  hand.x = -0.6;
  experience.applyHandInput(hand, 1 / 60);
  assert.equal(experience.targetYaw, stoppedYaw);
});

test('PhotoWall orbits demo memory cards in hourglass mode and swaps them when user uploads a real photo', () => {
  const { wall, camera } = gallery();
  wall.clear();
  wall.seedDefaultMemoryPhotos();
  assert.equal(wall.items.length, 6);
  assert.equal(wall.getUserItems().length, 0);

  for (let i = 0; i < 40; i++) {
    wall.update(0.05, 1.0 + i * 0.05, camera, 'TREE', null, 0, 1);
  }
  assert.equal(wall.shouldRender(), true);
  assert.ok(
    wall.items.every((it) => it.currentOpacity > 0.45 && it.currentOpacity < 0.80),
    'orbiting photos should be clear yet gently translucent in hourglass mode'
  );
  // All 4 varied silhouettes should be assigned across the 6 demo cards with mirrored back UVs
  assert.deepEqual(
    wall.items.slice(0, 4).map((it) => it.shapeKind),
    ['circle', 'heart', 'star', 'roundedRect']
  );
  for (const item of wall.items.slice(0, 4)) {
    const fUv = item.photoMesh.geometry.getAttribute('uv');
    const bUv = item.back.geometry.getAttribute('uv');
    for (let k = 0; k < fUv.count; k++) {
      assert.ok(Math.abs(fUv.getX(k) + bUv.getX(k) - 1) < 1e-6);
    }
  }

  const firstPos = wall.items[0].cardGroup.position.clone();
  for (let i = 0; i < 20; i++) {
    wall.update(0.05, 3.0 + i * 0.05, camera, 'TREE', null, 0, 1);
  }
  assert.ok(wall.items[0].cardGroup.position.distanceTo(firstPos) > 0.15, 'photos should orbit smoothly around the hourglass');
  assert.ok(
    wall.items[0].cardGroup.scale.x > 0.80 && wall.items[0].cardGroup.scale.x < 1.05,
    `orbiting photo scale should be 85% of previous, got ${wall.items[0].cardGroup.scale.x}`
  );

  // Photos lock strictly onto computeOrbitPosition with no random vertical drift
  const expectedPos = new THREE.Vector3();
  const sampleItem = wall.items[0];
  const sampleElapsed = 5.0;
  computeOrbitPosition(sampleItem.orbitR, sampleItem.orbitAngle + sampleElapsed * orbitSpeedForTier(sampleItem.orbitTier), expectedPos);
  for (let i = 0; i < 60; i++) {
    wall.update(0.05, sampleElapsed, camera, 'TREE', null, 0, 1);
  }
  assert.ok(sampleItem.cardGroup.position.distanceTo(expectedPos) < 0.02, 'photo must stay strictly on its orbital track');

  // Dynamic track count: max 8 photos per track
  assert.equal(trackCountForPhotos(0), 0);
  assert.equal(trackCountForPhotos(6), 1);
  assert.equal(trackCountForPhotos(8), 1);
  assert.equal(trackCountForPhotos(9), 2);
  assert.equal(trackCountForPhotos(16), 2);
  assert.equal(trackCountForPhotos(17), 3);
  assert.equal(wall.getTrackCount(), 1, '6 demo cards should use exactly 1 track');

  // Countdown hides orbiting photos cleanly
  for (let i = 0; i < 20; i++) {
    wall.update(0.05, sampleElapsed, camera, 'TREE', null, 0, 1, null, true);
  }
  assert.equal(wall.shouldRender(), false, 'photos must be hidden during countdown');

  wall.addPhoto({ id: 'user-1', dataUrl: 'data:image/png;base64,AA==' });
  assert.equal(wall.items.length, 1);
  assert.equal(wall.getUserItems().length, 1);
  assert.equal(wall.items[0].id, 'user-1');

  wall.dispose();
});

test('PhotoWall hides completely with zero photos and locks new photos directly onto the orbital track from frame 1', () => {
  const { wall, camera } = gallery();
  wall.clear();
  assert.equal(wall.items.length, 0);
  assert.equal(wall.getTrackCount(), 0);
  assert.equal(wall.shouldRender(), false);
  assert.equal(wall.group.visible, false);

  wall.addPhoto({ id: 'u1', dataUrl: 'data:image/png;base64,AA==' });
  const item = wall.items[0];
  const expectedPartial = new THREE.Vector3();
  const partialIntro = 0.78;
  const tSmooth = Math.max(0, Math.min(1, (partialIntro - 0.36) / (0.92 - 0.36)));
  const unfurl = 0.32 + 0.68 * (tSmooth * tSmooth * (3 - 2 * tSmooth));
  computeOrbitPosition(item.orbitR * unfurl, item.orbitAngle + 2.0 * orbitSpeedForTier(item.orbitTier), expectedPartial);

  wall.update(0.016, 2.0, camera, 'TREE', null, 0, partialIntro);
  assert.ok(
    item.cardGroup.position.distanceTo(expectedPartial) < 0.001,
    `expected immediate partial-intro track lock, dist=${item.cardGroup.position.distanceTo(expectedPartial)}`
  );

  const expectedFull = new THREE.Vector3();
  computeOrbitPosition(item.orbitR, item.orbitAngle + 2.05 * orbitSpeedForTier(item.orbitTier), expectedFull);
  wall.update(0.016, 2.05, camera, 'TREE', null, 0, 1.0);
  assert.ok(
    item.cardGroup.position.distanceTo(expectedFull) < 0.001,
    `expected exact full-intro track lock, dist=${item.cardGroup.position.distanceTo(expectedFull)}`
  );

  wall.dispose();
});

test('Time hourglass renders both 2026 and 2027 chambers and keeps particle count stable across year edits', () => {
  const tree = new TreeParticles(THEMES.classicEmerald);
  const count2027 = tree.rebuild(0.16, 1.24);
  assert.ok(count2027 > 15000);
  const positions = tree.geometry.getAttribute('position');
  const kinds = tree.geometry.getAttribute('aKind');
  const specs = tree.geometry.getAttribute('aColorSpec');
  const hourglassR = hourglassRadius;
  let upperYearPts = 0;
  let lowerYearPts = 0;
  let fallingSandPts = 0;
  for (let i = 0; i < kinds.count; i++) {
    const k = Math.round(kinds.getX(i));
    if (k === 15) {
      const px = positions.getX(i);
      const py = positions.getY(i);
      const pz = positions.getZ(i);
      const r3d = Math.hypot(px, pz);
      const maxR = hourglassR(py);
      assert.ok(r3d < maxR, `year particle at y=${py.toFixed(2)} protrudes outside hourglass (${r3d.toFixed(2)} >= ${maxR.toFixed(2)})`);
      if (specs.getX(i) < 3) upperYearPts++;
      else lowerYearPts++;
    } else if (k === 16) {
      fallingSandPts++;
    }
  }
  assert.ok(upperYearPts > 500, `expected upper 2026 particles, got ${upperYearPts}`);
  assert.ok(lowerYearPts > 500, `expected lower 2027 particles, got ${lowerYearPts}`);
  assert.ok(fallingSandPts > 200, `expected falling sand stream particles, got ${fallingSandPts}`);
  assert.ok(tree.hourglassDepthMesh, 'expected hourglass depth-only occluder mesh');
  assert.equal(tree.hourglassDepthMesh.material.colorWrite, false);
  assert.equal(tree.hourglassDepthMesh.material.depthWrite, true);

  tree.setAge('2028年');
  assert.equal(tree.particleCount, count2027);
  tree.dispose();
});

test('TreeParticles updates u_yearProgress for synchronized 2026 drain and 2027 ignite', () => {
  const tree = new TreeParticles(THEMES.classicEmerald);
  assert.equal(tree.uniforms.u_yearProgress.value, 0);
  tree.update(0.016, 1.0, 500, 0, 1, -1, 0, 0.5);
  assert.equal(tree.uniforms.u_yearProgress.value, 0.5);
  tree.update(0.016, 1.5, 500, 0, 1, -1, 0, 1);
  assert.equal(tree.uniforms.u_yearProgress.value, 1);
  tree.update(0.016, 2.0, 500, 0, 1);
  assert.equal(tree.uniforms.u_yearProgress.value, -1);
  tree.dispose();
});

test('hourglass emergence rises bottom-to-top after vortex impact with unhurried duration', () => {
  const treeSrc = readFileSync(new URL('../src/scene/TreeParticles.js', import.meta.url), 'utf8');
  const expSrc = readFileSync(new URL('../src/scene/Experience.js', import.meta.url), 'utf8');
  assert.ok(treeSrc.includes('mix(-0.06, 1.06, smoothstep(0.06, 0.82, u_intro))'));
  assert.ok(expSrc.includes('const HOURGLASS_RISE_T = OPENING_IMPACT_T - 0.15;'));
  assert.ok(expSrc.includes('this.introDuration = 4.2;'));
  assert.ok(treeSrc.includes('(position.y - 6.985) / 1.15'));
  assert.ok(treeSrc.includes('(position.y - 1.030) / 1.28'));
  assert.ok(treeSrc.includes('smoothstep(drainLine - 0.08, drainLine + 0.08, hTop)'));
  assert.ok(treeSrc.includes('smoothstep(fillLine - 0.08, fillLine + 0.08, hBot)'));
  assert.ok(treeSrc.includes('mix(0.20, 1.75, yearLit)'));
  assert.ok(treeSrc.includes('mix(0.14, 1.90, yearLit)'));
});
