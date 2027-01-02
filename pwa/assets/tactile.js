// Tactile Haptics (iOS Taptic Switch + Vibrate), Dynamic Force Mahjong Audio, and Rotated-Stage Gesture Math
// 100% offline WebAudio + DOM — zero external dependencies.
(function (global) {
  'use strict';

  let audioCtx = null;
  let noiseBuf = null;
  let soundOn = true;
  let hapticLabel = null;

  function ensureAudio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (!noiseBuf && audioCtx) {
        const len = Math.floor(audioCtx.sampleRate * 0.12);
        noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function setSoundEnabled(val) {
    soundOn = !!val;
  }

  // ---- Real iPhone Taptic Engine (iOS 17.4+ native checkbox switch) + Android Vibrate ----
  function initHaptics() {
    if (typeof document === 'undefined' || hapticLabel) return;
    try {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0.001;pointer-events:none;width:1px;height:1px;overflow:hidden;';
      const inp = document.createElement('input');
      inp.type = 'checkbox';
      inp.id = 'hk-taptic-sw';
      inp.setAttribute('switch', '');
      const lbl = document.createElement('label');
      lbl.htmlFor = 'hk-taptic-sw';
      wrap.appendChild(inp);
      wrap.appendChild(lbl);
      document.body.appendChild(wrap);
      hapticLabel = lbl;
    } catch (_) {}
  }

  function pulseTaptic() {
    try {
      if (!hapticLabel) initHaptics();
      if (hapticLabel) hapticLabel.click();
    } catch (_) {}
  }

  function vibrate(pattern) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  function hapticTick() {
    pulseTaptic();
    vibrate(8);
  }

  function hapticGap() {
    pulseTaptic();
    vibrate(12);
  }

  function hapticKeyReveal(isWinning) {
    pulseTaptic();
    if (isWinning) {
      setTimeout(pulseTaptic, 75);
      vibrate([26, 55, 40]);
    } else {
      vibrate([14, 35, 16]);
    }
  }

  function hapticSlam() {
    pulseTaptic();
    vibrate(10);
  }

  // ---- Uniform Crisp Mahjong Tile Discard Sound (no light/heavy distinction) ----
  function playDiscardImpact() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;

    // 1. Crisp ivory tile clack transient
    const clack = ctx.createOscillator();
    const clackGain = ctx.createGain();
    clack.type = 'triangle';
    clack.frequency.setValueAtTime(860, t);
    clack.frequency.exponentialRampToValueAtTime(220, t + 0.052);
    clackGain.gain.setValueAtTime(0.13, t);
    clackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    clack.connect(clackGain);
    clackGain.connect(ctx.destination);
    clack.start(t);
    clack.stop(t + 0.08);

    // 2. Subtle crisp ceramic tap noise
    if (noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1480, t);
      filt.Q.setValueAtTime(1.4, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.11, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(ctx.destination);
      src.start(t);
    }
  }

  function playSqueezeRub(progress = 0.3) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280 + progress * 220, t);
    osc.frequency.exponentialRampToValueAtTime(180 + progress * 120, t + 0.025);
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  function playKeyPulse(isWinning) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const beats = isWinning ? [0, 0.11] : [0];
    beats.forEach((off, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isWinning ? (i === 0 ? 115 : 148) : 108, t + off);
      osc.frequency.exponentialRampToValueAtTime(52, t + off + 0.09);
      g.gain.setValueAtTime(isWinning ? 0.18 : 0.11, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.1);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t + off);
      osc.stop(t + off + 0.11);
    });
  }

  function playFlipReveal(isKey) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isKey ? 860 : 620, t);
    osc.frequency.exponentialRampToValueAtTime(isKey ? 440 : 290, t + 0.045);
    g.gain.setValueAtTime(isKey ? 0.13 : 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  function playGapSlide() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.032);
    g.gain.setValueAtTime(0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.042);
  }

  // Subtle tile-to-tile scrub friction tick during hand drag reordering
  function playScrubTick() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.018);
    g.gain.setValueAtTime(0.032, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.022);
  }

  // Crisp downward slot-in ceramic click when inserting a tile into the hand rack
  function playSlotIn() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.038);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.044);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.048);
  }

  // Subtle dull tap when player presses a non-applicable claim button (no spoiler!)
  function playInvalidTap() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.065);
    g.gain.setValueAtTime(0.075, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.075);
  }

  function hapticInvalid() {
    pulseTaptic();
    vibrate([12, 26, 12]);
  }

  // ---- Stage-local pointer deltas (standard landscape viewport) ----
  function isStageRotated() {
    return false;
  }

  function toStageDelta(dxScreen, dyScreen) {
    return { dx: dxScreen, dy: dyScreen };
  }

  // Table shake disabled (no light/heavy discard distinction)
  function triggerTableShake() {}

  // ---- Opening Ceremony WebAudio Synthesis (Shuffle, Deal Slide, Dice Roll/Hit, Wall Count, Dealer Chime) ----
  function playShuffleClack(durationMs = 1000) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const base = ctx.currentTime;
    const durSec = Math.max(0.35, Math.min(2.2, (Number(durationMs) || 1000) / 1000));
    const count = Math.max(5, Math.min(12, Math.round(durSec * 8.5)));
    for (let i = 0; i < count; i++) {
      const ratio = i / Math.max(1, count - 1);
      const jitter = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 0.024;
      const t = base + ratio * (durSec * 0.88) + jitter;
      const env = 0.65 + 0.35 * Math.sin(ratio * Math.PI);

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const f0 = 760 + ((i * 137) % 280);
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(240 + (i % 3) * 35, t + 0.036);
      g.gain.setValueAtTime(0.068 * env, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.044);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);

      if (noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1650 + (i % 4) * 180, t);
        filt.Q.setValueAtTime(1.8, t);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.06 * env, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
        src.connect(filt);
        filt.connect(ng);
        ng.connect(ctx.destination);
        src.start(t);
      }
    }
  }

  function playDealSlide() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(920, t);
      filt.frequency.exponentialRampToValueAtTime(2100, t + 0.09);
      filt.Q.setValueAtTime(1.2, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.065, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(ctx.destination);
      src.start(t);
    }
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.065);
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.085);
  }

  function playDiceRoll() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const base = ctx.currentTime;
    const offsets = [0, 0.045, 0.095, 0.155];
    offsets.forEach((off, i) => {
      const t = base + off;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1250 + i * 160, t);
      osc.frequency.exponentialRampToValueAtTime(520 + i * 40, t + 0.026);
      g.gain.setValueAtTime(0.075 - i * 0.01, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.038);

      if (noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(2400 + i * 220, t);
        filt.Q.setValueAtTime(2.6, t);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.055, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
        src.connect(filt);
        filt.connect(ng);
        ng.connect(ctx.destination);
        src.start(t);
      }
    });
  }

  function playDiceHit(intensity = 0.8) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const amp = Math.max(0.22, Math.min(1.0, Number(intensity) || 0.8));

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980 + amp * 360, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.032);
    g.gain.setValueAtTime(0.095 * amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.048);

    if (noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(2150, t);
      filt.Q.setValueAtTime(2.2, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.075 * amp, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.034);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(ctx.destination);
      src.start(t);
    }
  }

  function playWallTick(stepIdx = 0, isFinal = false) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (isFinal) {
      [587.33, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + idx * 0.055);
        g.gain.setValueAtTime(idx === 0 ? 0.095 : 0.11, t + idx * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.28);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t + idx * 0.055);
        osc.stop(t + idx * 0.055 + 0.30);
      });
      return;
    }
    const scale = [440, 493.88, 554.37, 659.25];
    const freq = scale[((Number(stepIdx) || 0) % 4 + 4) % 4];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.92, t + 0.045);
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  function playDealerChime() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const base = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = base + idx * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.085, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  // ---- Batch 2 Dealing Ceremony WebAudio (Stack Count Tick, Cut, Deal Batch / Jump, Stand & Sort) ----
  function playStackTick(stepIdx = 0, isCut = false) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (isCut) {
      // Crisp tile-wall separation clack + subtle golden ring
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.exponentialRampToValueAtTime(310, t + 0.055);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);

      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(784, t + 0.02);
      cg.gain.setValueAtTime(0.065, t + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      chime.connect(cg);
      cg.connect(ctx.destination);
      chime.start(t + 0.02);
      chime.stop(t + 0.24);
      return;
    }
    const pitch = 520 + ((Number(stepIdx) || 0) % 6) * 42;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.026);
    g.gain.setValueAtTime(0.048, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  function playDealBatch(isJump = false) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(isJump ? 1850 : 1280, t);
      filt.Q.setValueAtTime(1.5, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(isJump ? 0.085 : 0.06, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(ctx.destination);
      src.start(t);
    }
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isJump ? 960 : 660, t);
    osc.frequency.exponentialRampToValueAtTime(isJump ? 540 : 280, t + 0.042);
    g.gain.setValueAtTime(isJump ? 0.09 : 0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.058);

    if (isJump) {
      // Bright second tap for the jumped C_top tile
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(1046.5, t + 0.095);
      g2.gain.setValueAtTime(0.085, t + 0.095);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o2.connect(g2);
      g2.connect(ctx.destination);
      o2.start(t + 0.095);
      o2.stop(t + 0.25);
    }
  }

  function playHandStandSort() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const base = ctx.currentTime;
    // Crisp cascading ivory sweep as all hands flip upright and align
    for (let i = 0; i < 4; i++) {
      const t = base + i * 0.032;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(740 + i * 110, t);
      osc.frequency.exponentialRampToValueAtTime(340 + i * 45, t + 0.034);
      g.gain.setValueAtTime(0.062, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.048);
    }
  }

  global.HKTactile = {
    initHaptics,
    setSoundEnabled,
    hapticTick,
    hapticGap,
    hapticKeyReveal,
    hapticSlam,
    hapticInvalid,
    playDiscardImpact,
    playSqueezeRub,
    playKeyPulse,
    playFlipReveal,
    playGapSlide,
    playScrubTick,
    playSlotIn,
    playInvalidTap,
    playShuffleClack,
    playDealSlide,
    playDiceRoll,
    playDiceHit,
    playWallTick,
    playDealerChime,
    playStackTick,
    playDealBatch,
    playHandStandSort,
    isStageRotated,
    toStageDelta,
    triggerTableShake,
  };
})(typeof window !== 'undefined' ? window : globalThis);
