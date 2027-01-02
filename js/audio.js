(function (global) {
  let ctx = null;
  let enabled = false;

  function ensureCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function ping(freq = 880, duration = 0.08, gainVal = 0.05) {
    if (!enabled) return;
    const c = ensureCtx();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, c.currentTime);
    gain.gain.setValueAtTime(gainVal, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + duration + 0.01);
  }

  function liftoffWhoosh() {
    if (!enabled) return;
    const c = ensureCtx();
    if (!c) return;
    const bufferSize = c.sampleRate * 1.4;
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.6;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(160, c.currentTime);
    filter.frequency.exponentialRampToValueAtTime(420, c.currentTime + 0.6);
    filter.frequency.exponentialRampToValueAtTime(90, c.currentTime + 1.35);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.001, c.currentTime);
    gain.gain.linearRampToValueAtTime(0.08, c.currentTime + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.38);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();
  }

  global.ORBIT = global.ORBIT || {};
  global.ORBIT.audio = {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      if (enabled) { ensureCtx(); ping(660, 0.1, 0.04); }
      return enabled;
    },
    countdownTick: () => ping(780, 0.06, 0.035),
    milestoneChime: () => { ping(587, 0.12, 0.045); setTimeout(() => ping(880, 0.18, 0.04), 90); },
    alertTone: () => ping(320, 0.22, 0.06),
    liftoffWhoosh
  };
})(window);
