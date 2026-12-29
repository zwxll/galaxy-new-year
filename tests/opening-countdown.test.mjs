import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  COUNTDOWN_END,
  OPENING_IMPACT_T,
  OPENING_DURATION,
  OpeningCountdown,
  streamPosAt,
  getOpeningCameraState,
} from '../src/scene/OpeningCountdown.js';
import {
  SheepParticles,
  buildSheepGeometry,
  buildSheepMeshGeometry,
} from '../src/scene/SheepParticles.js';
import { THEMES, THEME_ORDER } from '../src/config/themes.js';

test('streamPosAt is continuous across countdown-to-plunge seam and converges to impact point', () => {
  for (let s = 0; s < 3; s++) {
    const before = streamPosAt(COUNTDOWN_END - 1e-4, s);
    const after = streamPosAt(COUNTDOWN_END + 1e-4, s);
    const gap = Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]);
    assert.ok(gap < 0.05, `stream ${s} seam gap ${gap} should be < 0.05`);

    const impact = streamPosAt(OPENING_IMPACT_T, s);
    const dist = Math.hypot(impact[0], impact[1] - 0.05, impact[2]);
    assert.ok(dist < 0.05, `stream ${s} impact dist ${dist} should converge to (0, 0.05, 0)`);
  }
});

test('getOpeningCameraState smoothly hands off into standard front camera at OPENING_DURATION', () => {
  const end = getOpeningCameraState(OPENING_DURATION, 23.0, false);
  assert.equal(end.fov, 47);
  assert.equal(end.roll, 0);
  assert.ok(Math.abs(end.pos[0]) < 1e-3);
  assert.ok(Math.abs(end.target[1] - 4.25) < 1e-3);
  assert.ok(end.pos[2] < -10);
});

test('OpeningCountdown emits 3, 2, 1 once in order, populates sky & 9 silk waves, rebuilds across qualities, and disposes cleanly', () => {
  const opening = new OpeningCountdown();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 4, -14);
  const digits = [];

  assert.equal(opening.silkRibbons.length, 9);
  assert.ok(opening.skyFireworkLines.geometry.getAttribute('aCenter').count > 0);
  assert.ok(opening.skyFireworkEmbers.geometry.getAttribute('aCenter').count > 0);
  assert.ok(opening.skyPetalPoints.geometry.getAttribute('position').count === 140);

  for (const scale of [0.16, 0.30, 0.56]) {
    opening.rebuild(scale);
    assert.ok(opening.roadGeom.getAttribute('position').count >= 2400);
    opening.roadGeom.computeBoundingBox();
    const width = opening.roadAuroraMesh.geometry.parameters.width;
    assert.ok(width <= 19 && width >= 10);
    assert.ok(opening.roadGeom.boundingBox.min.x >= -width / 2);
    assert.ok(opening.roadGeom.boundingBox.max.x <= width / 2);
    assert.ok(opening.bokehGeom.getAttribute('position').count >= 260);
    assert.ok(opening.skyStarGeom.getAttribute('position').count >= 400);
  }

  for (let t = 0; t <= OPENING_DURATION + 0.2; t += 0.1) {
    opening.update(t, camera, 600, { onDigit: (d) => digits.push(d) });
  }
  assert.deepEqual(digits, [3, 2, 1]);
  assert.equal(opening.getHorizonGlow(0.5), 1);
  assert.equal(opening.getHorizonGlow(OPENING_DURATION), 0);
  assert.equal(opening.group.visible, false);

  opening.reset();
  assert.equal(opening.group.visible, true);
  const digitsReplay = [];
  opening.update(0.3, camera, 600, { onDigit: (d) => digitsReplay.push(d) });
  assert.deepEqual(digitsReplay, [3]);

  opening.dispose();
});

test('classicEmerald is the default emerald green-gold theme and opening hides fireworks and countdown text', () => {
  assert.equal(THEME_ORDER[0], 'classicEmerald');
  assert.equal(THEMES.classicEmerald.name, '经典绿金');

  const opening = new OpeningCountdown();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 4.2, -14);
  camera.lookAt(0, 3.6, 0);
  camera.updateMatrixWorld();

  assert.ok(opening.countdownTitle, 'expected countdownTitle particle cloud');
  assert.ok(opening.countdownTitle.pts.geometry.getAttribute('position').count > 1000);

  const digits = [];
  opening.update(0.5, camera, 600, { onDigit: (d) => digits.push(d) });
  assert.deepEqual(digits, [3]);
  assert.equal(opening.countdownTitle.pts.visible, false, 'countdown title should be hidden during opening');
  assert.equal(opening.digits['3'].pts.visible, false, 'countdown digits should be hidden during opening');
  assert.equal(opening.skyFireworkLines.visible, false, 'opening sky fireworks should be hidden');
  assert.equal(opening.skyFireworkEmbers.visible, false, 'opening sky embers should be hidden');
  assert.equal(opening.skyFireworkUniforms.u_alpha.value, 0);

  opening.update(OPENING_IMPACT_T + 0.15, camera, 600);
  assert.equal(opening.shockwavePoints.visible, false, 'post-ram shockwave rings should remain hidden');
  assert.equal(opening.shockwaveUniforms.u_alpha.value, 0);
  assert.equal(opening.vortexArcs.visible, false, 'post-ram vortex arcs should remain hidden');

  opening.dispose();
});

test('OpeningCountdown renders big bright 3D-particle 2027 marker only and updates with setYear', () => {
  const opening = new OpeningCountdown();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 4.2, -14);
  camera.lookAt(0, 0.6, 2);
  camera.updateMatrixWorld();

  assert.equal(opening.pathYearMarkers, undefined);
  assert.equal(opening.pathYearMarker.endYear, '2027');
  assert.ok(opening.pathYearMarker.pts.geometry.getAttribute('position').count >= 12000);
  assert.ok(opening.pathYearMarker.glints.geometry.getAttribute('position').count >= 16);

  opening.update(1.45, camera, 600);
  assert.equal(opening.pathYearMarker.root.visible, true);
  assert.ok(opening.pathYearMarker.uniforms.u_alpha.value > 0.8);

  opening.updatePreview(99, camera, 600);
  assert.equal(opening.pathYearMarker.root.visible, true);
  assert.equal(opening.pathYearMarker.uniforms.u_alpha.value, 0.95);
  assert.equal(opening.pathYearMarker.uniforms.u_disperse.value, 0);

  opening.setYear('2028');
  assert.equal(opening.pathYearMarker.endYear, '2028');

  opening.dispose();
  assert.equal(opening.pathYearMarker, null);
});

test('Fleece is a continuous surface from rump to muzzle with matching neck and head weights', () => {
  const mesh = buildSheepMeshGeometry();
  const { position, aPart, aRole, aJoint, aNormal } = mesh.attributes;
  const skin = i => aPart.getX(i) <= 1 && aRole.getX(i) === 0;
  const neighbors = Array.from({ length: position.count }, () => []);
  const index = mesh.index.array;
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[i + k], b = index[i + (k + 1) % 3];
      if (skin(a) && skin(b)) neighbors[a].push(b);
    }
  }
  const connected = new Set([neighbors.findIndex(n => n.length)]);
  for (const i of connected) {
    for (const j of neighbors[i]) {
      connected.add(j);
      assert.ok(Math.abs(aJoint.getX(i) - aJoint.getX(j)) < 0.1);
    }
    assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(aNormal, i).length() - 1) < 1e-4);
    if (position.getZ(i) > 0.62) assert.equal(aJoint.getX(i), 1);
  }
  assert.equal(connected.size, neighbors.filter(n => n.length).length);
  mesh.dispose();
});

test('One running ram has four jointed legs, solid eyes, attached glitter and a stable heading', () => {
  const meshGeom = buildSheepMeshGeometry();
  assert.ok(meshGeom.index && meshGeom.index.count > 0, 'mesh must be indexed');
  const mPos = meshGeom.getAttribute('position');
  const mNrm = meshGeom.getAttribute('aNormal');
  const mUv = meshGeom.getAttribute('aUv');
  const mFade = meshGeom.getAttribute('aFade');
  const mPart = meshGeom.getAttribute('aPart');
  assert.equal(mNrm.count, mPos.count);
  assert.equal(mUv.count, mPos.count);
  assert.equal(mFade.count, mPos.count);
  assert.ok(Number.isFinite(meshGeom.boundingSphere.radius) && meshGeom.boundingSphere.radius > 0);
  const meshParts = new Set();
  for (let i = 0; i < mPart.count; i++) meshParts.add(mPart.getX(i));
  for (let p = 0; p <= 7; p++) assert.ok(meshParts.has(p), `mesh missing part ${p}`);
  const eyes = new Set();
  const horns = [new THREE.Box3(), new THREE.Box3()];
  const joints = Array.from({ length: 4 }, () => new Set());
  for (let i = 0; i < mPos.count; i++) {
    if (meshGeom.attributes.aRole.getX(i) === 4) eyes.add(Math.sign(mPos.getX(i)));
    const part = mPart.getX(i);
    if (part === 1 && meshGeom.attributes.aRole.getX(i) === 2) {
      horns[Number(mPos.getX(i) > 0)].expandByPoint(new THREE.Vector3().fromBufferAttribute(mPos, i));
    }
    if (part >= 4) joints[part - 4].add(meshGeom.attributes.aJoint.getX(i));
  }
  assert.deepEqual(eyes, new Set([-1, 1]));
  for (const horn of horns) {
    assert.ok(horn.min.y > 1 && horn.max.y > 1.6, 'horn arches above the ears');
    assert.ok(horn.max.x - horn.min.x > 0.8, 'horn sweeps outward');
  }
  for (const weights of joints) assert.ok(weights.has(0) && weights.has(1) && weights.size > 2);
  meshGeom.dispose();

  const dustGeom = buildSheepGeometry(20271);
  const dPos = dustGeom.getAttribute('position');
  assert.ok(dPos.count >= 5000, `expected >= 5000 fine stardust particles, got ${dPos.count}`);
  assert.equal(dustGeom.getAttribute('aNormal').count, dPos.count);
  assert.equal(dustGeom.getAttribute('aFade').count, dPos.count);
  const parts = dustGeom.getAttribute('aPart');
  const roles = dustGeom.getAttribute('aRole');
  const seenParts = new Set();
  let eyeCount = 0;
  for (let i = 0; i < parts.count; i++) {
    seenParts.add(parts.getX(i));
    if (roles.getX(i) === 4) eyeCount++;
  }
  for (let p = 0; p <= 7; p++) assert.ok(seenParts.has(p), `stardust missing part ${p}`);
  assert.equal(eyeCount, 2, 'one catchlight per eye');
  dustGeom.dispose();

  const sheep = new SheepParticles();
  assert.equal(sheep.items.length, 1, 'should render only one ram');
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 4, -14);
  camera.lookAt(0, 3, 0);
  camera.updateMatrixWorld();

  for (let t = 0; t <= OPENING_IMPACT_T; t += 0.5) {
    const pos = streamPosAt(t, 0);
    const a = streamPosAt(t - 0.02, 0);
    const b = streamPosAt(t + 0.02, 0);
    const vel = [(b[0] - a[0]) / 0.04, (b[1] - a[1]) / 0.04, (b[2] - a[2]) / 0.04];
    sheep.update(t, camera, 600, pos, vel, 1, 1);
    const u = sheep.items[0].uniforms;
    assert.ok(Number.isFinite(u.u_gaitPhase.value));
    assert.ok(Number.isFinite(u.u_center.value.x));
    const bx = u.u_basisX.value;
    const by = u.u_basisY.value;
    const bz = u.u_basisZ.value;
    assert.ok(Math.abs(bx.length() - 1) < 1e-4);
    assert.ok(Math.abs(by.length() - 1) < 1e-4);
    assert.ok(Math.abs(bz.length() - 1) < 1e-4);
    assert.ok(Math.abs(bx.dot(bz)) < 1e-4);
    assert.ok(Math.abs(by.dot(bz)) < 1e-4);
    const vLen = Math.hypot(...vel);
    if (vLen > 0.1) {
      const dotFwd = (bz.x * vel[0] + bz.y * vel[1] + bz.z * vel[2]) / vLen;
      assert.ok(dotFwd > 0.99, `ram at t=${t} should face forward along velocity`);
    }
  }
  sheep.dispose();
});

test('The single ram stays in frame in portrait and landscape before fading into the trail', () => {
  const opening = new OpeningCountdown();
  for (const aspect of [390 / 844, 16 / 9]) {
    const camera = new THREE.PerspectiveCamera(47, aspect, 0.1, 180);
    for (let frame = 0; frame <= 24; frame++) {
      const t = COUNTDOWN_END * frame / 24;
      const state = opening.getCameraState(t, 23, aspect < 1);
      camera.fov = state.fov;
      camera.updateProjectionMatrix();
      camera.position.set(...state.pos);
      camera.lookAt(...state.target);
      camera.rotateZ(state.roll);
      camera.updateMatrixWorld();
      opening.update(t, camera, 720);
      assert.ok(opening.sheep.group.visible);
      const u = opening.sheep.items[0].uniforms;
      // Bounds include the extended hooves beyond the shoulder and rump.
      for (const z of [-2.7, 1.3]) {
        const edge = u.u_center.value.clone().addScaledVector(u.u_basisZ.value, z * u.u_scale.value);
        assert.ok(Math.abs(edge.project(camera).x) < 1, 'ram cropped at t=' + t);
      }
    }
    opening.update(COUNTDOWN_END + 0.5, camera, 720);
    assert.equal(opening.sheep.group.visible, false);
    assert.ok(opening.trailUniforms.u_alpha.value > 0);
    opening.reset();
  }
  opening.dispose();
});

test('The ram travels along the road and planted hooves move with the road surface', () => {
  const opening = new OpeningCountdown();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  const { uniforms: u } = opening.sheep.items[0];
  const lastContacts = new Array(4);
  const samples = [0, 0, 0, 0];
  const lastFold = [];
  let prevZ = -Infinity;
  for (let i = 0; i <= 144; i++) {
    opening.update(i / 60, camera, 600);
    const { x, y, z } = u.u_center.value;
    assert.ok(Math.abs(x) < 0.5 && z > prevZ, 'follow the road toward +Z');
    assert.ok(u.u_scale.value < 1.4);
    prevZ = z;
    u.u_legAngles.value.forEach(({ x: swing, y: fold }, leg) => {
      assert.ok(Math.abs(fold) > 0.08, 'joint must not lock straight');
      if (i > 0) assert.ok(Math.abs(fold - lastFold[leg]) < 0.3, 'abrupt joint rotation');
      lastFold[leg] = fold;
      const lift = leg < 2 ? u.u_lift.value.x : u.u_lift.value.y;
      const down = 0.68 * Math.cos(swing) + 0.65 * Math.cos(swing + fold);
      const height = y + (lift - down) * u.u_scale.value;
      assert.ok(height >= -0.401, 'hoof must not penetrate the road');
      if (height > -0.3999) {
        lastContacts[leg] = undefined;
        return;
      }
      const offset = -0.68 * Math.sin(swing) - 0.65 * Math.sin(swing + fold);
      const contact = z + offset * u.u_scale.value - opening.roadUniforms.u_roadFlowZ.value;
      if (lastContacts[leg] !== undefined) {
        assert.ok(Math.abs(lastContacts[leg] - contact) < 0.002, 'hoof slides during stance');
        samples[leg]++;
      }
      lastContacts[leg] = contact;
    });
  }
  assert.ok(samples.every(n => n > 16));
  opening.dispose();
});
