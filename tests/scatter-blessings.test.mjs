import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { THEMES } from '../src/config/themes.js';
import {
  DEFAULT_SCATTER_PHRASES,
  ScatterBlessings,
  buildBlessingLayout,
} from '../src/scene/ScatterBlessings.js';
import { TreeParticles } from '../src/scene/TreeParticles.js';

test('buildBlessingLayout produces staggered hero, 5 featured, and 44 fast-swirling literary phrases with valid 3D coordinates', () => {
  const layout = buildBlessingLayout('2027', []);
  const heroItems = layout.filter((x) => x.tier === 'hero');
  const heroTexts = heroItems.map((x) => x.text);
  const featuredTexts = layout.filter((x) => x.tier === 'featured').map((x) => x.text);
  const driftItems = layout.filter((x) => x.tier === 'drift');

  assert.deepEqual(heroTexts, ['新年快乐', '2027', '好运常在']);
  assert.deepEqual(featuredTexts, ['平安喜乐', '奉旨发财', '瑞羊迎春好前程', '岁岁常欢愉', '年年皆胜意']);
  assert.equal(DEFAULT_SCATTER_PHRASES.length, 44);
  assert.equal(driftItems.length, 44);
  assert.equal(layout.length, 52);

  // Staggered diagonal hero positions (not stacked in a single X column)
  const heroXs = new Set(heroItems.map((x) => x.pos[0]));
  assert.ok(heroXs.size >= 3, 'hero blessings should be staggered horizontally');
  assert.ok(heroItems[0].pos[0] > 0 && heroItems[1].pos[0] < 0 && heroItems[2].pos[0] > 0);

  // Unique stable IDs and faster orbital drift speeds
  assert.equal(new Set(layout.map((x) => x.id)).size, layout.length);
  for (const item of driftItems) {
    assert.ok(Math.abs(item.orbitSpeed) >= 0.05, `drift speed too slow: ${item.orbitSpeed}`);
  }

  for (const item of layout) {
    assert.ok(typeof item.id === 'string' && item.id.length > 0);
    assert.equal(item.pos.length, 3);
    assert.ok(item.pos.every(Number.isFinite));
    assert.ok(item.scale > 0);
  }
});

test('buildBlessingLayout blends custom user lines and updates year cleanly', () => {
  const custom = ['星光不问赶路人', '平安顺遂常安乐', '', 'a'.repeat(40)];
  const layout = buildBlessingLayout('2028', custom);
  const texts = layout.map((x) => x.text);
  assert.ok(texts.includes('2028'));
  assert.ok(texts.includes('星光不问赶路人'));
  assert.ok(texts.includes('平安顺遂常安乐'));
  assert.ok(!texts.includes('a'.repeat(40)));
});

test('ScatterBlessings toggles visibility by mode, dims in FOCUS, adapts across all themes, and disposes cleanly', () => {
  const blessings = new ScatterBlessings(THEMES.pinkGold);
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 5, -20);
  camera.lookAt(0, 5, 0);

  blessings.update(0.016, 1.0, camera, 0.0, 1.0, 'TREE', false);
  assert.equal(blessings.shouldRender(), false);
  assert.equal(blessings.group.visible, false);

  blessings.update(0.016, 1.0, camera, 1.0, 1.0, 'SCATTER', false);
  assert.equal(blessings.shouldRender(), true);
  assert.equal(blessings.group.visible, true);

  const scatterAlpha = blessings.currentAlpha;
  for (let i = 0; i < 40; i++) {
    blessings.update(0.05, 1.0 + i * 0.05, camera, 1.0, 1.0, 'FOCUS', false);
  }
  assert.ok(blessings.currentAlpha < scatterAlpha * 0.35, 'should dim noticeably in FOCUS mode');

  for (const theme of Object.values(THEMES)) {
    blessings.setTheme(theme);
    blessings.update(0.2, 2.0, camera, 1.0, 1.0, 'SCATTER', false);
    const sample = blessings.entries[0].material.uniforms;
    assert.ok(Number.isFinite(sample.u_textColor.value.r));
    assert.ok(Number.isFinite(sample.u_glowColor.value.r));
  }

  blessings.setYear('2029');
  assert.equal(blessings.entries[1].meta.text, '2029');

  blessings.setCustomLines(['万事顺心']);
  assert.ok(blessings.entries.some((e) => e.meta.text === '万事顺心'));

  blessings.dispose();
  assert.equal(blessings.entries.length, 0);
});

test('ScatterBlessings supports raycast picking, click-to-focus zoom, and dims other phrases', () => {
  const blessings = new ScatterBlessings(THEMES.pinkGold);
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 5, -20);
  camera.lookAt(0, 5, 0);
  camera.updateMatrixWorld();

  for (let i = 0; i < 30; i++) {
    blessings.update(0.05, 1.0 + i * 0.05, camera, 1.0, 1.0, 'SCATTER', false);
  }

  const hero = blessings.entries.find((e) => e.meta.id === 'hero-1');
  assert.ok(hero, 'expected hero-1 (year) entry');
  const projected = hero.currentPos.clone().project(camera);
  const hit = blessings.pickAtScreenPoint(camera, projected.x, projected.y);
  assert.ok(hit, 'expected pickAtScreenPoint to hit projected hero blessing');
  assert.equal(hit.id, 'hero-1');
  assert.ok(Number.isFinite(hit.depth) && hit.depth > 0);

  const initialPos = hero.currentPos.clone();
  for (let i = 0; i < 40; i++) {
    blessings.update(0.05, 3.0 + i * 0.05, camera, 1.0, 1.0, 'FOCUS', false, 'hero-1', null);
  }
  assert.equal(hero.sortDepth, -2, 'focused blessing should sort in front of all photos');
  assert.equal(hero.material.depthTest, false, 'focused blessing should disable depthTest');
  assert.ok(hero.currentAlpha > 0.9, 'focused blessing should stay bright');
  assert.ok(hero.currentPos.distanceTo(camera.position) < initialPos.distanceTo(camera.position), 'focused blessing should zoom closer to camera');

  const other = blessings.entries.find((e) => e.meta.id === 'hero-0');
  assert.equal(other.material.depthTest, true, 'non-focused blessing should depth-test against the 3D heart');
  assert.ok(other.currentAlpha < 0.25, 'unfocused blessings should dim in FOCUS mode');

  blessings.dispose();
});

test('ScatterBlessings shares uniforms across entries with distinct atlas uvRects and culls behind-camera phrases', () => {
  const blessings = new ScatterBlessings(THEMES.classicEmerald);
  assert.equal(blessings.entries.length, 52);

  const first = blessings.entries[0].material.uniforms;
  const rectKeys = new Set();
  for (const entry of blessings.entries) {
    const u = entry.material.uniforms;
    assert.equal(u.u_map, first.u_map);
    assert.equal(u.u_textColor, first.u_textColor);
    assert.equal(u.u_glowColor, first.u_glowColor);
    assert.equal(u.u_time, first.u_time);
    const r = u.u_uvRect.value;
    assert.ok(r.x >= 0 && r.z <= 1 && r.x < r.z, `invalid u range: ${r.x}..${r.z}`);
    assert.ok(r.y >= 0 && r.w <= 1 && r.y < r.w, `invalid v range: ${r.y}..${r.w}`);
    rectKeys.add(`${r.x.toFixed(4)},${r.y.toFixed(4)},${r.z.toFixed(4)},${r.w.toFixed(4)}`);
  }
  assert.equal(rectKeys.size, 52, 'every entry should have its own distinct atlas cell');

  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 5, -12);
  camera.lookAt(0, 5, 0);
  camera.updateMatrixWorld();

  for (let i = 0; i < 30; i++) {
    blessings.update(0.05, 1.0 + i * 0.05, camera, 1.0, 1.0, 'SCATTER', false);
  }
  const hero = blessings.entries.find((e) => e.meta.id === 'hero-1');
  assert.equal(hero.mesh.visible, true, 'centered hero entry should remain visible');

  const behindEntries = blessings.entries.filter((e) => e.meta.tier === 'drift' && e.currentPos.z < -12.1);
  assert.ok(behindEntries.length > 0, 'expected some drift entries behind camera');
  for (const entry of behindEntries) {
    assert.equal(entry.mesh.visible, false, `behind-camera entry ${entry.meta.id} should be culled`);
  }

  blessings.dispose();
});

test('TreeParticles creates volumetric 3D scatter heart with dual rings, toggles visibility by scatter/focus, and disposes cleanly', () => {
  const tree = new TreeParticles(THEMES.classicEmerald);
  assert.ok(tree.scatterHeartPoints, 'expected scatterHeartPoints');
  const posAttr = tree.scatterHeartGeometry.getAttribute('position');
  const roleAttr = tree.scatterHeartGeometry.getAttribute('aRole');
  assert.ok(
    posAttr.count >= 9000,
    `expected at least 9000 detailed heart and ring particles, got ${posAttr.count}`
  );
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    if (roleAttr.getX(i) === 4) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  assert.ok(maxX - minX > 7.0, `expected wide heart contour > 7.0, got ${(maxX - minX).toFixed(2)}`);
  assert.ok(maxY - minY > 6.5, `expected tall heart contour > 6.5, got ${(maxY - minY).toFixed(2)}`);
  assert.equal(tree.scatterHeartPoints.visible, false);
  assert.ok(tree.scatterHeartDepthMesh, 'expected scatterHeartDepthMesh');
  assert.equal(tree.scatterHeartDepthMesh.material.colorWrite, false);
  assert.equal(tree.scatterHeartDepthMesh.material.depthWrite, true);
  assert.equal(tree.scatterHeartDepthMesh.renderOrder, -10);
  assert.equal(tree.scatterHeartDepthMesh.visible, false);

  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 4.65, -20);
  camera.lookAt(0, 4.65, 0);
  camera.updateMatrixWorld();

  tree.update(0.016, 1.0, 500, 0.0, 1.0, -1, 0, -1, 0);
  assert.equal(tree.scatterHeartPoints.visible, false, 'hidden in TREE mode');
  assert.equal(tree.scatterHeartDepthMesh.visible, false, 'depth mesh hidden in TREE mode');
  assert.equal(tree.scatterHeartDepthAtNDC(camera, 0, 0), Infinity, 'no heart occlusion in TREE mode');

  tree.update(0.016, 1.5, 500, 1.0, 1.0, -1, 0, -1, 0);
  assert.equal(tree.scatterHeartPoints.visible, true, 'visible in SCATTER mode');
  assert.equal(tree.scatterHeartDepthMesh.visible, true, 'depth mesh visible in SCATTER mode');
  assert.ok(Math.abs(tree.scatterHeartDepthMesh.position.y - 4.65) < 0.2, 'depth mesh synced around heart center');
  const heartDepth = tree.scatterHeartDepthAtNDC(camera, 0, 0);
  assert.ok(Number.isFinite(heartDepth) && heartDepth > 12 && heartDepth < 28, `expected heart depth between front and back rings, got ${heartDepth}`);

  const dimBefore = tree.scatterHeartUniforms.u_focusDim.value;
  tree.update(0.15, 2.0, 500, 1.0, 1.0, -1, 0, -1, 1);
  assert.ok(
    tree.scatterHeartUniforms.u_focusDim.value > dimBefore,
    'u_focusDim should increase when focusing'
  );

  tree.setTreeVisible(false);
  assert.equal(tree.scatterHeartPoints.visible, false, 'hidden when tree is hidden');
  assert.equal(tree.scatterHeartDepthMesh.visible, false, 'depth mesh hidden when tree is hidden');

  tree.dispose();
});
