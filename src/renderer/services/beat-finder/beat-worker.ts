import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import beatModelUrl from './models/beat_this_small.onnx?url';
import melModelUrl from './models/mel_spectrogram.onnx?url';
import { Chunk } from './chunks';

const MEL_BANDS = 128;
const load = async (url: string) => (await fetch(url)).arrayBuffer();

async function createSessions() {
  ort.env.wasm.wasmBinary = await load(wasmUrl);
  // The app has a worker for each chunk instead.
  ort.env.wasm.numThreads = 1;

  const mel = await ort.InferenceSession.create(await load(melModelUrl));
  const beat = await ort.InferenceSession.create(await load(beatModelUrl));

  return { mel, beat };
}

let sessions: ReturnType<typeof createSessions> | undefined;

async function scoreChunk(
  { padBefore, padAfter, skip, frames }: Chunk,
  samples: Float32Array,
): Promise<Float32Array> {
  sessions ??= createSessions();

  const { mel, beat } = await sessions;
  const heard = await mel.run({
    [mel.inputNames[0]]: new ort.Tensor('float32', samples, [
      1,
      samples.length,
    ]),
  });
  const bands = heard[mel.outputNames[0]].data as Float32Array;
  const length = padBefore + frames + padAfter;
  const spectrogram = new Float32Array(length * MEL_BANDS);

  spectrogram.set(
    bands.subarray(skip * MEL_BANDS, (skip + frames) * MEL_BANDS),
    padBefore * MEL_BANDS,
  );

  const scores = await beat.run({
    [beat.inputNames[0]]: new ort.Tensor('float32', spectrogram, [
      1,
      length,
      MEL_BANDS,
    ]),
  });
  const name = beat.outputNames.find((output) => output.startsWith('beat'))!;

  return (scores[name].data as Float32Array).slice();
}

self.onmessage = async ({
  data: { chunk, samples },
}: MessageEvent<{ chunk: Chunk; samples: Float32Array }>) => {
  try {
    const scores = await scoreChunk(chunk, samples);

    (self as unknown as Worker).postMessage({ scores }, [scores.buffer]);
  } catch (error) {
    (self as unknown as Worker).postMessage({ error: String(error) });
  }
};
