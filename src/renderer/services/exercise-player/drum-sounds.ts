import { ExerciseDrum } from '../../../exercises';

interface Tone {
  from: number;
  to: number;
  /** How quickly the pitch drops and the sound dies away, in seconds. */
  bend: number;
  decay: number;
  gain: number;
}

interface Noise {
  decay: number;
  gain: number;
  /** Takes out the lows, as many times over as this, to sound like metal. */
  brightness: number;
}

interface DrumSound {
  seconds: number;
  tone?: Tone;
  noise?: Noise;
}

const SOUNDS: Record<ExerciseDrum, DrumSound> = {
  kick: {
    seconds: 0.35,
    tone: { from: 150, to: 50, bend: 0.03, decay: 0.09, gain: 0.95 },
    noise: { decay: 0.004, gain: 0.25, brightness: 0 },
  },
  snare: {
    seconds: 0.25,
    tone: { from: 240, to: 180, bend: 0.02, decay: 0.05, gain: 0.45 },
    noise: { decay: 0.055, gain: 0.5, brightness: 1 },
  },
  tom1: {
    seconds: 0.4,
    tone: { from: 260, to: 190, bend: 0.04, decay: 0.11, gain: 0.8 },
    noise: { decay: 0.006, gain: 0.2, brightness: 0 },
  },
  tom2: {
    seconds: 0.45,
    tone: { from: 200, to: 140, bend: 0.04, decay: 0.13, gain: 0.8 },
    noise: { decay: 0.006, gain: 0.2, brightness: 0 },
  },
  tom3: {
    seconds: 0.5,
    tone: { from: 140, to: 90, bend: 0.05, decay: 0.16, gain: 0.85 },
    noise: { decay: 0.006, gain: 0.2, brightness: 0 },
  },
  hihat: {
    seconds: 0.12,
    noise: { decay: 0.022, gain: 0.4, brightness: 3 },
  },
  ride: {
    seconds: 0.7,
    tone: { from: 3100, to: 3100, bend: 1, decay: 0.16, gain: 0.07 },
    noise: { decay: 0.14, gain: 0.2, brightness: 3 },
  },
  crash: {
    seconds: 1.4,
    noise: { decay: 0.35, gain: 0.4, brightness: 2 },
  },
};
const FADE_SECONDS = 0.01;

/** Noise that is the same every time, so that no two hits differ by chance. */
function noiseSource() {
  let seed = 1;

  return () => {
    seed = (seed * 16807) % 2147483647;

    return (seed / 2147483647) * 2 - 1;
  };
}

function renderSound(
  context: AudioContext,
  { seconds, tone, noise }: DrumSound,
): AudioBuffer {
  const { sampleRate } = context;
  const length = Math.ceil(seconds * sampleRate);
  const buffer = context.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const nextNoise = noiseSource();
  const previous = new Array<number>(noise?.brightness ?? 0).fill(0);
  let phase = 0;

  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    let sample = 0;

    if (tone) {
      phase +=
        (2 *
          Math.PI *
          (tone.to + (tone.from - tone.to) * Math.exp(-t / tone.bend))) /
        sampleRate;
      sample += Math.sin(phase) * Math.exp(-t / tone.decay) * tone.gain;
    }

    if (noise) {
      let hiss = nextNoise();

      // Each pass keeps only the change from the sample before.
      previous.forEach((before, pass) => {
        previous[pass] = hiss;
        hiss = (hiss - before) / 2;
      });
      sample +=
        hiss * 1.4 ** previous.length * Math.exp(-t / noise.decay) * noise.gain;
    }

    data[i] = sample * Math.min(1, (seconds - t) / FADE_SECONDS);
  }

  return buffer;
}

export function renderDrumSounds(
  context: AudioContext,
  drums: Iterable<ExerciseDrum>,
): Map<ExerciseDrum, AudioBuffer> {
  return new Map(
    [...new Set(drums)].map((drum) => [
      drum,
      renderSound(context, SOUNDS[drum]),
    ]),
  );
}
