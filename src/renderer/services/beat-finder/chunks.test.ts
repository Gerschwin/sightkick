import { describe, expect, it } from 'vitest';
import {
  EDGE_FRAMES,
  frameCount,
  joinChunks,
  pickBeats,
  splitIntoChunks,
} from './chunks';

describe('splitIntoChunks', () => {
  it.each([10, 1000, 1488, 1500, 2000, 9000])(
    'covers every one of %i frames',
    (frames) => {
      const samples = (frames - 1) * 441;
      const chunks = splitIntoChunks(samples);
      const scores = chunks.map(({ start, padBefore, padAfter, frames: n }) =>
        Float32Array.from(
          { length: padBefore + n + padAfter },
          (_, index) => start + index,
        ),
      );

      expect(frameCount(samples)).toBe(frames);
      expect([...joinChunks(chunks, scores, frames)]).toEqual(
        Array.from({ length: frames }, (_, index) => index),
      );
    },
  );

  it('gives each chunk the sound around it', () => {
    const [first, second] = splitIntoChunks(4000 * 441);

    expect(first).toMatchObject({ padBefore: EDGE_FRAMES, skip: 0 });
    expect(first.fromSample).toBe(0);
    expect(second.fromSample).toBe((second.start - second.skip) * 441);
    expect(second.skip).toBeGreaterThan(0);
  });
});

describe('pickBeats', () => {
  it('takes the likeliest moment of each beat', () => {
    const scores = new Float32Array(200).fill(-5);

    scores.set([1, 4, 2], 49);
    scores.set([-1, -0.5, -1], 99);
    scores.set([3, 3], 150);

    expect(pickBeats(scores)).toEqual([1, 3]);
  });
});
