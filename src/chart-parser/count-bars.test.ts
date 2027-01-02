import { describe, expect, it } from 'vitest';
import { beatsBefore, countBars } from './count-bars';
import { WrittenMusic } from './types';

const RESOLUTION = 480;

function music(
  barCount: number,
  signatures: [bar: number, numerator: number, denominator: number][] = [
    [0, 4, 4],
  ],
): WrittenMusic {
  const barTicks: number[] = [];
  const timeSignatures: WrittenMusic['timeSignatures'] = [];
  let tick = 0;
  let length = 0;

  for (let bar = 0; bar < barCount; bar += 1) {
    const change = signatures.find(([at]) => at === bar);

    if (change) {
      const [, numerator, denominator] = change;

      timeSignatures.push({ tick, numerator, denominator });
      length = (numerator * 4 * RESOLUTION) / denominator;
    }

    barTicks.push(tick);
    tick += length;
  }

  return {
    resolution: RESOLUTION,
    tempos: [{ tick: 0, bpm: 120 }],
    timeSignatures,
    onsets: [],
    barTicks,
    endTick: tick,
  };
}

const beatsEvery = (seconds: number, count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => start + index * seconds);

describe('beatsBefore', () => {
  it('counts the beats of each bar by its time signature', () => {
    expect(
      beatsBefore(
        music(4, [
          [0, 4, 4],
          [1, 3, 4],
          [2, 6, 8],
          [3, 7, 8],
        ]),
      ),
    ).toEqual([0, 4, 7, 9, 12.5]);
  });
});

describe('countBars', () => {
  it('needs two taps', () => {
    expect(
      countBars(beatsEvery(0.5, 40), [{ bar: 0, seconds: 0 }], music(10)),
    ).toBeUndefined();
  });

  it('needs beats to count', () => {
    expect(
      countBars(
        [1, 2],
        [
          { bar: 0, seconds: 0 },
          { bar: 1, seconds: 2 },
        ],
        music(10),
      ),
    ).toBeUndefined();
  });

  it('counts on from two taps to the end, by the beats and not the taps', () => {
    const counted = countBars(
      beatsEvery(0.5, 44, 3),
      [
        { bar: 0, seconds: 3.05 },
        { bar: 1, seconds: 4.96 },
      ],
      music(10),
    )!;

    expect(counted.unsure).toEqual([]);
    expect(counted.bars.map(({ bar }) => bar)).toEqual(
      Array.from({ length: 10 }, (_, bar) => bar),
    );
    counted.bars.forEach(({ bar, seconds }) =>
      expect(seconds).toBeCloseTo(3 + bar * 2, 5),
    );
  });

  it('follows bars of different lengths', () => {
    const counted = countBars(
      beatsEvery(0.5, 40),
      [
        { bar: 0, seconds: 0 },
        { bar: 1, seconds: 2 },
      ],
      music(5, [
        [0, 4, 4],
        [2, 3, 4],
        [3, 4, 4],
      ]),
    )!;

    [0, 2, 4, 5.5, 7.5].forEach((seconds, bar) =>
      expect(counted.bars[bar].seconds).toBeCloseTo(seconds, 5),
    );
  });

  it.each([
    ['twice as many', 0.25],
    ['half as many', 1],
  ])('copes with %s beats as are written', (_, every) => {
    const counted = countBars(
      beatsEvery(every, 20 / every + 1),
      [
        { bar: 0, seconds: 0 },
        { bar: 1, seconds: 2 },
        { bar: 2, seconds: 4 },
      ],
      music(10),
    )!;

    expect(counted.bars[9].seconds).toBeCloseTo(18, 5);
  });

  it('fills in a beat that was missed and skips one that is extra', () => {
    const beats = [
      ...beatsEvery(0.5, 44).filter((_, index) => index !== 17),
      10.25,
    ].sort((a, b) => a - b);
    const counted = countBars(
      beats,
      [
        { bar: 0, seconds: 0 },
        { bar: 1, seconds: 2 },
      ],
      music(10),
    )!;

    expect(counted.unsure).toEqual([]);
    expect(counted.bars[9].seconds).toBeCloseTo(18, 5);
  });

  it('says where it gets lost, and is put right by taps there', () => {
    // The band stops for most of a bar, and comes back between the beats.
    const beats = [...beatsEvery(0.5, 20), ...beatsEvery(0.5, 24, 11.75)];
    const taps = [
      { bar: 0, seconds: 0 },
      { bar: 1, seconds: 2 },
    ];
    const lost = countBars(beats, taps, music(10))!;

    expect(lost.unsure.length).toBeGreaterThan(0);
    expect(lost.unsure[0]).toBeGreaterThanOrEqual(4);
    expect(lost.unsure[0]).toBeLessThanOrEqual(6);

    const helped = countBars(
      beats,
      [
        ...taps,
        { bar: 4, seconds: 8 },
        { bar: 5, seconds: 11.75 },
        { bar: 6, seconds: 13.75 },
      ],
      music(10),
    )!;

    expect(helped.unsure).toEqual([]);
    expect(helped.bars[9].seconds).toBeCloseTo(19.75, 5);
  });
});
