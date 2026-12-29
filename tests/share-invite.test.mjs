import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatInviteRecipient,
  formatInviteCardSubtitle,
  getCountdownMeta,
  ShareInviteOverlay,
} from '../src/ui/ShareInviteOverlay.js';
import { SoundEngine } from '../src/audio/SoundEngine.js';

function makeClassList() {
  const set = new Set();
  return {
    add: (...names) => names.forEach((n) => set.add(n)),
    remove: (...names) => names.forEach((n) => set.delete(n)),
    contains: (name) => set.has(name),
  };
}

function makeEl(extra = {}) {
  const listeners = new Map();
  return {
    hidden: false,
    textContent: '',
    offsetWidth: 100,
    classList: makeClassList(),
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
    click() {
      listeners.get('click')?.();
    },
    ...extra,
  };
}

function makeDigitSlot(initial) {
  const spans = {
    '.flip-top span': { textContent: initial },
    '.flip-bottom span': { textContent: initial },
    '.flip-flap-top span': { textContent: initial },
    '.flip-flap-bottom span': { textContent: initial },
  };
  return makeEl({
    querySelector: (sel) => spans[sel] || null,
    spans,
  });
}

function makeFlipCard(initial) {
  const pair = String(initial).padStart(2, '0');
  const digits = [makeDigitSlot(pair[0]), makeDigitSlot(pair[1])];
  return makeEl({
    querySelector: (sel) => {
      if (sel === '.flip-digit[data-digit="0"]') return digits[0];
      if (sel === '.flip-digit[data-digit="1"]') return digits[1];
      return null;
    },
    digits,
  });
}

test('formatInviteRecipient and formatInviteCardSubtitle normalize TO prefixes', () => {
  assert.equal(formatInviteRecipient('TO: 亲爱的你'), 'To: 亲爱的你');
  assert.equal(formatInviteRecipient('to： 小星 '), 'To: 小星');
  assert.equal(formatInviteRecipient('高桥凉粉'), 'To: 高桥凉粉');
  assert.equal(formatInviteRecipient('   '), 'To: 亲爱的你');
  assert.equal(formatInviteRecipient(''), 'To: 亲爱的你');
  assert.equal(formatInviteCardSubtitle('TO: 亲爱的全体网友', 2027), 'TO: 亲爱的全体网友 · 2027 新年快乐');
  assert.equal(formatInviteCardSubtitle('小星', 2028), 'TO: 小星 · 2028 新年快乐');
});

test('getCountdownMeta returns 2026 lunar eve metadata for 2027 and dynamic weekday for other years', () => {
  const meta2027 = getCountdownMeta('2027');
  assert.equal(meta2027.eveDate, '2026年12月31日  冬月廿三  周四');
  assert.equal(meta2027.newYearDate, '2027年1月1日  元旦');
  assert.equal(meta2027.eveCaption, '--2026 杀青快乐--');
  assert.equal(meta2027.newYearCaption, '--2027 新年快乐--');

  const meta2028 = getCountdownMeta('2028');
  assert.equal(meta2028.eveDate, '2027年12月31日  周五');
  assert.equal(meta2028.eveCaption, '--2027 杀青快乐--');
  assert.equal(meta2028.newYearCaption, '--2028 新年快乐--');
});

test('ShareInviteOverlay renders greeting card and flips only the changed seconds ones digit until midnight', () => {
  const recipientEl = makeEl();
  const prevYearEl = makeEl();
  const nextYearEl = makeEl();
  const acceptBtn = makeEl();
  const envelopeBtn = makeEl();
  const dateEl = makeEl();
  const captionEl = makeEl();
  const hoursCard = makeFlipCard('23');
  const minutesCard = makeFlipCard('59');
  const secondsCard = makeFlipCard('55');
  const map = {
    '#invite-to-text': recipientEl,
    '#invite-card-prev-year': prevYearEl,
    '#invite-card-next-year': nextYearEl,
    '#btn-invite-accept': acceptBtn,
    '#invite-envelope-trigger': envelopeBtn,
    '#countdown-date': dateEl,
    '#countdown-caption': captionEl,
    '#flip-hours': hoursCard,
    '#flip-minutes': minutesCard,
    '#flip-seconds': secondsCard,
  };
  const root = makeEl({ hidden: true, querySelector: (sel) => map[sel] || null });
  const body = { classList: makeClassList() };

  let now = 0;
  let nextId = 1;
  const queue = new Map();
  const setTimer = (fn, ms) => {
    const id = nextId++;
    queue.set(id, { fn, at: now + ms });
    return id;
  };
  const clearTimer = (id) => queue.delete(id);
  const advanceTo = (target) => {
    while (true) {
      let earliest = null;
      for (const [id, entry] of queue.entries()) {
        if (entry.at <= target && (!earliest || entry.at < earliest.entry.at)) {
          earliest = { id, entry };
        }
      }
      if (!earliest) break;
      queue.delete(earliest.id);
      now = earliest.entry.at;
      earliest.entry.fn();
    }
    now = target;
  };

  let accepted = 0;
  let completed = 0;
  const ticks = [];
  const overlay = new ShareInviteOverlay({
    root,
    body,
    blessing: { to: 'TO: 小星', age: '2027' },
    onAccept: () => { accepted += 1; },
    onTick: (step) => ticks.push(step),
    onComplete: () => { completed += 1; },
    setTimer,
    clearTimer,
  });

  overlay.show();
  assert.equal(overlay.stage, 'envelope');
  assert.equal(overlay.active, true);
  assert.equal(root.hidden, false);
  assert.equal(root.classList.contains('is-envelope'), true);
  assert.equal(body.classList.contains('invite-active'), true);
  assert.equal(recipientEl.textContent, 'TO: 小星 · 2027 新年快乐');
  assert.equal(prevYearEl.textContent, '2026');
  assert.equal(nextYearEl.textContent, '2027');
  assert.equal(captionEl.textContent, '--2026 杀青快乐--');

  acceptBtn.click();
  assert.equal(accepted, 1);
  assert.equal(overlay.stage, 'opening');

  advanceTo(380);
  assert.equal(overlay.stage, 'countdown');
  assert.equal(root.classList.contains('is-countdown'), true);
  assert.deepEqual(ticks, [5]);

  advanceTo(1380);
  assert.equal(secondsCard.digits[0].spans['.flip-top span'].textContent, '5');
  assert.equal(secondsCard.digits[1].spans['.flip-top span'].textContent, '6');
  assert.equal(secondsCard.digits[1].classList.contains('is-flipping'), true);
  assert.equal(secondsCard.digits[0].classList.contains('is-flipping'), false);
  assert.equal(minutesCard.digits[1].classList.contains('is-flipping'), false);
  assert.equal(hoursCard.digits[1].classList.contains('is-flipping'), false);
  assert.deepEqual(ticks, [5, 4]);

  advanceTo(4380);
  assert.equal(secondsCard.digits[0].spans['.flip-top span'].textContent, '5');
  assert.equal(secondsCard.digits[1].spans['.flip-top span'].textContent, '9');
  assert.equal(secondsCard.digits[1].classList.contains('is-flipping'), true);
  assert.equal(secondsCard.digits[0].classList.contains('is-flipping'), false);
  assert.equal(minutesCard.digits[0].classList.contains('is-flipping'), false);
  assert.equal(hoursCard.digits[0].classList.contains('is-flipping'), false);
  assert.deepEqual(ticks, [5, 4, 3, 2, 1]);

  advanceTo(5380);
  assert.equal(hoursCard.digits[0].spans['.flip-top span'].textContent, '0');
  assert.equal(hoursCard.digits[1].spans['.flip-top span'].textContent, '0');
  assert.equal(minutesCard.digits[0].spans['.flip-top span'].textContent, '0');
  assert.equal(minutesCard.digits[1].spans['.flip-top span'].textContent, '0');
  assert.equal(secondsCard.digits[0].spans['.flip-top span'].textContent, '0');
  assert.equal(secondsCard.digits[1].spans['.flip-top span'].textContent, '0');
  assert.equal(hoursCard.digits[0].classList.contains('is-flipping'), true);
  assert.equal(hoursCard.digits[1].classList.contains('is-flipping'), true);
  assert.equal(minutesCard.digits[0].classList.contains('is-flipping'), true);
  assert.equal(minutesCard.digits[1].classList.contains('is-flipping'), true);
  assert.equal(secondsCard.digits[0].classList.contains('is-flipping'), true);
  assert.equal(secondsCard.digits[1].classList.contains('is-flipping'), true);
  assert.equal(captionEl.textContent, '--2027 新年快乐--');
  assert.equal(dateEl.textContent, '2027年1月1日  元旦');
  assert.equal(root.classList.contains('is-midnight'), true);
  assert.deepEqual(ticks, [5, 4, 3, 2, 1, 0]);
  assert.equal(completed, 0);

  advanceTo(6080);
  assert.equal(completed, 1);
  assert.equal(root.classList.contains('is-exiting'), true);

  advanceTo(6600);
  assert.equal(overlay.stage, 'done');
  assert.equal(overlay.active, false);
  assert.equal(root.hidden, true);
  assert.equal(body.classList.contains('invite-active'), false);
});

test('SoundEngine.playCountdownTick supports 5..1 ticks and 0 midnight chord', () => {
  const engine = new SoundEngine();
  const played = [];
  engine.ctx = { state: 'running' };
  engine.sfxGain = {};
  engine.playBellNote = (freq, dur, vol, delay) => {
    played.push({ freq, dur, vol, delay });
    return [];
  };

  for (const step of [5, 4, 3, 2, 1, 0]) {
    engine.playCountdownTick(step);
  }
  assert.ok(played.some((n) => n.freq === 392.0));
  assert.ok(played.some((n) => n.freq === 440.0));
  assert.ok(played.some((n) => n.freq === 783.99));
  assert.ok(played.some((n) => n.freq === 1046.5));
});
