// Synthesised sound and music, ported from xwing: every effect is made with oscillators and
// filtered noise, and the music follows how intense the fight is. Nothing plays until a key press.
import { clamp } from './util.js';

// volume levels 0..100, set from the options
export const LEVELS = { vol: 80, mus: 60, engine: 40 };
// the game state, for the music to follow the fight
export const MUSIC = { G: null };
export const AU = { ctx: null, on: true, engG: null, engF: null, hitT: 0 };
// volumen general (silencio con M), efectos y música por separado (0 a 10)
export function applyVolume() { if (AU.master) AU.master.gain.value = AU.on ? 0.55 * LEVELS.vol / 80 : 0; if (AU.sfx) AU.sfx.gain.value = 0.9; if (AU.mus) AU.mus.gain.value = 0.14 * LEVELS.mus / 60; }
export function auInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  const a = AU.ctx = new C();
  AU.master = a.createGain(); applyVolume(); AU.master.connect(a.destination);
  const comp = a.createDynamicsCompressor(); comp.connect(AU.master);
  AU.sfx = a.createGain(); AU.sfx.gain.value = 0.9; AU.sfx.connect(comp);
  AU.mus = a.createGain(); AU.mus.connect(comp); applyVolume();
  const len = a.sampleRate; AU.nb = a.createBuffer(1, len, a.sampleRate); const d = AU.nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  // zumbido continuo del motor (sube con el empuje)
  const s = a.createBufferSource(); s.buffer = AU.nb; s.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; f.Q.value = 0.5; const g = a.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(AU.sfx); s.start(); AU.engG = g; AU.engF = f;
  startMusic();
}
function nz(dur, f0, f1, type, vol, q = 1, delay = 0) { const a = AU.ctx; if (!a || vol < 0.003) return; const t = a.currentTime + delay; const s = a.createBufferSource(); s.buffer = AU.nb; const f = a.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(AU.sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); }
function tn(type, f0, f1, dur, vol, delay = 0) { const a = AU.ctx; if (!a || vol < 0.003) return; const t = a.currentTime + delay; const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(AU.sfx); o.start(t); o.stop(t + dur + 0.05); }
export const SFX = {
  laserR(v = 1) { tn('sawtooth', 1500, 220, 0.16, 0.05 * v); tn('square', 900, 120, 0.12, 0.025 * v); },
  laserI(v = 1) { tn('sawtooth', 2100, 400, 0.12, 0.045 * v); tn('sine', 3000, 700, 0.1, 0.03 * v); },
  turret(v = 1) { tn('sawtooth', 700, 90, 0.22, 0.05 * v); },
  torp(v = 1) { nz(0.5, 900, 200, 'bandpass', 0.25 * v, 0.8); tn('sine', 300, 900, 0.3, 0.05 * v); },
  boom(v = 1) { nz(0.9, 1300, 40, 'lowpass', 0.9 * v, 0.7); tn('sine', 90, 25, 0.6, 0.45 * v); },
  bigboom(v = 1) { nz(2.2, 900, 30, 'lowpass', 1 * v, 0.6); tn('sine', 60, 18, 1.6, 0.6 * v); nz(1.2, 3000, 300, 'bandpass', 0.2 * v, 0.6, 0.3); },
  small(v = 1) { nz(0.25, 1800, 200, 'lowpass', 0.3 * v, 0.8); },
  hit(v = 1) { const n = performance.now(); if (n - AU.hitT < 40) return; AU.hitT = n; nz(0.06, 3800, 1200, 'highpass', 0.12 * v, 1); },
  shield(v = 1) { tn('sine', 800, 1600, 0.12, 0.05 * v); nz(0.1, 5000, 2000, 'bandpass', 0.06 * v, 2); },
  hurt() { tn('square', 220, 70, 0.18, 0.1); nz(0.15, 1400, 300, 'lowpass', 0.25); },
  alarm() { tn('square', 880, 880, 0.08, 0.05); tn('square', 660, 660, 0.08, 0.05, 0.1); },
  lock() { tn('square', 1400, 1400, 0.04, 0.04); tn('square', 1900, 1900, 0.05, 0.04, 0.06); },
  locking() { tn('square', 1100, 1100, 0.025, 0.025); },
  // avisos de amenaza: te marcan como blanco, te están blocando, te han blocado y misil entrante
  marked() { tn('square', 520, 520, 0.08, 0.06); tn('square', 390, 390, 0.12, 0.06, 0.1); },
  lockWarn() { tn('square', 980, 980, 0.05, 0.045); },
  lockedWarn() { tn('square', 1250, 1250, 0.07, 0.055); tn('square', 940, 940, 0.07, 0.055, 0.09); },
  missile() { tn('square', 1700, 1700, 0.045, 0.07); tn('sine', 3400, 3400, 0.03, 0.03); },
  roll() { nz(0.35, 600, 2400, 'bandpass', 0.12, 1.2); tn('sine', 300, 700, 0.3, 0.03); },
  sw() { tn('square', 400, 600, 0.05, 0.06); },
  deny() { tn('square', 160, 120, 0.15, 0.07); },
  ok() { tn('square', 523, 523, 0.06, 0.07); tn('square', 784, 784, 0.1, 0.07, 0.07); },
  radio() { nz(0.12, 3000, 2000, 'bandpass', 0.07, 3); tn('square', 1200, 1200, 0.03, 0.035, 0.02); tn('square', 900, 900, 0.03, 0.035, 0.08); },
  gate() { tn('square', 659, 659, 0.07, 0.06); tn('square', 988, 988, 0.12, 0.06, 0.07); },
  pickup() { [523, 659, 784].forEach((f, i) => tn('square', f, f, 0.08, 0.06, i * 0.06)); },
  hyper() { tn('sawtooth', 80, 1600, 1.2, 0.08); nz(1.2, 400, 6000, 'bandpass', 0.2, 0.8); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tn('square', f, f, 0.18, 0.07, i * 0.12)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tn('square', f, f * 0.98, 0.22, 0.07, i * 0.16)); },
};
export function setEngine(th, boost) { if (!AU.engG) return; const t = AU.ctx.currentTime, k = LEVELS.engine / 40; AU.engG.gain.setTargetAtTime((boost ? 0.06 : th * 0.012) * k, t, 0.15); AU.engF.frequency.setTargetAtTime(boost ? 260 : 140, t, 0.2); }
export function engineOff() { if (AU.engG) AU.engG.gain.setTargetAtTime(0, AU.ctx.currentTime, 0.05); }
export function toggleMute() { AU.on = !AU.on; applyVolume(); }

// música: progresiones menores, épicas y con marcha en combate
const SONGS = [
  { bpm: 84, root: 38, bass: [0, -1, -1, -1, 0, -1, 7, -1, 0, -1, -1, -1, 5, -1, 3, -1], prog: [0, -4, -2, -5], chord: [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7]], wave: 'triangle', lead: 'sine', drum: 'calm' },
  { bpm: 120, root: 36, bass: [0, 0, 7, 0, 0, 0, 8, 7, 0, 0, 7, 0, 3, 2, 0, -1], prog: [0, -4, -2, -7], chord: [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]], wave: 'sawtooth', lead: 'square', drum: 'march' },
  { bpm: 144, root: 33, bass: [0, 0, 12, 0, 0, 13, 0, 12, 0, 0, 12, 0, 15, 13, 12, 10], prog: [0, 1, 0, -2], chord: [[0, 3, 6], [0, 3, 7], [0, 3, 6], [0, 3, 7]], wave: 'sawtooth', lead: 'square', drum: 'heavy' },
];
function curSong() { const G = MUSIC.G; if (!G || G.state !== 'play') return SONGS[0]; return (G.inten || 0) > 0.55 ? SONGS[2] : SONGS[1]; }
function startMusic() {
  const a = AU.ctx, mf = m => 440 * Math.pow(2, (m - 69) / 12); let step = 0, next = a.currentTime + 0.2;
  const note = (type, f, t, dur, v, lp) => { const o = a.createOscillator(); o.type = type; o.frequency.value = f; const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(fl); fl.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + dur + 0.02); };
  const noise = (t, dur, v, hp) => { const s = a.createBufferSource(); s.buffer = AU.nb; const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(AU.mus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); };
  const kick = t => { const o = a.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); const g = a.createGain(); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + 0.2); };
  setInterval(() => {
    if (a.state !== 'running') return; if (next < a.currentTime) next = a.currentTime + 0.05;
    while (next < a.currentTime + 0.25) {
      const S = curSong(), spb = 60 / S.bpm / 2, t = next, s = step % 16, bar = (step >> 4) % 4, I = (MUSIC.G && MUSIC.G.state === 'play') ? (MUSIC.G.inten || 0) : 0, root = S.root + S.prog[bar];
      const bn = S.bass[s]; if (bn >= 0) note(S.wave, mf(root + bn), t, spb * 0.9, 0.15, S.wave === 'sawtooth' ? 520 : 650);
      if (S.drum === 'calm') { if (s === 0 || s === 10) kick(t); if (s % 4 === 2) noise(t, 0.03, 0.03, 7000); }
      else if (S.drum === 'march') { if (s % 4 === 0) kick(t); if (s % 8 === 4 || s === 14) noise(t, 0.12, 0.2, 1500); if (s % 2 === 0) noise(t, 0.03, 0.05, 7000); }
      else { if (s % 2 === 0) kick(t); if (s % 8 === 4) noise(t, 0.12, 0.26, 1500); noise(t, 0.03, 0.05, 7000); }
      // fanfarria: arpegio de metales cada 4 compases en la primera mitad, continuo en combate intenso
      if (((step % 64) >= 32 || I > 0.5) && step % 2 === 0) { const ch = S.chord[bar]; note(S.lead, mf(root + 24 + ch[(step >> 1) % 3]), t, spb * 1.8, 0.05 + I * 0.03, 3000); }
      if (S.drum === 'calm' && s === 0 && bar === 0) { [0, 7, 12].forEach((n, i) => note('sine', mf(root + 24 + n), t + i * spb * 2, spb * 6, 0.035, 2500)); }
      step++; next += spb;
    }
  }, 50);
}

