import { describe, expect, it } from 'vitest';
import { LineUpPoint } from '../types';
import { addTap, applyLineUp, fitTaps, writtenBarSeconds } from './line-up';
import { WrittenMusic } from './types';

const BAR = 1920;

function music(bars: number, bpm = 120): WrittenMusic {
  return {
    resolution: 480,
    tempos: [{ tick: 0, bpm }],
    timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
    onsets: [],
    barTicks: Array.from({ length: bars }, (_, bar) => bar * BAR),
    endTick: bars * BAR,
  };
}

/** Uneven in the same way each time, by 20 ms or so. */
function unevenness(seed = 1) {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;

    return state / 2147483647;
  };

  return () =>
    0.02 * Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
}

/** When each bar of the lined up music starts in the recording. */
function barTimes(written: WrittenMusic, points: LineUpPoint[]): number[] {
  const { music: linedUp, delaySeconds } = applyLineUp(written, points)!;

  return writtenBarSeconds(linedUp).map((seconds) => seconds + delaySeconds);
}

const tapAll = (times: number[], barSeconds: number[], firstBar = 0) =>
  times.reduce<LineUpPoint[]>(
    (taps, time) => addTap(taps, time, firstBar, barSeconds),
    [],
  );
const worst = (actual: number[], expected: number[]) =>
  Math.max(...expected.map((time, bar) => Math.abs(time - actual[bar])));

describe('addTap', () => {
  const barSeconds = writtenBarSeconds(music(20));

  it('counts the bars, whatever speed is written', () => {
    expect(tapAll([5, 8, 11, 14], barSeconds, 2).map(({ bar }) => bar)).toEqual(
      [2, 3, 4, 5],
    );
  });

  it('notices a missed tap', () => {
    expect(
      tapAll([5, 7.1, 9.2, 13.4, 15.5], barSeconds).map(({ bar }) => bar),
    ).toEqual([0, 1, 2, 4, 5]);
  });

  it('ignores a second tap by mistake, and any after the end', () => {
    expect(tapAll([0, 2, 2.1, 4], barSeconds)).toHaveLength(3);
    expect(tapAll([0, 2, 4, 6, 8], writtenBarSeconds(music(3)))).toHaveLength(
      3,
    );
  });
});

describe('lining up with a recording', () => {
  it('needs a few taps', () => {
    const barSeconds = writtenBarSeconds(music(20));

    expect(fitTaps(tapAll([0, 2, 4], barSeconds), barSeconds)).toBeUndefined();
  });

  it.each([1, 2, 3, 4, 5])(
    'finds a steady speed from uneven taps (%i)',
    (seed) => {
      const written = music(100);
      const barSeconds = writtenBarSeconds(written);
      const uneven = unevenness(seed);
      const real = written.barTicks.map((_, bar) => 3.2 + bar * 2.137);
      const fit = fitTaps(
        tapAll(
          real.map((time) => time + uneven()),
          barSeconds,
        ),
        barSeconds,
      )!;

      expect(fit.isSteady).toBe(true);
      expect(worst(barTimes(written, fit.points), real)).toBeLessThan(0.015);
    },
  );

  it.each([1, 2, 3, 4, 5])(
    'follows a recording that drifts, with a few bad taps (%i)',
    (seed) => {
      const written = music(100);
      const barSeconds = writtenBarSeconds(written);
      const uneven = unevenness(seed);
      // Two per cent faster and slower than it started.
      const real = written.barTicks.map(
        (_, bar) => 1 + bar * 2 + 0.4 * Math.sin(bar / 10),
      );
      const fit = fitTaps(
        tapAll(
          real.map((time, bar) => time + uneven() + (bar % 30 === 7 ? 0.2 : 0)),
          barSeconds,
        ),
        barSeconds,
      )!;
      const times = barTimes(written, fit.points);

      expect(fit.isSteady).toBe(false);
      expect(worst(times, real)).toBeLessThan(0.055);
    },
  );

  it('keeps the changes of speed that are written', () => {
    const written = {
      ...music(8),
      tempos: [
        { tick: 0, bpm: 120 },
        { tick: 4 * BAR, bpm: 60 },
      ],
    };

    expect(
      barTimes(written, [
        { bar: 0, seconds: 1 },
        { bar: 7, seconds: 1 + 20 * 0.9 },
      ])[4],
    ).toBeCloseTo(1 + 8 * 0.9);
  });

  it('works back to the first bar from where the taps begin', () => {
    expect(
      applyLineUp(music(20), [
        { bar: 4, seconds: 12 },
        { bar: 8, seconds: 20 },
      ])?.delaySeconds,
    ).toBeCloseTo(4);
  });

  it("doesn't start before the recording does", () => {
    const written = music(20);
    const points = [
      { bar: 4, seconds: 6 },
      { bar: 8, seconds: 14 },
    ];

    expect(applyLineUp(written, points)?.delaySeconds).toBe(0);
    expect(barTimes(written, points)[4]).toBeCloseTo(6);
  });

  it('makes nothing of points that are not in the music', () => {
    expect(
      applyLineUp(music(4), [
        { bar: 2, seconds: 1 },
        { bar: 9, seconds: 20 },
      ]),
    ).toBeUndefined();
  });
});
