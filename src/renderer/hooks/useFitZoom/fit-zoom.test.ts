import { describe, expect, it } from 'vitest';
import { RenderData } from '../../../chart-parser/types';
import { averageBarWidth, fitZoom, maxZoomSetting } from './fit-zoom';

const ROOMY = {
  available: { width: 1800, height: 900 },
  natural: { width: 750, height: 600 },
  barWidth: 400,
  playhead: 0.3,
};
// Room for more than it should grow to by itself.
const VAST = {
  ...ROOMY,
  natural: { width: 750, height: 450 },
  barWidth: 300,
};

describe('fitZoom', () => {
  it('fills the height of the window', () => {
    expect(
      fitZoom({ ...ROOMY, available: { width: 1800, height: 660 } }).fit,
    ).toBeCloseTo(1.1);
    expect(
      fitZoom({ ...ROOMY, available: { width: 1800, height: 480 } }).fit,
    ).toBeCloseTo(0.8);
  });

  it('stops growing before the movement looks jerky', () => {
    expect(fitZoom(VAST).fit).toBe(1.65);
  });

  it('stays small enough to see two bars ahead', () => {
    const zoom = fitZoom({ ...ROOMY, barWidth: 600 }).fit;

    expect(zoom).toBeCloseTo(1.05);
    expect((1800 * 0.7) / zoom).toBeCloseTo(1200);
  });

  it('does not shrink the staff just because its bars are long', () => {
    expect(fitZoom({ ...ROOMY, barWidth: 2000 }).fit).toBe(1);
  });

  it('keeps the kit and dial inside a narrow window', () => {
    expect(
      fitZoom({ ...ROOMY, available: { width: 600, height: 900 } }).fit,
    ).toBeCloseTo(0.8);
  });

  it('fits the whole of a sheet that stays put', () => {
    expect(fitZoom({ ...ROOMY, stillWidth: 1500 }).fit).toBeCloseTo(1.2);
    expect(fitZoom({ ...ROOMY, stillWidth: 2400 }).fit).toBeCloseTo(0.75);
    expect(
      fitZoom({
        ...ROOMY,
        natural: { width: 0, height: 300 },
        stillWidth: 500,
      }).fit,
    ).toBe(1.6);
  });

  it('stays within sensible sizes, and leaves an unmeasured page alone', () => {
    expect(
      fitZoom({ ...ROOMY, barWidth: 0, natural: { width: 0, height: 100 } })
        .fit,
    ).toBe(1.65);
    expect(
      fitZoom({ ...ROOMY, available: { width: 1800, height: 100 } }).fit,
    ).toBe(0.5);
    expect(fitZoom({ ...ROOMY, natural: { width: 0, height: 0 } }).fit).toBe(1);
  });
});

describe('the most it can be zoomed', () => {
  it('is the fitted size when that already fills the window', () => {
    const zoom = fitZoom({
      ...ROOMY,
      available: { width: 1800, height: 660 },
    });

    expect(zoom.max).toBeCloseTo(zoom.fit);
    expect(maxZoomSetting(zoom)).toBe(1);
  });

  it('leaves room to grow when the window did not limit it', () => {
    expect(maxZoomSetting(fitZoom(VAST))).toBe(1.2);

    const zoom = fitZoom({ ...ROOMY, barWidth: 2000 });

    expect(zoom.fit).toBe(1);
    expect(zoom.max).toBeCloseTo(1.5);
    expect(maxZoomSetting(zoom)).toBe(1.5);
  });

  it('counts the width of the kit and dial', () => {
    expect(
      fitZoom({
        ...ROOMY,
        barWidth: 2000,
        available: { width: 900, height: 900 },
      }).max,
    ).toBeCloseTo(1.2);
  });
});

describe('averageBarWidth', () => {
  it('averages over the song, and is 0 without a scrolling staff', () => {
    const bar = (...xs: number[]) =>
      ({
        strip: { anchors: xs.map((x) => ({ tick: 0, x })) },
      }) as unknown as RenderData;

    expect(averageBarWidth([bar(50, 200), bar(450, 850)])).toBe(400);
    expect(averageBarWidth([{} as RenderData])).toBe(0);
    expect(averageBarWidth([])).toBe(0);
  });
});
