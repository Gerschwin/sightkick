import { describe, expect, it } from 'vitest';
import { SmoothClock } from './smooth-clock';

const FRAME = 1000 / 60;
const STEP = 1024 / 48000;
const stepped = (seconds: number) => Math.floor(seconds / STEP) * STEP;

describe('SmoothClock', () => {
  it('moves evenly while the audio clock stops and starts', () => {
    const clock = new SmoothClock();
    const times = Array.from({ length: 240 }, (_, i) =>
      clock.update(stepped((i * FRAME) / 1000), 1, i * FRAME),
    ).slice(60);
    const moves = times.slice(1).map((time, i) => (time - times[i]) * 1000);

    expect(Math.min(...moves)).toBeGreaterThan(FRAME * 0.9);
    expect(Math.max(...moves)).toBeLessThan(FRAME * 1.1);
  });

  it('carries on evenly as a loop comes round', () => {
    const clock = new SmoothClock();
    const loop = 2;
    const times = Array.from({ length: 360 }, (_, i) =>
      clock.update(stepped((i * FRAME) / 1000) % loop, 1, i * FRAME, loop),
    ).slice(60);
    const moves = times
      .slice(1)
      .map((time, i) => (time - times[i] + loop) % loop);

    expect(Math.min(...moves) * 1000).toBeGreaterThan(FRAME * 0.9);
    expect(Math.max(...moves) * 1000).toBeLessThan(FRAME * 1.1);
  });

  it('goes straight to a new position', () => {
    const clock = new SmoothClock();

    clock.update(1, 1, 0);
    expect(clock.update(9, 1, FRAME)).toBeCloseTo(9, 1);
    clock.reset();
    expect(clock.update(4, 1, FRAME * 2)).toBe(4);
  });
});
