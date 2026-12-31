// Christmas music synthesized entirely with the Web Audio API:
// "Jingle Bells" (J. Pierpont, 1857, public domain) on a music-box celesta,
// with sleigh bells, a soft bass, warm string pad, and a glassy shimmer each
// time the globe is shaken. 16 bars at 96 bpm = 40 s = two visual loops.

export const SONG_LEN = 40;
const BPM = 96;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(n);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
};
const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// melody in beats: [note, beats]
const A1 = [['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4]];
const B1 = [['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5], ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2]];
const B2 = [['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5], ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4]];
const MELODY = [...A1, ...B1, ...A1, ...B2];

const CHORDS = [
  ['C3', ['C4', 'E4', 'G4']], ['C3', ['C4', 'E4', 'G4']], ['C3', ['C4', 'E4', 'G4']], ['C3', ['C4', 'E4', 'G4']],
  ['F2', ['F3', 'A3', 'C4']], ['C3', ['C4', 'E4', 'G4']], ['D3', ['D4', 'F#4', 'C4']], ['G2', ['G3', 'B3', 'D4']],
  ['C3', ['C4', 'E4', 'G4']], ['C3', ['C4', 'E4', 'G4']], ['C3', ['C4', 'E4', 'G4']], ['C3', ['C4', 'E4', 'G4']],
  ['F2', ['F3', 'A3', 'C4']], ['C3', ['C4', 'E4', 'G4']], ['G2', ['G3', 'B3', 'F4']], ['C3', ['C4', 'E4', 'G4']],
];

const TRANSPOSE = 2; // to D major: bright and festive

function buildEvents() {
  const ev = [];
  let t = 0;
  for (const [n, b] of MELODY) {
    ev.push({ t, type: 'bell', m: midi(n) + TRANSPOSE, d: b * BEAT, v: 0.32 });
    // octave sparkle on long notes
    if (b >= 2) ev.push({ t: t + 0.01, type: 'bell', m: midi(n) + TRANSPOSE + 12, d: b * BEAT, v: 0.07 });
    t += b * BEAT;
  }
  CHORDS.forEach(([bass, chord], i) => {
    const bt = i * BAR;
    const root = midi(bass) + TRANSPOSE;
    ev.push({ t: bt, type: 'bass', m: root, d: BEAT * 1.8, v: 0.3 });
    ev.push({ t: bt + 2 * BEAT, type: 'bass', m: root + 7, d: BEAT * 1.8, v: 0.24 });
    ev.push({ t: bt, type: 'pad', ms: chord.map((c) => midi(c) + TRANSPOSE), d: BAR, v: 0.05 });
    // music-box arpeggio on the off-beats
    chord.forEach((c, k) => {
      ev.push({ t: bt + (k * 2 + 1) * (BEAT / 2), type: 'bell', m: midi(c) + TRANSPOSE + 12, d: BEAT, v: 0.06 });
    });
  });
  // sleigh bells: shaken eighths with an accent on each beat
  for (let i = 0; i < (SONG_LEN / BEAT) * 2; i++) {
    ev.push({ t: i * (BEAT / 2), type: 'jingle', v: i % 2 === 0 ? 0.22 : 0.12 });
  }
  // shake shimmer every 5 s (the globe shakes at every scene change)
  for (let s = 0; s < SONG_LEN; s += 5) ev.push({ t: s - 0.9 < 0 ? s - 0.9 + SONG_LEN : s - 0.9, type: 'shake', v: 0.25 });
  ev.sort((a, b) => a.t - b.t);
  return ev;
}
export const EVENTS = buildEvents();

function noiseBuffer(ctx, seconds = 1) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (s / 0x7fffffff) * 2 - 1;
  }
  return b;
}

function reverbIR(ctx, seconds = 2.8) {
  const len = ctx.sampleRate * seconds;
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  let s = 999;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = ((s / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
  }
  return b;
}

export function createSynth(ctx, out) {
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  master.connect(comp).connect(out);
  const dry = ctx.createGain();
  dry.gain.value = 0.8;
  dry.connect(master);
  const verb = ctx.createConvolver();
  verb.buffer = reverbIR(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.38;
  verb.connect(wet).connect(master);
  const bus = ctx.createGain();
  bus.connect(dry);
  bus.connect(verb);
  const noise = noiseBuffer(ctx, 2);

  function bell(time, m, dur, v) {
    const f = freq(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(v, time + 0.004);
    g.gain.exponentialRampToValueAtTime(v * 0.25, time + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(1.2, dur * 2.2));
    g.connect(bus);
    // partials of a music-box tine: fundamental, octave and an inharmonic tine
    [[1, 1, 1], [2.0, 0.28, 0.5], [5.4, 0.08, 0.12], [8.9, 0.03, 0.06]].forEach(([ratio, amp, decay]) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * ratio;
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(amp, time);
      pg.gain.exponentialRampToValueAtTime(amp * 0.001 + 1e-5, time + decay * 3);
      o.connect(pg).connect(g);
      o.start(time);
      o.stop(time + Math.max(1.3, dur * 2.3));
    });
  }

  function bass(time, m, dur, v) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq(m - 12);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(v, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    o.connect(lp).connect(g).connect(dry);
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  function pad(time, ms, dur, v) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(v, time + 0.5);
    g.gain.setValueAtTime(v, time + dur - 0.3);
    g.gain.linearRampToValueAtTime(0, time + dur + 0.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.connect(g).connect(bus);
    ms.forEach((m, k) => {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = freq(m);
        o.detune.value = det + k;
        o.connect(lp);
        o.start(time);
        o.stop(time + dur + 0.3);
      }
    });
  }

  function jingle(time, v) {
    // several tiny bells rattling: band-passed noise + bright metallic partials
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 7800;
    bp.Q.value = 1.4;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(v, time + 0.003);
    g.gain.exponentialRampToValueAtTime(v * 0.3, time + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
    src.connect(bp).connect(hp).connect(g).connect(bus);
    src.start(time, ((time * 7.31) % 1.5) + 0.01, 0.3);
    for (const f of [5200, 6650, 8300]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f * (1 + ((time * 13) % 1) * 0.01);
      const og = ctx.createGain();
      og.gain.setValueAtTime(v * 0.05, time);
      og.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      o.connect(og).connect(hp);
      o.start(time);
      o.stop(time + 0.15);
    }
  }

  function shake(time, v) {
    // a soft whoosh of water + a rising glass-chime glissando
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(300, time);
    bp.frequency.exponentialRampToValueAtTime(1800, time + 0.6);
    bp.frequency.exponentialRampToValueAtTime(500, time + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(v * 0.5, time + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 1.8);
    src.connect(bp).connect(g).connect(bus);
    src.start(time, 0.2, 1.8);
    const gl = [74, 78, 81, 86, 90, 93, 98];
    gl.forEach((m, k) => bell(time + 0.15 + k * 0.06, m, 1.2, v * 0.22));
  }

  function play(e, time) {
    if (e.type === 'bell') bell(time, e.m, e.d, e.v);
    else if (e.type === 'bass') bass(time, e.m, e.d, e.v);
    else if (e.type === 'pad') pad(time, e.ms, e.d, e.v);
    else if (e.type === 'jingle') jingle(time, e.v);
    else if (e.type === 'shake') shake(time, e.v);
  }

  return { play, master };
}

// Live playback locked to the animation clock (song time = anim time mod 40).
export class Music {
  constructor() {
    this.ctx = null;
    this.on = false;
  }
  start(getAnimTime) {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.synth = createSynth(this.ctx, this.ctx.destination);
      this.getAnimTime = getAnimTime;
    }
    this.ctx.resume();
    this.on = true;
    this.anchorAnim = getAnimTime();
    this.anchorCtx = this.ctx.currentTime + 0.08;
    this.scheduledUntil = this.anchorAnim;
    this.synth.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.synth.master.gain.setTargetAtTime(0.8, this.ctx.currentTime, 0.2);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 50);
    this.tick();
  }
  stop() {
    if (!this.ctx) return;
    this.on = false;
    clearInterval(this.timer);
    this.synth.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
  }
  tick() {
    // keep anim<->audio clocks in step (tab throttling etc.)
    const animNow = this.getAnimTime();
    const expected = this.anchorCtx + (animNow - this.anchorAnim);
    if (Math.abs(expected - this.ctx.currentTime) > 0.25) {
      this.anchorAnim = animNow;
      this.anchorCtx = this.ctx.currentTime + 0.05;
      this.scheduledUntil = animNow;
    }
    const horizon = animNow + 0.35;
    let from = this.scheduledUntil;
    while (from < horizon) {
      const loop = Math.floor(from / SONG_LEN);
      const loopEnd = (loop + 1) * SONG_LEN;
      const to = Math.min(horizon, loopEnd);
      for (const e of EVENTS) {
        const at = loop * SONG_LEN + e.t;
        if (at >= from && at < to) this.synth.play(e, this.anchorCtx + (at - this.anchorAnim));
      }
      from = to;
    }
    this.scheduledUntil = horizon;
  }
}

// Offline render of one seamless 40 s loop (used by the video capture).
// Events from the previous loop are included so reverb tails wrap around.
export async function renderLoopWav(sampleRate = 48000) {
  const PRE = 4;
  const ctx = new OfflineAudioContext(2, Math.ceil((SONG_LEN + PRE) * sampleRate), sampleRate);
  const synth = createSynth(ctx, ctx.destination);
  for (const e of EVENTS) {
    synth.play(e, e.t + PRE);
    if (e.t >= SONG_LEN - PRE) synth.play(e, e.t - SONG_LEN + PRE);
  }
  const buf = await ctx.startRendering();
  const start = PRE * sampleRate;
  const n = SONG_LEN * sampleRate;
  const L = buf.getChannelData(0).subarray(start, start + n);
  const R = buf.getChannelData(1).subarray(start, start + n);
  // 16-bit PCM WAV
  const data = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  data.setUint32(4, 36 + n * 4, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  w(36, 'data');
  data.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
  }
  // base64 for transport to the capture script
  const bytes = new Uint8Array(data.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
