// Synthesized WebAudio sound: no audio files, everything is oscillators and
// filtered noise. Eight cues — click, step, swing, bow, spell, hit, heal,
// death, fanfare — plus a mute toggle persisted in localStorage.
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('ember-banner-muted') === '1'; } catch (e) { /* private mode */ }

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('ember-banner-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
  return muted;
}

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo, delay = 0) {
  const c = ac(); if (!c || muted) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay = 0) {
  const c = ac(); if (!c || muted) return;
  const t = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buffer;
  const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = filterFreq;
  const gain = c.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t);
}

export const sfx = {
  click() { tone(660, 0.06, 'triangle', 0.12, 520); },
  select() { tone(523, 0.09, 'triangle', 0.14); tone(784, 0.12, 'triangle', 0.12, null, 0.06); },
  step() { noise(0.07, 0.10, 500); },
  swing() { noise(0.16, 0.22, 1800); tone(320, 0.14, 'sawtooth', 0.05, 90); },
  bow() { noise(0.10, 0.18, 2600); tone(880, 0.18, 'sine', 0.08, 220); },
  spell() { tone(220, 0.32, 'sawtooth', 0.10, 880); noise(0.30, 0.10, 1200); },
  hit() { noise(0.14, 0.30, 700); tone(140, 0.16, 'square', 0.14, 60); },
  crit() { noise(0.22, 0.34, 1000); tone(1180, 0.20, 'square', 0.12, 300); tone(90, 0.30, 'square', 0.18, 45, 0.02); },
  miss() { noise(0.12, 0.12, 3000); },
  heal() { tone(659, 0.22, 'sine', 0.14); tone(880, 0.26, 'sine', 0.14, null, 0.10); tone(1318, 0.34, 'sine', 0.10, null, 0.20); },
  death() { tone(392, 0.40, 'triangle', 0.16, 98); noise(0.35, 0.12, 400); },
  turn() { tone(440, 0.14, 'triangle', 0.14); tone(587, 0.20, 'triangle', 0.14, null, 0.11); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, 'triangle', 0.15, null, i * 0.20)); },
};
