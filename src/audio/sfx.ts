import { settings } from '../util/settings';

// Every sound is made here with the browser's Web Audio API, so there are no audio
// files to download or license. There are two building blocks:
//   tone  - one note that slides from one pitch to another
//   noise - a filtered hiss, for swishes and thuds

let ctx: AudioContext | undefined;

/** Browsers only allow sound after a key press, so the audio context is made on first use. */
function audio(): AudioContext | undefined {
  if (!settings.sound) return undefined;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return undefined; // no audio on this device: play silently
  }
}

/** A volume knob that starts at `volume` and fades to nothing over `seconds`. */
function fadeOut(ac: AudioContext, start: number, seconds: number, volume: number): GainNode {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  gain.connect(ac.destination);
  return gain;
}

function tone(from: number, to: number, seconds: number, volume: number, wave: OscillatorType = 'square', delay = 0) {
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
  osc.connect(fadeOut(ac, start, seconds, volume));
  osc.start(start);
  osc.stop(start + seconds);
}

function noise(from: number, to: number, seconds: number, volume: number) {
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  source.connect(filter).connect(fadeOut(ac, start, seconds, volume));
  source.start(start);
}

/** Notes played one after another. */
const melody = (notes: number[], gap: number, seconds: number, volume: number) =>
  notes.forEach((n, i) => tone(n, n, seconds, volume, 'triangle', i * gap));

export const sfx = {
  jump: () => tone(220, 440, 0.12, 0.05),
  land: () => noise(300, 90, 0.09, 0.25),
  slash: () => noise(1800, 5000, 0.11, 0.18),
  kill: () => {
    tone(330, 70, 0.18, 0.09, 'sawtooth');
    noise(900, 200, 0.14, 0.25);
  },
  die: () => tone(300, 50, 0.4, 0.09, 'sawtooth'),
  checkpoint: () => melody([523, 784], 0.09, 0.3, 0.13),
  win: () => melody([392, 523, 587, 784, 1047], 0.13, 0.5, 0.14),
  count: () => tone(392, 392, 0.12, 0.07, 'triangle'),
  go: () => tone(784, 784, 0.35, 0.09, 'triangle'),
  menuMove: () => tone(330, 330, 0.04, 0.04),
  menuSelect: () => tone(440, 660, 0.08, 0.05),
};
