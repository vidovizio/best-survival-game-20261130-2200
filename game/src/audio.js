// WebAudio sound generation — all sounds synthesized in code, no external assets.
// A single AudioContext is created on first user interaction.

let audioCtx = null;
let masterGain = null;

function ensureAudioContext() {
  if (audioCtx === null) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

/** Play a tone: frequency (Hz), duration (s), type, volume (0-1), optional frequency sweep. */
function playTone(freq, duration, type = 'sine', volume = 1, sweep = null) {
  const ctx = ensureAudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (sweep) {
    osc.frequency.setValueAtTime(sweep.from, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(sweep.to, ctx.currentTime + duration);
  }
  gain.gain.value = volume * (masterGain.gain.value || 0.3);
  gain.gain.setValueAtTime(volume * 0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + duration);
}

/** Play noise burst for impact sounds. */
function playNoise(duration, volume = 1, filterFreq = 2000, filterType = 'lowpass') {
  const ctx = ensureAudioContext();
  const bufferSize = ctx.sampleRate * duration;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = volume * 0.3;
  gain.gain.setValueAtTime(volume * 0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  source.start(ctx.currentTime);
  source.stop(ctx.currentTime + duration);
}

/** Public sound effects. */
export const SFX = {
  /** Gather wood/stone. */
  gatherWood() { playTone(180, 0.12, 'square', 0.4, { from: 220, to: 120 }); },
  gatherStone() { playTone(120, 0.1, 'square', 0.4, { from: 160, to: 80 }); },
  gatherBerries() { playTone(520, 0.08, 'sine', 0.3, { from: 660, to: 440 }); },

  /** Eat/cook. */
  eat() { playTone(330, 0.15, 'sine', 0.35, { from: 440, to: 260 }); },
  cook() {
    playTone(220, 0.2, 'triangle', 0.25, { from: 330, to: 160 });
    setTimeout(() => playTone(440, 0.1, 'sine', 0.2), 100);
  },

  /** Swing/hit. */
  swing() { playTone(180, 0.1, 'sawtooth', 0.25, { from: 300, to: 100 }); },
  hit() { playTone(110, 0.15, 'square', 0.4, { from: 220, to: 60 }); playNoise(0.08, 0.3, 800); },
  wraithHit() { playTone(80, 0.2, 'sawtooth', 0.4, { from: 160, to: 40 }); playNoise(0.1, 0.4, 600); },

  /** Build. */
  build() { playTone(260, 0.15, 'triangle', 0.35, { from: 390, to: 200 }); },
  buildFail() { playTone(100, 0.3, 'square', 0.4, { from: 150, to: 60 }); },

  /** Day/night. */
  dayStart() {
    playTone(523, 0.1, 'sine', 0.25);
    setTimeout(() => playTone(659, 0.1, 'sine', 0.25), 100);
    setTimeout(() => playTone(784, 0.15, 'sine', 0.3), 200);
  },
  nightStart() {
    playTone(262, 0.2, 'sine', 0.25);
    setTimeout(() => playTone(196, 0.2, 'sine', 0.25), 150);
    setTimeout(() => playTone(131, 0.3, 'sine', 0.3), 300);
  },

  /** UI. */
  menuOpen() { playTone(440, 0.06, 'sine', 0.2); },
  menuClose() { playTone(330, 0.06, 'sine', 0.2); },
  buttonHover() { playTone(660, 0.03, 'sine', 0.1); },
  buttonClick() { playTone(520, 0.05, 'sine', 0.2); },

  /** Damage/health. */
  damage() { playTone(150, 0.2, 'square', 0.4, { from: 300, to: 80 }); playNoise(0.1, 0.35, 1000); },
  heal() { playTone(400, 0.2, 'sine', 0.25, { from: 300, to: 500 }); },

  /** Game over. */
  gameOver() {
    playTone(220, 0.3, 'sawtooth', 0.4, { from: 330, to: 110 });
    setTimeout(() => playTone(110, 0.5, 'sawtooth', 0.3, { from: 165, to: 55 }), 200);
  },
};

/** Initialize audio on first user gesture (call from main on first click/key). */
export function initAudio() {
  ensureAudioContext();
}