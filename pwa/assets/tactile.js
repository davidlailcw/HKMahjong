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

  function hapticSlam(intensity) {
    pulseTaptic();
    if (intensity >= 0.78) {
      setTimeout(pulseTaptic, 45);
      vibrate([32, 24, 18]);
    } else if (intensity >= 0.45) {
      vibrate(14);
    } else {
      vibrate(6);
    }
  }

  // ---- Dynamic Force-Scaled Mahjong Table Sound Engine ----
  function playDiscardImpact(intensity = 0.5) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1.0, intensity));

    // 1. Ivory tile clack transient
    const clack = ctx.createOscillator();
    const clackGain = ctx.createGain();
    clack.type = 'triangle';
    const startFreq = 420 + clamped * 1150;
    clack.frequency.setValueAtTime(startFreq, t);
    clack.frequency.exponentialRampToValueAtTime(160 + clamped * 140, t + 0.045 + clamped * 0.025);
    const vol = 0.05 + clamped * 0.22;
    clackGain.gain.setValueAtTime(vol, t);
    clackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055 + clamped * 0.035);
    clack.connect(clackGain);
    clackGain.connect(ctx.destination);
    clack.start(t);
    clack.stop(t + 0.1);

    // 2. Crisp ceramic burst noise (scales with force)
    if (noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(900 + clamped * 1600, t);
      filt.Q.setValueAtTime(1.4, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.03 + clamped * 0.24, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.045 + clamped * 0.045);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(ctx.destination);
      src.start(t);
    }

    // 3. Wooden Mahjong table low thud on medium/heavy slams!
    if (clamped >= 0.55) {
      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(155, t);
      thud.frequency.exponentialRampToValueAtTime(46, t + 0.11);
      const tv = (clamped - 0.45) * 0.42;
      tg.gain.setValueAtTime(tv, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      thud.connect(tg);
      tg.connect(ctx.destination);
      thud.start(t);
      thud.stop(t + 0.14);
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

  // ---- Convert screen pointer deltas into stage-local landscape deltas ----
  // Handles portrait-rotated forced-landscape (+90deg clockwise) automatically!
  function isStageRotated() {
    return typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
  }

  function toStageDelta(dxScreen, dyScreen) {
    if (isStageRotated()) {
      // Stage is rotated +90deg CW:
      // Stage +X (right) = Screen +Y (down)
      // Stage +Y (down)  = Screen -X (left)  -> Stage -Y (up toward table) = Screen +X (right)
      return { dx: dyScreen, dy: -dxScreen };
    }
    return { dx: dxScreen, dy: dyScreen };
  }

  // ---- Screen Micro-Tremor on Heavy/Medium Slam Discard ----
  function triggerTableShake(intensity) {
    if (typeof document === 'undefined' || intensity < 0.5) return;
    const target = document.getElementById('screen-game');
    if (!target) return;
    const cls = intensity >= 0.78 ? 'table-shake-slam' : 'table-shake-med';
    target.classList.remove('table-shake-med', 'table-shake-slam');
    void target.offsetWidth;
    target.classList.add(cls);
    setTimeout(() => target.classList.remove(cls), 260);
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
    isStageRotated,
    toStageDelta,
    triggerTableShake,
  };
})(typeof window !== 'undefined' ? window : globalThis);
