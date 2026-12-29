import assert from 'node:assert/strict';
import test from 'node:test';
import { planShow } from '../src/ui/BlessingFinale.js';
import { Controls } from '../src/ui/Controls.js';
import { TreeParticles } from '../src/scene/TreeParticles.js';
import { THEMES } from '../src/config/themes.js';
import { sanitizeManifest } from '../supabase/functions/newyear-share/validation.mjs';

test('keeps optional firework text in shared blessings and bounds both fields', () => {
  const shareId = '12345678-1234-4123-8123-123456789abc';
  const blessing = { to: '给你', lines: ['圣诞快乐'] };
  const manifest = { photos: [], files: [], blessing };
  assert.deepEqual(sanitizeManifest(manifest, shareId).blessing, blessing);

  manifest.blessing = {
    ...blessing,
    sender: '  小雪  ',
    fireworkText: '  愿你 天天开心' + '！'.repeat(24),
  };
  assert.deepEqual(sanitizeManifest(manifest, shareId).blessing, {
    ...blessing,
    sender: '小雪',
    fireworkText: ('愿你 天天开心' + '！'.repeat(24)).slice(0, 24),
  });

  manifest.blessing = { ...blessing, sender: '雪'.repeat(20), fireworkText: ' ' };
  assert.deepEqual(sanitizeManifest(manifest, shareId).blessing, {
    ...blessing,
    sender: '雪'.repeat(16),
  });
});

test('sanitizes blessing age in shared manifest and rebuilds tree year topper particles', () => {
  const shareId = '12345678-1234-4123-8123-123456789abc';
  const manifest = {
    photos: [],
    files: [],
    blessing: { to: '给你', age: ' 2027年! ', lines: ['新年快乐'] },
  };
  assert.equal(sanitizeManifest(manifest, shareId).blessing.age, '2027');

  manifest.blessing.age = 'abc';
  assert.equal('age' in sanitizeManifest(manifest, shareId).blessing, false);

  const tree = new TreeParticles(THEMES.pinkGold);
  const initialCount = tree.rebuild(0.16, 1.24);
  assert.ok(initialCount > 10000);
  assert.equal(tree.ageText, '2027');
  tree.setAge('2028年');
  assert.equal(tree.ageText, '2028');
  assert.equal(tree.particleCount, initialCount);
  tree.setAge('');
  assert.equal(tree.ageText, '');
  assert.ok(tree.particleCount > 10000);
  tree.dispose();
});

test('final salvo fires together across the sky after overlapping multicolour volleys', () => {
  for (const compact of [false, true]) {
    const shells = planShow(compact);
    const last = Math.max(...shells.map(s => s.start));
    const finale = shells.filter(s => s.start === last);
    assert.ok(finale.length >= 9);
    const centerBig = finale.find(s => s.x === 0.5 && s.big);
    assert.ok(centerBig);
    assert.equal(centerBig.style, 'grandCorona');
    assert.ok(centerBig.size >= (compact ? 0.65 : 0.72));
    assert.ok(finale.some(s => s.x < 0.2) && finale.some(s => s.x > 0.8));
    assert.ok(new Set(finale.map(s => s.color)).size >= 5);
    assert.ok(new Set(shells.map(s => s.style)).size >= 6);
    const earlier = shells.filter(s => s.start < last);
    assert.ok(earlier.some(s => earlier.filter(b => b.start === s.start).length >= 3));
    assert.ok(earlier.length >= 14);
  }
});

function mockOpening(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const element = () => ({
    children: [],
    textContent: '',
    classList: { add: t.mock.fn(), remove() {}, toggle() {}, contains: () => true },
    appendChild(child) { this.children.push(child); },
    remove() {},
  });
  globalThis.document = { createElement: element };
  globalThis.localStorage = { getItem: () => null };
  globalThis.requestAnimationFrame = () => {};
  t.after(() => {
    delete globalThis.document;
    delete globalThis.localStorage;
    delete globalThis.requestAnimationFrame;
  });

  return Object.assign(Object.create(Controls.prototype), {
    blessing: { to: '雪', lines: ['祝福', ''] },
    blessingModal: element(),
    introPoetry: element(),
    poetryToEl: element(),
    poetryLinesEl: element(),
    poetryRunId: 0,
    poetryTimers: [],
    experience: {
      mode: 'TREE', photoFireworks: { playing: false }, cancelCountdown() {},
      photoWall: { items: [] },
      startCountdown: t.mock.fn(), startPhotoFireworks: t.mock.fn(),
    },
    finale: { cancel: t.mock.fn(), play: t.mock.fn() },
    _preloadBlessingFonts: async () => true,
    _waitForBlessingFonts: async () => true,
  });
}

test('fades the blessing for three seconds after the last character before playing full-screen fireworks and countdown', async (t) => {
  const controls = mockOpening(t);
  await controls.playIntroPoetry();

  const line = controls.poetryLinesEl.children[0];
  const startedFading = () => controls.introPoetry.classList.add.mock.calls
    .some((call) => call.arguments[0] === 'is-fading');
  t.mock.timers.tick(313);
  assert.equal(line.textContent, '祝');
  assert.equal(startedFading(), false);
  t.mock.timers.tick(1);
  assert.equal(line.textContent, '祝福');
  assert.equal(startedFading(), true);
  t.mock.timers.tick(2999);
  assert.equal(controls.finale.play.mock.callCount(), 0);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(controls.finale.play.mock.callCount(), 1, 'should play full-screen fireworks before countdown');
  const [, completeFinale, opts] = controls.finale.play.mock.calls[0].arguments;
  assert.equal(opts, undefined);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
  assert.equal(controls.experience.startCountdown.mock.callCount(), 0);
  completeFinale();
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, [{ skipEmptyFinale: true }]);
});

test('keeps the default opening blessing and auto-plays photo-free fireworks on an empty first visit', async (t) => {
  const controls = mockOpening(t);
  controls.blessing = controls._loadBlessing();
  const playback = [];
  controls.onOpeningPlaybackChange = () => playback.push(controls.openingPlaying);
  await controls.playIntroPoetry();
  t.mock.timers.tick(3000);
  assert.ok(controls.poetryLinesEl.children[0].textContent.length > 0);
  t.mock.timers.tick(3000);
  await Promise.resolve();
  assert.equal(controls.finale.play.mock.callCount(), 0);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, []);
  assert.deepEqual(playback, [true, false]);
});

test('cancelling the opening stops its playback, full-screen fireworks, and pending countdown', async (t) => {
  const controls = mockOpening(t);
  const playback = [];
  controls.onOpeningPlaybackChange = () => playback.push(controls.openingPlaying);
  await controls.playIntroPoetry();
  t.mock.timers.tick(314);
  t.mock.timers.tick(3000);
  assert.equal(controls.finale.play.mock.callCount(), 1);
  const [, lateComplete] = controls.finale.play.mock.calls[0].arguments;
  controls.cancelIntroPoetry();
  assert.equal(controls.finale.cancel.mock.callCount(), 2);
  lateComplete();
  t.mock.timers.tick(5000);
  assert.deepEqual(playback, [true, false]);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
});

test('automatic fireworks still play with a saved signer, firework text, or uploaded photo', async (t) => {
  const controls = mockOpening(t);
  const playOpening = async () => {
    await controls.playIntroPoetry();
    t.mock.timers.tick(3000);
    t.mock.timers.tick(3000);
  };
  for (const field of ['sender', 'fireworkText']) {
    controls.blessing = { ...controls._loadBlessing(), [field]: '小雪' };
    controls.experience.startPhotoFireworks.mock.resetCalls();
    controls.finale.play.mock.resetCalls();
    await playOpening();
    assert.equal(controls.finale.play.mock.callCount(), 1);
    assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
    controls.finale.play.mock.calls[0].arguments[1]();
    assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
    assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, [{ skipEmptyFinale: true }]);
  }
  controls.blessing = controls._loadBlessing();
  controls.experience.startPhotoFireworks.mock.resetCalls();
  controls.finale.play.mock.resetCalls();
  let finishLoading;
  controls.storedPhotosReady = new Promise(resolve => { finishLoading = resolve; });
  await playOpening();
  assert.equal(controls.finale.play.mock.callCount(), 0);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
  controls.experience.photoWall.items.push({ dataUrl: 'uploaded-photo' });
  finishLoading();
  await Promise.resolve();
  assert.equal(controls.finale.play.mock.callCount(), 1);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
  controls.finale.play.mock.calls[0].arguments[1]();
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, [{ skipEmptyFinale: true }]);
});

test('zero-photo replay, shared link, and fireworks button launch photo-free fireworks show', async (t) => {
  const controls = mockOpening(t);
  controls.blessing = controls._loadBlessing();
  await controls.playIntroPoetry();
  t.mock.timers.tick(3000);
  t.mock.timers.tick(3000);
  await Promise.resolve();
  assert.equal(controls.finale.play.mock.callCount(), 0);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, []);

  controls.experience.startPhotoFireworks.mock.resetCalls();
  controls.shared = true;
  await controls.playIntroPoetry();
  t.mock.timers.tick(3000);
  t.mock.timers.tick(3000);
  await Promise.resolve();
  assert.equal(controls.finale.play.mock.callCount(), 0);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, []);

  controls.experience.startPhotoFireworks.mock.resetCalls();
  controls.finale.cancel.mock.resetCalls();
  controls.startFireworks();
  assert.equal(controls.finale.cancel.mock.callCount(), 2);
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.deepEqual(controls.experience.startPhotoFireworks.mock.calls[0].arguments, []);
});
