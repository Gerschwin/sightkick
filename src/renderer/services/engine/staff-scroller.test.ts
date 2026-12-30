import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stave } from 'vexflow';
import { Measure, ParsedChart, RenderData } from '../../../chart-parser/types';
import { DISPLAY_LEAD_SECONDS, StaffScroller } from './staff-scroller';
import { installAnimations } from '../../../__tests__/fake-animation';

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

let animations: ReturnType<typeof installAnimations>;

beforeEach(() => {
  vi.useFakeTimers();
  animations = installAnimations();
});

afterEach(() => {
  animations.uninstall();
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

  it('hands the movement to an animation of the whole song while playing', () => {
    const { scroller } = setup(3);

    scroller.follow(1);
    scroller.setRate(0.5);

    const [animation] = animations.running();

    // At half speed, the same delay on screen covers half as much music.
    expect(animation.currentTime).toBeCloseTo(
      1000 + DISPLAY_LEAD_SECONDS * 500,
    );
    expect(animation.playbackRate).toBe(0.5);
    expect(animation.keyframes).toEqual([
      { offset: 0, transform: 'translate3d(0px, 0, 0)' },
      {
        offset: expect.closeTo(2 / 604, 10),
        transform: 'translate3d(-1000px, 0, 0)',
      },
      {
        offset: expect.closeTo(4 / 604, 10),
        transform: 'translate3d(-2000px, 0, 0)',
      },
      { offset: 1, transform: 'translate3d(-2000px, 0, 0)' },
    ]);
    // With an end delay, the browser would run it on the busy main thread.
    expect(animation.timing).not.toHaveProperty('endDelay');
  });

  it.each([100, -100])('moves at once when shifted by %s ms', (ms) => {
    const { scroller } = setup();

    scroller.follow(3);
    scroller.setRate(1);

    const [animation] = animations.running();
    const before = Number(animation.currentTime);

    scroller.setOffset(ms / 1000);
    expect(Number(animation.currentTime) - before).toBeCloseTo(ms);

    // The new position is kept, not corrected away.
    scroller.follow(3);
    expect(Number(animation.currentTime) - before).toBeCloseTo(ms);
  });

  it('stays exactly where it was when playback stops', () => {
    const { scroller, position } = setup();

    scroller.follow(1);
    scroller.setRate(1);
    vi.advanceTimersByTime(500);
    scroller.setRate(0);

    expect(animations.running()).toHaveLength(0);
    expect(position()).toBeCloseTo(750 + DISPLAY_LEAD_SECONDS * 500);
  });

  it('jumps with the music when a loop restarts', () => {
    const { scroller } = setup();

    scroller.follow(6);
    scroller.setRate(1);
    scroller.follow(2);

    expect(animations.running()[0].currentTime).toBeCloseTo(
      2000 + DISPLAY_LEAD_SECONDS * 1000,
    );
  });

  it('settles on audio that has slipped without a visible lurch', () => {
    const { scroller } = setup();
    // Two or three buffers, as when the audio system slips.
    const slip = 0.05;

    scroller.follow(0);
    scroller.setRate(1);

    const [animation] = animations.running();
    let previous = Number(animation.currentTime);

    for (let frame = 1; frame < 400; frame++) {
      vi.advanceTimersByTime(16);

      const step = Number(animation.currentTime) - previous;

      expect(Math.abs(step - 16)).toBeLessThan(16 * 0.03);
      previous = Number(animation.currentTime);
      scroller.follow((frame * 16) / 1000 - slip);
    }

    expect(previous / 1000).toBeCloseTo(
      (399 * 16) / 1000 - slip + DISPLAY_LEAD_SECONDS,
      2,
    );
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
