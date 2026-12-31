import { describe, expect, it } from 'vitest';
import { RenderData } from '../../../chart-parser/types';
import { averageBarWidth, fitZoom, maxZoomSetting } from './fit-zoom';

const ROOMY = {
  available: { width: 1800, height: 900 },
  natural: { width: 750, height: 600 },
  barWidth: 400,
  playhead: 0.3,
};

describe('fitZoom', () => {
  it('fills the height of the window', () => {
    expect(fitZoom(ROOMY).fit).toBeCloseTo(1.5);
    expect(
      fitZoom({ ...ROOMY, available: { width: 1800, height: 480 } }).fit,
    ).toBeCloseTo(0.8);
  });

  it('stays small enough to see two bars ahead', () => {
    const zoom = fitZoom({ ...ROOMY, barWidth: 500 }).fit;

    expect(zoom).toBeCloseTo(1.26);
    expect((1800 * 0.7) / zoom).toBeCloseTo(1000);
  });

  it('does not shrink the staff just because its bars are long', () => {
    expect(fitZoom({ ...ROOMY, barWidth: 2000 }).fit).toBe(1);
  });

  it('keeps the kit and dial inside a narrow window', () => {
    expect(
      fitZoom({ ...ROOMY, available: { width: 600, height: 900 } }).fit,
    ).toBeCloseTo(0.8);
  });

  it('stays within sensible sizes, and leaves an unmeasured page alone', () => {
    expect(fitZoom({ ...ROOMY, natural: { width: 0, height: 100 } }).fit).toBe(
      1.575,
    );
    expect(
      fitZoom({ ...ROOMY, barWidth: 0, natural: { width: 0, height: 100 } })
        .fit,
    ).toBe(2);
    expect(
      fitZoom({ ...ROOMY, available: { width: 1800, height: 100 } }).fit,
    ).toBe(0.5);
    expect(fitZoom({ ...ROOMY, natural: { width: 0, height: 0 } }).fit).toBe(1);
  });
});

describe('the most it can be zoomed', () => {
  it('is the fitted size when that already fills the window', () => {
    const zoom = fitZoom(ROOMY);

    expect(zoom.max).toBeCloseTo(zoom.fit);
    expect(maxZoomSetting(zoom)).toBe(1);
  });

  it('leaves room to grow when only the bars ahead held it back', () => {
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
