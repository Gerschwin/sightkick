import { minBy } from 'es-toolkit';
import { LineUpPoint } from '../types';
import { WrittenMusic } from './types';

/**
 * Lines music from a notation program up with a recording, from taps on the
 * first beat of each bar. Nobody taps perfectly, so the taps are evened out: to
 * one speed if that fits them, or else to one that changes as they do.
 */

export const MIN_TAPS = 4;

// Less of a bar than this after the last tap is a slip.
const SLIP = 0.4;
// How many of the last taps the speed is worked out from while tapping.
const RECENT_TAPS = 6;
// How many taps around a bar to go by where the speed changes. More evens out
// the tapping better, but is slower to follow.
const NEARBY_TAPS = [5, 7, 9];
const STEADIEST = 9;
// One bad tap says nothing about how well the others are followed.
const WORST_MISS = 0.1;
const BARS_BETWEEN_POINTS = 2;
// Fewer taps can't tell a change of speed from uneven tapping.
const MIN_TAPS_TO_DRIFT = 12;
// How far from a steady speed the music has to go before it is followed: this
// many seconds, and this much of how uneven the tapping is.
const MIN_DRIFT = 0.01;
const DRIFT_TO_UNEVENNESS = 0.6;

interface Point {
  x: number;
  y: number;
}

export interface LineUp {
  points: LineUpPoint[];
  isSteady: boolean;
}

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
const rms = (values: number[]) =>
  Math.sqrt(mean(values.map((value) => value * value)));

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;

  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** A line through the points that takes no notice of a few bad ones. */
function fitLine(points: Point[]): (x: number) => number {
  const slope = median(
    points.flatMap((a, index) =>
      points.slice(index + 1).map((b) => (b.y - a.y) / (b.x - a.x)),
    ),
  );
  const offset = median(points.map(({ x, y }) => y - slope * x));

  return (x) => offset + slope * x;
}

/** Seconds from the start, at the speeds that are written in the music. */
function writtenSeconds({ tempos, resolution }: WrittenMusic, tick: number) {
  return tempos.reduce((seconds, { tick: start, bpm }, index) => {
    const end = Math.min(tick, tempos[index + 1]?.tick ?? tick);

    return seconds + (Math.max(0, end - start) * 60) / bpm / resolution;
  }, 0);
}

/** When each bar would start, and the last one end, as it is written. */
export function writtenBarSeconds(written: WrittenMusic): number[] {
  return [...written.barTicks, written.endTick].map((tick) =>
    writtenSeconds(written, tick),
  );
}

/**
 * Adds a tap to the ones so far, as the bar that it is most likely for. One may
 * have been missed, and the written speed may be well off.
 */
export function addTap(
  taps: LineUpPoint[],
  seconds: number,
  firstBar: number,
  barSeconds: number[],
): LineUpPoint[] {
  const last = taps[taps.length - 1];

  if (!last) {
    return [{ bar: firstBar, seconds }];
  }

  const recent = taps.slice(-RECENT_TAPS);
  const scale =
    recent.length > 1
      ? (last.seconds - recent[0].seconds) /
        (barSeconds[last.bar] - barSeconds[recent[0].bar])
      : undefined;
  const elapsed = seconds - last.seconds;
  let bar = last.bar + 1;

  if (scale !== undefined) {
    const expected = (to: number) =>
      (barSeconds[to] - barSeconds[last.bar]) * scale;

    if (elapsed < expected(bar) * SLIP) {
      return taps;
    }

    while (
      bar + 1 < barSeconds.length &&
      Math.abs(expected(bar + 1) - elapsed) < Math.abs(expected(bar) - elapsed)
    ) {
      bar += 1;
    }
  }

  // The last of these is the end of the music.
  return bar < barSeconds.length - 1 && elapsed > 0
    ? [...taps, { bar, seconds }]
    : taps;
}

export function fitTaps(
  taps: LineUpPoint[],
  barSeconds: number[],
): LineUp | undefined {
  if (taps.length < MIN_TAPS) {
    return undefined;
  }

  const points = taps.map(({ bar, seconds }) => ({
    bar,
    x: barSeconds[bar],
    y: seconds,
  }));
  const first = points[0].bar;
  const last = points[points.length - 1].bar;
  const near = (bar: number, count: number) =>
    [...points]
      .sort((a, b) => Math.abs(a.bar - bar) - Math.abs(b.bar - bar))
      .slice(0, count);
  const steady = fitLine(points);
  const missedBy = points.map(({ x, y }) => y - steady(x));
  const drift = points.map(({ bar }) =>
    mean(near(bar, STEADIEST).map(({ x, y }) => y - steady(x))),
  );
  const unevenness = rms(missedBy.map((value, index) => value - drift[index]));
  const isSteady =
    points.length < MIN_TAPS_TO_DRIFT ||
    rms(drift) < Math.max(MIN_DRIFT, unevenness * DRIFT_TO_UNEVENNESS);
  const at = (bar: number, line: (x: number) => number) => ({
    bar,
    seconds: line(barSeconds[bar]),
  });

  if (isSteady) {
    return { points: [at(first, steady), at(last, steady)], isSteady };
  }

  const bars = points
    .map(({ bar }) => bar)
    .filter(
      (bar, index, all) =>
        index === 0 ||
        index === all.length - 1 ||
        ((bar - first) % BARS_BETWEEN_POINTS === 0 &&
          last - bar >= BARS_BETWEEN_POINTS / 2),
    );
  // Whichever is best at telling where a tap is from the ones around it.
  const count = minBy(NEARBY_TAPS, (tapCount) =>
    mean(
      points.map((point) => {
        const others = near(point.bar, tapCount + 1).filter(
          (other) => other !== point,
        );

        return Math.min(
          WORST_MISS,
          Math.abs(point.y - fitLine(others)(point.x)),
        );
      }),
    ),
  )!;
  const followed = bars.map((bar) => at(bar, fitLine(near(bar, count))));

  return {
    points: followed.filter(
      ({ seconds }, index) =>
        index === 0 || seconds > followed[index - 1].seconds,
    ),
    isSteady,
  };
}

/** The music at the speeds of the recording, and when its first bar starts. */
export function applyLineUp(
  written: WrittenMusic,
  points: LineUpPoint[],
): { music: WrittenMusic; delaySeconds: number } | undefined {
  const known = points
    .filter(({ bar }) => bar < written.barTicks.length)
    .map(({ bar, seconds }) => ({
      tick: written.barTicks[bar],
      x: writtenSeconds(written, written.barTicks[bar]),
      y: seconds,
    }));

  if (known.length < 2) {
    return undefined;
  }

  const stretches = known.slice(1).map((to, index) => ({
    from: known[index],
    stretch: (to.y - known[index].y) / (to.x - known[index].x),
  }));
  const [{ from: start, stretch: startStretch }] = stretches;
  const delaySeconds = Math.max(0, start.y - start.x * startStretch);

  if (start.tick > 0) {
    // Just as fast as what comes after, unless there isn't the time for it.
    stretches.unshift({
      from: { tick: 0, x: 0, y: delaySeconds },
      stretch: (start.y - delaySeconds) / start.x,
    });
  }

  if (stretches.some(({ stretch }) => !(stretch > 0))) {
    return undefined;
  }

  const ticks = [
    ...new Set([
      0,
      ...stretches.map(({ from }) => from.tick),
      ...written.tempos.map(({ tick }) => tick),
    ]),
  ].sort((a, b) => a - b);
  const lastBefore = <T>(items: T[], isBefore: (item: T) => boolean) =>
    items.filter(isBefore).pop() ?? items[0];

  return {
    music: {
      ...written,
      tempos: ticks.map((tick) => ({
        tick,
        bpm:
          lastBefore(written.tempos, (tempo) => tempo.tick <= tick).bpm /
          lastBefore(stretches, ({ from }) => from.tick <= tick).stretch,
      })),
    },
    delaySeconds,
  };
}
