import { describe, expect, it } from 'vitest';
import { SmoothClock } from './smooth-clock';

const FRAME_MS = 1000 / 60;
const BUFFER_SECONDS = 1024 / 48000;

function run(rate: number, frames = 600) {
  const clock = new SmoothClock();

  return Array.from({ length: frames }, (_, frame) => {
    const nowMs = frame * FRAME_MS;
    const buffers = Math.floor(nowMs / 1000 / BUFFER_SECONDS);

    return {
      exact: (nowMs / 1000) * rate,
      shown: clock.update(buffers * BUFFER_SECONDS * rate, nowMs, rate),
    };
  });
}

describe('SmoothClock', () => {
  it.each([0.5, 1, 1.5])(
    'turns a clock that moves in jumps into even steps at %sx',
    (rate) => {
      const expected = (FRAME_MS / 1000) * rate;
      const settled = run(rate).slice(120);

      settled.slice(1).forEach(({ shown }, i) => {
        const step = shown - settled[i].shown;

        expect(Math.abs(step - expected)).toBeLessThan(expected * 0.1);
      });
    },
  );

  it('stays within a buffer of the real position', () => {
    run(1)
      .slice(120)
      .forEach(({ exact, shown }) =>
        expect(Math.abs(exact - shown)).toBeLessThan(BUFFER_SECONDS),
      );
  });

  it('jumps straight to a new position after a seek or loop', () => {
    const clock = new SmoothClock();

    clock.update(10, 0, 1);

    expect(clock.update(2, FRAME_MS, 1)).toBe(2);
  });
});
