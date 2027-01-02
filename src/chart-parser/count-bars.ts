import { LineUpPoint } from '../types';
import { median } from './line-up';
import { WrittenMusic } from './types';

/**
 * Turns the beats that were found in a recording into bars. Finding beats goes
 * well, but telling which one starts a bar doesn't, so the player taps a couple
 * of bars, and the music says how many beats each of the others has.
 */

export interface CountedBars {
  /** Every bar from the first that was tapped. */
  bars: LineUpPoint[];
  /** Where the beats stop being clear, so the count may be off from there on. */
  unsure: number[];
}

export const MIN_TAPS_TO_COUNT = 2;

// A beat this much of one away from where it should be is another one.
const MAX_OFF = 0.25;
// Further off than this is odd, as a band doesn't change speed that quickly.
const ODD = 0.1;
// A tap further than this from a beat was right, and the beat is wrong.
const MAX_TAP_MISS = 0.08;
const RECENT_BEATS = 8;

export const MIN_BEATS_TO_COUNT = RECENT_BEATS;

// This many odd beats out of the last few is more than a slip.
const MAX_ODD = 3;
// The beats found can be twice as fast as written, or half as fast.
const SCALES = [0.5, 1, 2];

/** How many beats, as they are felt, there are before each bar and in all. */
export function beatsBefore({
  barTicks,
  endTick,
  resolution,
  timeSignatures,
}: WrittenMusic): number[] {
  const ends = [...barTicks.slice(1), endTick];

  return barTicks.reduce(
    (totals, tick, bar) => {
      const { numerator, denominator } = timeSignatures
        .filter((signature) => signature.tick <= tick)
        .pop() ?? { numerator: 4, denominator: 4 };
      const isCompound =
        denominator >= 8 && numerator > 3 && numerator % 3 === 0;
      const beatTicks = isCompound
        ? (resolution * 12) / denominator
        : resolution;

      return [...totals, totals[bar] + (ends[bar] - tick) / beatTicks];
    },
    [0],
  );
}

const nearest = (beats: number[], seconds: number) =>
  beats.reduce((best, beat) =>
    Math.abs(beat - seconds) < Math.abs(best - seconds) ? beat : best,
  );

/** Beats from one on, filling in those that were missed. */
function follow(beats: number[], start: number, period: number, until: number) {
  const recent = [period];
  const followed = [start];
  const isOdd = [false];

  while (followed[followed.length - 1] < until) {
    const last = followed[followed.length - 1];
    const step = median(recent);
    const expected = last + step;
    const beat = nearest(beats, expected);
    const off = Math.abs(beat - expected) / step;

    if (off < MAX_OFF) {
      followed.push(beat);
      recent.push(beat - last);

      if (recent.length > RECENT_BEATS) {
        recent.shift();
      }
    } else {
      followed.push(expected);
    }

    isOdd.push(off > ODD);
  }

  return { followed, isOdd };
}

export function countBars(
  beats: number[],
  taps: LineUpPoint[],
  written: WrittenMusic,
): CountedBars | undefined {
  if (taps.length < MIN_TAPS_TO_COUNT || beats.length < MIN_BEATS_TO_COUNT) {
    return undefined;
  }

  const totals = beatsBefore(written);
  const barCount = written.barTicks.length;
  const periodAt = (seconds: number) => {
    const from = beats.findIndex((beat) => beat >= seconds - 0.1);
    const near = beats.slice(
      Math.max(0, Math.min(from, beats.length - RECENT_BEATS - 1)),
    );

    return median(
      near.slice(1, RECENT_BEATS + 1).map((beat, index) => beat - near[index]),
    );
  };
  // A tap is only as good as the player, so the beat it was for is better.
  const anchors = taps.map(({ bar, seconds }) => {
    const beat = nearest(beats, seconds);

    return {
      bar,
      seconds: Math.abs(beat - seconds) < MAX_TAP_MISS ? beat : seconds,
    };
  });
  const scaleOf = (index: number) => {
    const from = anchors[index];
    const to = anchors[index + 1];
    const found = (to.seconds - from.seconds) / periodAt(from.seconds);
    const ratio = found / (totals[to.bar] - totals[from.bar]);

    return SCALES.reduce((best, scale) =>
      Math.abs(Math.log(scale / ratio)) < Math.abs(Math.log(best / ratio))
        ? scale
        : best,
    );
  };
  const scale = median(anchors.slice(1).map((_, index) => scaleOf(index)));
  const unsure: number[] = [];
  const bars = anchors.flatMap((anchor, index): LineUpPoint[] => {
    const next = anchors[index + 1];
    const end = next?.bar ?? barCount;
    const beatOf = (bar: number) => (totals[bar] - totals[anchor.bar]) * scale;

    // Tapped one after the other, so there is nothing to count.
    if (end - anchor.bar <= 1) {
      return [anchor];
    }

    const { followed, isOdd } = follow(
      beats,
      anchor.seconds,
      periodAt(anchor.seconds),
      next?.seconds ?? beats[beats.length - 1],
    );
    const lastBeat = followed.length - 1;
    const lastStep =
      lastBeat > 0 ? followed[lastBeat] - followed[lastBeat - 1] : 0;
    const secondsAt = (beat: number) => {
      const whole = Math.min(Math.floor(beat), lastBeat);
      const step = followed[whole + 1]
        ? followed[whole + 1] - followed[whole]
        : lastStep;

      return followed[whole] + (beat - whole) * step;
    };
    // What is left over by the next tap is shared out.
    const excess = next
      ? (next.seconds - secondsAt(beatOf(end))) / beatOf(end)
      : 0;
    let wasOdd = false;

    return Array.from({ length: end - anchor.bar }, (_, count) => {
      const bar = anchor.bar + count;
      const upTo = Math.ceil(beatOf(bar + 1));
      const odd = isOdd
        .slice(Math.max(0, upTo - RECENT_BEATS), upTo)
        .filter(Boolean).length;

      if (odd >= MAX_ODD && !wasOdd && !next) {
        unsure.push(bar);
      }

      wasOdd = odd >= MAX_ODD;

      return { bar, seconds: secondsAt(beatOf(bar)) + excess * beatOf(bar) };
    });
  });

  return { bars, unsure };
}
