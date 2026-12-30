import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stave } from 'vexflow';
import { Measure, ParsedChart, RenderData } from '../../../chart-parser/types';
import { StaffScroller } from './staff-scroller';

const CHART = {
  resolution: 480,
  tempos: [{ tick: 0, beatsPerMinute: 120, msTime: 0 }],
} as unknown as ParsedChart;
const BAR_TICKS = 1920;
const BAR_WIDTH = 1000;

function bars(count: number): RenderData[] {
  return Array.from({ length: count }, (_, i) => ({
    measure: {
      startTick: i * BAR_TICKS,
      endTick: (i + 1) * BAR_TICKS,
    } as Measure,
    stave: {
      getX: () => i * BAR_WIDTH,
      getWidth: () => BAR_WIDTH,
    } as unknown as Stave,
    renderedNotes: [],
    yOffset: 0,
    strip: {
      element: document.createElement('div'),
      anchors: [{ tick: i * BAR_TICKS, x: i * BAR_WIDTH }],
    },
  }));
}

function setup(count = 20) {
  const track = document.createElement('div');
  const music = bars(count);
  const scroller = new StaffScroller();

  scroller.setMusic(CHART, music);
  scroller.setTrack(track);

  return {
    scroller,
    music,
    position: () =>
      -Number(/translate3d\((-?[\d.]+)px/.exec(track.style.transform)?.[1]),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('StaffScroller', () => {
  it('centres the exact position while stopped', () => {
    const { scroller, position } = setup();

    // A bar lasts 2 seconds at 120 bpm.
    scroller.follow(3);

    expect(position()).toBeCloseTo(1500);
  });

  it('waits at the first note, and stops at the last', () => {
    const { scroller, position } = setup(3);

    scroller.follow(-5);
    expect(position()).toBeCloseTo(0);

    scroller.follow(100);
    expect(position()).toBeCloseTo(2000);
  });

  it('keeps moving between updates of the audio clock while playing', async () => {
    const { scroller, position } = setup();

    scroller.follow(0);
    scroller.setRate(1);
    await vi.advanceTimersByTimeAsync(20);

    const before = position();

    await vi.advanceTimersByTimeAsync(20);

    expect(position()).toBeGreaterThan(before);
    scroller.dispose();
  });

  it('draws only the measures near the screen', () => {
    const { scroller, music } = setup(40);
    const shown = () =>
      music.flatMap(({ strip }, i) =>
        strip?.element.style.display === 'none' ? [] : [i],
      );

    scroller.follow(0);
    expect(shown()).toContain(0);
    expect(shown()).not.toContain(20);

    scroller.follow(40);
    expect(shown()).toContain(20);
    expect(shown()).not.toContain(0);
  });

  it('can look around while stopped, then returns on the next move', () => {
    const { scroller, position } = setup();

    scroller.follow(2);
    scroller.pan(700);
    expect(position()).toBeCloseTo(1700);

    scroller.follow(2);
    expect(position()).toBeCloseTo(1700);

    scroller.panToMeasure(5);
    expect(position()).toBeCloseTo(5000);

    scroller.pan(-99999);
    expect(position()).toBeCloseTo(0);

    scroller.follow(2.2);
    expect(position()).toBeCloseTo(1100);
  });

  it('ignores looking around while playing', () => {
    const { scroller, position } = setup();

    scroller.follow(2);
    scroller.setRate(1);
    scroller.pan(700);

    expect(position()).toBeCloseTo(1000);
    scroller.dispose();
  });
});
