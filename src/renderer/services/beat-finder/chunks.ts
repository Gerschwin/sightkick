/**
 * The beat finder hears half a minute at a time, as it learned to. These split a
 * song up for it, and make beats of what it says about each moment.
 */

export const SAMPLE_RATE = 22050;

const SAMPLES_PER_FRAME = 441;
const FRAMES_PER_SECOND = SAMPLE_RATE / SAMPLES_PER_FRAME;
const CHUNK_FRAMES = 1500;

// What it says about the edges of a chunk is no good.
export const EDGE_FRAMES = 6;

// Sound from around a chunk, so that it isn't cut off where the chunk is.
const MARGIN_FRAMES = 64;
// Beats are never as close together as this.
const PEAK_FRAMES = 3;

export interface Chunk {
  /** The frame that the chunk starts at, which can be before the song. */
  start: number;
  /** Silent frames to put before and after the ones from the song. */
  padBefore: number;
  padAfter: number;
  /** Frames of sound at the start that are only there as a margin. */
  skip: number;
  frames: number;
  fromSample: number;
  toSample: number;
}

export function frameCount(sampleCount: number): number {
  return 1 + Math.floor(sampleCount / SAMPLES_PER_FRAME);
}

export function splitIntoChunks(sampleCount: number): Chunk[] {
  const total = frameCount(sampleCount);
  const starts: number[] = [];

  for (
    let start = -EDGE_FRAMES;
    start < total - EDGE_FRAMES;
    start += CHUNK_FRAMES - 2 * EDGE_FRAMES
  ) {
    starts.push(start);
  }

  // A full last chunk tells it more than a short one would.
  if (total > CHUNK_FRAMES - 2 * EDGE_FRAMES) {
    starts[starts.length - 1] = total - CHUNK_FRAMES + EDGE_FRAMES;
  }

  return starts.map((start) => {
    const from = Math.max(0, start);
    const to = Math.min(total, start + CHUNK_FRAMES);
    const soundFrom = Math.max(0, from - MARGIN_FRAMES);

    return {
      start,
      padBefore: from - start,
      padAfter: Math.max(0, Math.min(EDGE_FRAMES, start + CHUNK_FRAMES - to)),
      skip: from - soundFrom,
      frames: to - from,
      fromSample: soundFrom * SAMPLES_PER_FRAME,
      toSample: Math.min(sampleCount, (to + MARGIN_FRAMES) * SAMPLES_PER_FRAME),
    };
  });
}

/** Puts together what was said about each chunk. Earlier ones come first. */
export function joinChunks(
  chunks: Chunk[],
  scores: Float32Array[],
  total: number,
): Float32Array {
  const joined = new Float32Array(total).fill(-Infinity);

  for (let index = chunks.length - 1; index >= 0; index -= 1) {
    const inside = scores[index].subarray(
      EDGE_FRAMES,
      scores[index].length - EDGE_FRAMES,
    );
    const at = chunks[index].start + EDGE_FRAMES;

    joined.set(inside.subarray(0, total - at), at);
  }

  return joined;
}

/** The seconds at which a beat is more likely than not. */
export function pickBeats(scores: Float32Array): number[] {
  const beats: number[] = [];
  let last = -Infinity;

  scores.forEach((score, frame) => {
    const around = scores.subarray(
      Math.max(0, frame - PEAK_FRAMES),
      frame + PEAK_FRAMES + 1,
    );

    if (
      score > 0 &&
      frame - last > PEAK_FRAMES &&
      around.every((other) => other <= score)
    ) {
      beats.push(frame / FRAMES_PER_SECOND);
      last = frame;
    }
  });

  return beats;
}
