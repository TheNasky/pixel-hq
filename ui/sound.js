// Pixel HQ's own sounds, synthesized live (no audio files). Soft glassy bells:
// a sine with a quiet inharmonic partial and a fast exponential decay.
// waiting/feedback: rising three-note chime · quick/info/working: two-note blip
// stuck/critical: insistent double pulse, played twice · done: gentle falling pair.
(function () {
  let ctx = null;
  function bell(t, freq, dur, vol, type = 'sine') {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(ctx.destination);
    for (const [mul, g, ty] of [[1, 1, type], [2.01, 0.18, 'sine'], [3.98, 0.06, 'sine']]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = ty; o.frequency.value = freq * mul; og.gain.value = g;
      o.connect(og); og.connect(out); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  const PATTERNS = {
    waiting: [[0, 659.3], [0.11, 830.6], [0.22, 987.8, 0.9]],
    feedback: [[0, 587.3], [0.11, 880.0], [0.22, 1174.7, 0.9]],
    quick: [[0, 880.0], [0.09, 1318.5, 0.6]],
    info: [[0, 783.99], [0.1, 1046.5, 0.6]],
    working: [[0, 698.5, 0.5]],
    done: [[0, 1046.5], [0.13, 783.99, 0.8]],
    stuck: [[0, 523.3, 0.25, 'triangle'], [0.14, 784.0, 0.25, 'triangle'], [0.42, 523.3, 0.25, 'triangle'], [0.56, 784.0, 0.5, 'triangle']],
  };
  window.cnSound = function (kind, { volume = 0.7, urgent = false } = {}) {
    if (volume <= 0) return;
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const pat = PATTERNS[urgent ? 'stuck' : kind] || PATTERNS.info;
    const t0 = ctx.currentTime + 0.03, v = 0.32 * volume;
    for (const [dt, f, dur = 0.55, ty] of pat) bell(t0 + dt, f, dur, v, ty);
  };
})();
