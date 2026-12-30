const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatInviteRecipient(rawTo = '') {
  const cleaned = String(rawTo || '')
    .trim()
    .replace(/^to\s*[:：]\s*/i, '')
    .trim();
  return `To: ${cleaned || '亲爱的你'}`;
}

export function formatInviteCardSubtitle(rawTo = '', targetYear = 2027) {
  const cleaned = String(rawTo || '')
    .trim()
    .replace(/^to\s*[:：]\s*/i, '')
    .trim();
  return `TO: ${cleaned || '亲爱的你'} · ${targetYear} 新年快乐`;
}

export function getCountdownMeta(age) {
  const digits = String(age ?? '').replace(/\D+/g, '').slice(0, 4);
  const parsed = digits.length === 4 ? Number(digits) : NaN;
  const targetYear = Number.isInteger(parsed) && parsed >= 1970 && parsed <= 9999 ? parsed : 2027;
  const prevYear = targetYear - 1;

  if (targetYear === 2027) {
    return {
      targetYear,
      prevYear,
      eveDate: '2026年12月31日  冬月廿三  周四',
      newYearDate: '2027年1月1日  元旦',
      eveCaption: '--2026 杀青快乐--',
      newYearCaption: '--2027 新年快乐--',
    };
  }

  const weekday = WEEKDAYS[new Date(prevYear, 11, 31).getDay()];
  return {
    targetYear,
    prevYear,
    eveDate: `${prevYear}年12月31日  ${weekday}`,
    newYearDate: `${targetYear}年1月1日  元旦`,
    eveCaption: `--${prevYear} 杀青快乐--`,
    newYearCaption: `--${targetYear} 新年快乐--`,
  };
}

const FLIP_STEPS = [
  { h: '23', m: '59', s: '56', tick: 4 },
  { h: '23', m: '59', s: '57', tick: 3 },
  { h: '23', m: '59', s: '58', tick: 2 },
  { h: '23', m: '59', s: '59', tick: 1 },
  { h: '00', m: '00', s: '00', tick: 0, midnight: true },
];

export class ShareInviteOverlay {
  constructor({
    root,
    blessing,
    onAccept,
    onTick,
    onComplete,
    mobile = false,
    isPortrait = () => Boolean(globalThis.window?.matchMedia?.('(orientation: portrait)')?.matches),
    onLandscape = () => {},
    landscapePromptMs = 5000,
    landscapeFadeMs = 300,
    stepMs = 1000,
    openDelayMs = 380,
    finaleHoldMs = 700,
    fadeOutMs = 520,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
    body = globalThis.document?.body || null,
  } = {}) {
    this.root = root || null;
    this.blessing = blessing || {};
    this.onAccept = onAccept || (() => {});
    this.onTick = onTick || (() => {});
    this.onComplete = onComplete || (() => {});
    this.mobile = Boolean(mobile);
    this.isPortrait = isPortrait;
    this.onLandscape = onLandscape || (() => {});
    this.landscapePromptMs = landscapePromptMs;
    this.landscapeFadeMs = landscapeFadeMs;
    this.stepMs = stepMs;
    this.openDelayMs = openDelayMs;
    this.finaleHoldMs = finaleHoldMs;
    this.fadeOutMs = fadeOutMs;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.body = body;

    this.active = false;
    this.stage = 'idle';
    this.timers = [];
    this.landscapeTimers = [];
    this.current = { h: '23', m: '59', s: '55' };
    this.meta = getCountdownMeta(this.blessing?.age);

    this.recipientEl = this._q('#invite-to-text');
    this.acceptBtn = this._q('#btn-invite-accept');
    this.envelopeBtn = this._q('#invite-envelope-trigger');
    this.landscapeBtn = this._q('#btn-invite-landscape');
    this.dateEl = this._q('#countdown-date');
    this.captionEl = this._q('#countdown-caption');
    this.hoursCard = this._q('#flip-hours');
    this.minutesCard = this._q('#flip-minutes');
    this.secondsCard = this._q('#flip-seconds');

    this._onAcceptClick = () => this.accept();
    this._onLandscapeClick = () => this.triggerLandscape();
  }

  _q(selector) {
    return this.root?.querySelector?.(selector) || null;
  }

  _schedule(fn, delay) {
    const id = this.setTimer(fn, delay);
    this.timers.push(id);
    return id;
  }

  _clearTimers() {
    for (const id of this.timers) {
      this.clearTimer(id);
    }
    this.timers = [];
  }

  _clearLandscapeTimers() {
    for (const id of this.landscapeTimers) {
      this.clearTimer(id);
    }
    this.landscapeTimers = [];
  }

  _scheduleLandscape(fn, delay) {
    const id = this.setTimer(fn, delay);
    this.landscapeTimers.push(id);
    return id;
  }

  _hideLandscapeBtn() {
    this._clearLandscapeTimers();
    if (!this.landscapeBtn) return;
    this.landscapeBtn.removeEventListener?.('click', this._onLandscapeClick);
    this.landscapeBtn.classList?.remove('is-fading');
    this.landscapeBtn.hidden = true;
  }

  triggerLandscape() {
    if (this.stage !== 'envelope') return;
    this._hideLandscapeBtn();
    this.onLandscape();
  }

  _setDigitStatic(slot, digit) {
    if (!slot) return;
    slot.classList?.remove('is-flipping');
    for (const sel of ['.flip-top span', '.flip-bottom span', '.flip-flap-top span', '.flip-flap-bottom span']) {
      const span = slot.querySelector?.(sel);
      if (span) span.textContent = digit;
    }
  }

  _flipDigit(slot, fromDigit, toDigit) {
    if (!slot || fromDigit === toDigit) return;
    const topSpan = slot.querySelector?.('.flip-top span');
    const bottomSpan = slot.querySelector?.('.flip-bottom span');
    const flapTopSpan = slot.querySelector?.('.flip-flap-top span');
    const flapBottomSpan = slot.querySelector?.('.flip-flap-bottom span');

    if (topSpan) topSpan.textContent = toDigit;
    if (bottomSpan) bottomSpan.textContent = fromDigit;
    if (flapTopSpan) flapTopSpan.textContent = fromDigit;
    if (flapBottomSpan) flapBottomSpan.textContent = toDigit;

    slot.classList?.remove('is-flipping');
    // Force reflow so consecutive 1s flips replay the keyframe reliably.
    if (typeof slot.offsetWidth === 'number') void slot.offsetWidth;
    slot.classList?.add('is-flipping');

    this._schedule(() => {
      if (bottomSpan) bottomSpan.textContent = toDigit;
      slot.classList?.remove('is-flipping');
    }, Math.min(620, Math.max(120, this.stepMs * 0.62)));
  }

  _getDigitSlots(card) {
    const tens = card?.querySelector?.('.flip-digit[data-digit="0"]');
    const ones = card?.querySelector?.('.flip-digit[data-digit="1"]');
    if (tens && ones) return [tens, ones];
    return null;
  }

  _setCardStatic(card, value) {
    if (!card) return;
    const slots = this._getDigitSlots(card);
    if (!slots) {
      this._setDigitStatic(card, value);
      return;
    }
    const pair = String(value).padStart(2, '0');
    this._setDigitStatic(slots[0], pair[0]);
    this._setDigitStatic(slots[1], pair[1]);
  }

  _flipCard(card, fromValue, toValue) {
    if (!card || fromValue === toValue) return;
    const slots = this._getDigitSlots(card);
    if (!slots) {
      this._flipDigit(card, fromValue, toValue);
      return;
    }
    const fromPair = String(fromValue).padStart(2, '0');
    const toPair = String(toValue).padStart(2, '0');
    if (fromPair[0] !== toPair[0]) {
      this._flipDigit(slots[0], fromPair[0], toPair[0]);
    }
    if (fromPair[1] !== toPair[1]) {
      this._flipDigit(slots[1], fromPair[1], toPair[1]);
    }
  }

  _bindAccept(attach) {
    const method = attach ? 'addEventListener' : 'removeEventListener';
    this.acceptBtn?.[method]?.('click', this._onAcceptClick);
    this.envelopeBtn?.[method]?.('click', this._onAcceptClick);
  }

  show() {
    if (!this.root) return;
    this._clearTimers();
    this.meta = getCountdownMeta(this.blessing?.age);
    this.current = { h: '23', m: '59', s: '55' };

    if (this.recipientEl) {
      this.recipientEl.textContent = formatInviteCardSubtitle(this.blessing?.to, this.meta.targetYear);
    }
    if (this.dateEl) this.dateEl.textContent = this.meta.eveDate;
    if (this.captionEl) this.captionEl.textContent = this.meta.eveCaption;
    this._setCardStatic(this.hoursCard, this.current.h);
    this._setCardStatic(this.minutesCard, this.current.m);
    this._setCardStatic(this.secondsCard, this.current.s);

    this.root.hidden = false;
    this.root.classList?.remove('is-opening', 'is-countdown', 'is-midnight', 'is-exiting');
    this.root.classList?.add('is-envelope');
    this.body?.classList?.add('invite-active');

    this.active = true;
    this.stage = 'envelope';
    this._bindAccept(true);

    this._hideLandscapeBtn();
    if (this.landscapeBtn && this.mobile && this.isPortrait()) {
      this.landscapeBtn.hidden = false;
      this.landscapeBtn.classList?.remove('is-fading');
      this.landscapeBtn.addEventListener?.('click', this._onLandscapeClick);
      const fadeAt = Math.max(0, this.landscapePromptMs - this.landscapeFadeMs);
      if (fadeAt < this.landscapePromptMs) {
        this._scheduleLandscape(() => {
          if (this.stage === 'envelope' && this.landscapeBtn && !this.landscapeBtn.hidden) {
            this.landscapeBtn.classList?.add('is-fading');
          }
        }, fadeAt);
      }
      this._scheduleLandscape(() => {
        this._hideLandscapeBtn();
      }, this.landscapePromptMs);
    }
  }

  accept() {
    if (this.stage !== 'envelope') return;
    this.stage = 'opening';
    this._bindAccept(false);
    this._hideLandscapeBtn();
    this.root?.classList?.add('is-opening');

    // Run synchronously inside the user gesture to unlock mobile audio.
    this.onAccept();

    this._schedule(() => {
      if (this.stage !== 'opening') return;
      this.stage = 'countdown';
      this.root?.classList?.remove('is-envelope', 'is-opening');
      this.root?.classList?.add('is-countdown');
      this.onTick(5);

      FLIP_STEPS.forEach((step, index) => {
        this._schedule(() => {
          if (this.stage !== 'countdown') return;
          const prev = this.current;
          this.current = { h: step.h, m: step.m, s: step.s };
          this._flipCard(this.hoursCard, prev.h, step.h);
          this._flipCard(this.minutesCard, prev.m, step.m);
          this._flipCard(this.secondsCard, prev.s, step.s);

          if (step.midnight) {
            if (this.dateEl) this.dateEl.textContent = this.meta.newYearDate;
            if (this.captionEl) this.captionEl.textContent = this.meta.newYearCaption;
            this.root?.classList?.add('is-midnight');
          }
          this.onTick(step.tick);

          if (step.midnight) {
            this._schedule(() => {
              if (this.stage !== 'countdown') return;
              this.root?.classList?.add('is-exiting');
              this.onComplete();
              this._schedule(() => {
                if (this.stage === 'done') return;
                this._finish();
              }, this.fadeOutMs);
            }, this.finaleHoldMs);
          }
        }, this.stepMs * (index + 1));
      });
    }, this.openDelayMs);
  }

  _finish() {
    this._clearTimers();
    this._bindAccept(false);
    this._hideLandscapeBtn();
    this.stage = 'done';
    this.active = false;
    if (this.root) {
      this.root.hidden = true;
      this.root.classList?.remove('is-envelope', 'is-opening', 'is-countdown', 'is-midnight', 'is-exiting');
    }
    this.body?.classList?.remove('invite-active');
  }

  destroy() {
    this._finish();
  }
}
