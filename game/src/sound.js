// Tiny synthesised sound effects, made with the Web Audio API and nothing else: no audio
// files, no network. The context is created on the first user gesture, so a page that only
// ever renders screenshots stays silent.

let context = null;

function audio() {
  if (context !== null) return context;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/** Call from a user gesture (a click or a key press) so the context is allowed to run. */
export function unlockSound() {
  const ctx = audio();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freq, dur, type, gain) {
  const ctx = audio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

function noise(dur, gain, low) {
  const ctx = audio();
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start();
}

/** A cannon firing: a low thump with a burst of noise. */
export function soundCannon() {
  noise(0.35, 0.5, 700);
  tone(90, 0.25, 'sine', 0.5);
}

/** A cannonball splashing into the sea. */
export function soundSplash() {
  noise(0.25, 0.25, 1200);
}

/** A hit on a hull: a wooden knock. */
export function soundHit() {
  tone(140, 0.15, 'square', 0.25);
  noise(0.12, 0.2, 900);
}

/** A ship going down: a long low groan. */
export function soundSink() {
  tone(70, 0.8, 'sawtooth', 0.3);
  noise(0.7, 0.25, 500);
}

/** Picking up a barrel or a chest: two bright notes. */
export function soundPickup() {
  tone(660, 0.1, 'sine', 0.25);
  setTimeout(() => tone(880, 0.14, 'sine', 0.25), 90);
}
