// All sound is synthesised live, so there are no audio files to load.
let ac, master, engine, siren, skid, radio, sea, noiseBuf, musicBus, muted = false;
export const STATIONS = ['Bark FM · Sunset Drive', 'Howl 98 · Night Kennel', 'Radio off'];
let station = 0, step = 0, nextT = 0;
export function startAudio() {
  if (ac) { ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); ac.resume();
  const comp = ac.createDynamicsCompressor(); master = ac.createGain(); master.gain.value = 0.7; master.connect(comp).connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, freq, q) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return { f, g }; };
  skid = loop('bandpass', 1500, 2.5); sea = loop('lowpass', 420, 0.3);
  const eg = ac.createGain(), ef = ac.createBiquadFilter(); eg.gain.value = 0; ef.type = 'lowpass'; ef.frequency.value = 300; ef.connect(eg).connect(master);
  const os = [1, 0.5, 1.51].map((r, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = i === 1 ? 'square' : 'sawtooth'; g.gain.value = [0.5, 0.5, 0.18][i]; o.connect(g).connect(ef); o.start(); return { o, r }; }); engine = { eg, ef, os };
  const so = ac.createOscillator(), sg = ac.createGain(), sf = ac.createBiquadFilter(), lfo = ac.createOscillator(), lg = ac.createGain(); so.type = 'sawtooth'; so.frequency.value = 900; sf.type = 'bandpass'; sf.frequency.value = 1100; lfo.frequency.value = 0.45; lg.gain.value = 380; lfo.connect(lg).connect(so.frequency); sg.gain.value = 0; so.connect(sf).connect(sg).connect(master); so.start(); lfo.start(); siren = sg;
  musicBus = ac.createGain(); musicBus.gain.value = 0; radio = ac.createBiquadFilter(); radio.type = 'lowpass'; radio.frequency.value = 9000; musicBus.connect(radio).connect(master); nextT = ac.currentTime + 0.1;
}
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function tone(type, f0, f1, dur, vol, { t = ac.currentTime, out = master, a = 0.005, cut = 0 } = {}) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, vol, dur); if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(cut * 0.3, t + dur); o.connect(f).connect(g); } else o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + a + 0.05); }
function noise(type, freq, dur, vol, { t = ac.currentTime, out = master, q = 0.7 } = {}) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, 0.003, vol, dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.1); }
const safe = (fn) => (...a) => { if (ac && ac.state === 'running') fn(...a); };
export const sfx = {
  // small dog: high, sharp, two-part yap
  bark: safe(() => { const p = 0.93 + Math.random() * 0.14; for (const [d, k] of [[0, 1], [0.17, 0.92]]) { const t = ac.currentTime + d; tone('sawtooth', 980 * p * k, 430 * p, 0.09, 0.35, { t, cut: 3600 }); tone('square', 520 * p * k, 250 * p, 0.08, 0.14, { t, cut: 2200 }); noise('bandpass', 1900, 0.07, 0.35, { t, q: 1.2 }); } }),
  crash: safe((v) => { noise('lowpass', 900, 0.35, Math.min(1, v), {}); noise('highpass', 3500, 0.2, 0.35 * v, {}); tone('triangle', 130, 38, 0.25, 0.7 * v); }),
  horn: safe(() => { tone('square', 415, 415, 0.35, 0.12); tone('square', 523, 523, 0.35, 0.12); }),
  door: safe(() => { noise('lowpass', 500, 0.12, 0.7); tone('sine', 110, 55, 0.12, 0.5); }),
  coin: safe(() => [0, 0.08, 0.16].forEach((d, i) => tone('square', [880, 1175, 1568][i], [880, 1175, 1568][i], 0.16, 0.09, { t: ac.currentTime + d }))),
  paw: safe(() => tone('triangle', 520, 780, 0.2, 0.25)),
  yelp: safe(() => tone('sawtooth', 900, 1500, 0.18, 0.16, { cut: 4000 })),
  jump: safe(() => tone('sine', 300, 620, 0.12, 0.15)),
  step: safe(() => noise('bandpass', 2600, 0.025, 0.09, { q: 2 })),
  pass: safe(() => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { const t = ac.currentTime + i * 0.14; tone('sawtooth', f, f, 0.4, 0.13, { t, cut: 3000 }); tone('sawtooth', f / 2, f / 2, 0.4, 0.1, { t, cut: 1500 }); })),
  bust: safe(() => [392, 370, 349, 262].forEach((f, i) => tone('sawtooth', f, f * 0.97, i === 3 ? 0.9 : 0.25, 0.16, { t: ac.currentTime + i * 0.28, cut: 1400 }))),
};
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const SONGS = [
  { bpm: 104, ch: [[45, 57, 60, 64, 67], [41, 53, 57, 60, 64], [48, 55, 60, 64, 67], [43, 55, 59, 62, 66]], arp: [0, 2, 3, 4, 3, 2, 4, 1] },
  { bpm: 88, ch: [[38, 53, 57, 60, 65], [36, 52, 55, 58, 62], [34, 50, 53, 57, 62], [33, 49, 52, 55, 61]], arp: [4, 3, 2, 1, 3, 2, 4, 2] },
];
function music(on) {
  if (station === 2 || !on) { nextT = Math.max(nextT, ac.currentTime + 0.05); return; }
  const S = SONGS[station], dt = 15 / S.bpm; if (nextT < ac.currentTime) nextT = ac.currentTime + 0.03;
  while (nextT < ac.currentTime + 0.2) {
    const s = step % 16, bar = (step >> 4) % 4, ch = S.ch[bar], o = { t: nextT, out: musicBus };
    if (s % 4 === 0) { tone('sine', 150, 42, 0.2, 0.8, o); }
    if (s % 8 === 4) { noise('bandpass', 1700, 0.18, 0.55, o); tone('triangle', 220, 140, 0.1, 0.25, o); }
    if (s % 2 === 0) noise('highpass', 8000, s % 4 === 2 ? 0.07 : 0.03, 0.14, o);
    if (s % 2 === 0) tone('sawtooth', mtof(ch[0] - (s % 8 === 6 ? 0 : 12) + 12), mtof(ch[0] - (s % 8 === 6 ? 0 : 12) + 12), dt * 1.7, 0.26, { ...o, cut: 700 });
    if (s === 0) for (const n of ch.slice(1)) for (const e of [0.997, 1.003]) tone('sawtooth', mtof(n) * e, mtof(n) * e, dt * 15, 0.035, { ...o, a: 0.25, cut: 1700 });
    if ((step >> 6) % 2) { const n = ch[S.arp[s % 8]] + 12; tone('square', mtof(n), mtof(n), dt * 1.4, 0.06, { ...o, cut: 3200 }); }
    nextT += dt; step++;
  }
}
export function nextStation() { station = (station + 1) % 3; step = 0; return STATIONS[station]; }
export const stationName = () => STATIONS[station];
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.7; return muted; }
export const suspend = (s) => ac && (s ? ac.suspend() : ac.resume());
export function updateAudio({ inCar, speed, gas, slip, cops, shore }) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k);
  const v = Math.abs(speed), gear = Math.min(4, Math.floor(v / 8)), rpm = 48 + (v - gear * 8) * 7 + gear * 9 + gas * 12;
  engine.os.forEach((o) => set(o.o.frequency, rpm * o.r)); set(engine.ef.frequency, 220 + rpm * 4 + gas * 500); set(engine.eg.gain, inCar ? 0.13 + gas * 0.07 : 0);
  set(skid.g.gain, inCar ? Math.min(0.28, Math.max(0, slip - 1.6) * 0.06) : 0, 0.04); set(siren.gain, cops, 0.15); set(sea.g.gain, shore * (0.13 + 0.06 * Math.sin(t * 0.6)), 0.3); set(musicBus.gain, inCar ? 0.42 : 0, 0.15); music(inCar);
}
