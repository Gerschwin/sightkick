import { TrackConfig } from '../audio-player/types';
import {
  Chunk,
  frameCount,
  joinChunks,
  pickBeats,
  SAMPLE_RATE,
  splitIntoChunks,
} from './chunks';

// Each needs a few hundred megabytes, and the song may be playing meanwhile.
const MAX_WORKERS = 3;
// Finding them takes a while, and the same song may be lined up again.
const found = new WeakMap<TrackConfig[], number[]>();

/** All of a song's recordings together, as the one sound that they make. */
async function mixDown(
  trackData: TrackConfig[],
  signal: AbortSignal,
): Promise<Float32Array> {
  // Decoding also brings the sound to this sample rate.
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const mix = { samples: new Float32Array(0) };

  // One by one, as songs are big.
  await trackData
    .flatMap(({ urls }) => urls)
    .reduce(async (previous, url) => {
      await previous;
      signal.throwIfAborted();

      const data = await (await fetch(url, { signal })).arrayBuffer();
      const buffer = await context.decodeAudioData(data);

      if (buffer.length > mix.samples.length) {
        const longer = new Float32Array(buffer.length);

        longer.set(mix.samples);
        mix.samples = longer;
      }

      for (let index = 0; index < buffer.numberOfChannels; index += 1) {
        buffer.getChannelData(index).forEach((sample, at) => {
          mix.samples[at] += sample / buffer.numberOfChannels;
        });
      }
    }, Promise.resolve());

  return mix.samples;
}

function scoreChunks(
  samples: Float32Array,
  chunks: Chunk[],
  onProgress: (done: number) => void,
  signal: AbortSignal,
): Promise<Float32Array[]> {
  const workers: Worker[] = [];
  const scores: Float32Array[] = [];
  let next = 0;
  let done = 0;

  return new Promise<Float32Array[]>((resolve, reject) => {
    const workerCount = Math.min(
      MAX_WORKERS,
      chunks.length,
      Math.max(1, Math.floor(navigator.hardwareConcurrency / 2)),
    );

    signal.addEventListener('abort', () => reject(signal.reason), {
      once: true,
    });

    for (let count = 0; count < workerCount; count += 1) {
      const worker = new Worker(new URL('./beat-worker.ts', import.meta.url), {
        type: 'module',
      });
      let current = 0;
      const startNext = () => {
        if (next === chunks.length) {
          return;
        }

        current = next;
        next += 1;

        const chunk = chunks[current];
        const sound = samples.slice(chunk.fromSample, chunk.toSample);

        worker.postMessage({ chunk, samples: sound }, [sound.buffer]);
      };

      workers.push(worker);
      worker.onerror = (event) => reject(new Error(event.message));
      worker.onmessage = ({
        data,
      }: MessageEvent<{ scores?: Float32Array; error?: string }>) => {
        if (!data.scores) {
          reject(new Error(data.error));

          return;
        }

        scores[current] = data.scores;
        done += 1;
        onProgress(done / chunks.length);

        if (done === chunks.length) {
          resolve(scores);
        } else {
          startNext();
        }
      };
      startNext();
    }
  }).finally(() => workers.forEach((worker) => worker.terminate()));
}

/** The seconds of every beat that can be heard in a song's recordings. */
export async function findBeats(
  trackData: TrackConfig[],
  onProgress: (done: number) => void,
  signal: AbortSignal,
): Promise<number[]> {
  const known = found.get(trackData);

  if (known) {
    return known;
  }

  const samples = await mixDown(trackData, signal);

  signal.throwIfAborted();

  const chunks = splitIntoChunks(samples.length);
  const scores = await scoreChunks(samples, chunks, onProgress, signal);
  const beats = pickBeats(
    joinChunks(chunks, scores, frameCount(samples.length)),
  );

  found.set(trackData, beats);

  return beats;
}
