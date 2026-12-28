import { describe, expect, it, vi } from 'vitest';
import { MAX_HITS_PER_ELEMENT } from './constants';
import { TimingFeedback } from './timing-feedback';

describe('TimingFeedback', () => {
  it('reports the typical offset and spread of each drum', () => {
    const timing = new TimingFeedback();

    [20, 30, 40].forEach((ms) => timing.record('kick', ms));
    timing.record('snare', -10);

    expect(timing.getSummary()).toEqual({
      elements: [
        {
          element: 'kick',
          hits: 3,
          offsetMs: 30,
          lastOffsetMs: 40,
          spreadMs: 10,
        },
        {
          element: 'snare',
          hits: 1,
          offsetMs: -10,
          lastOffsetMs: -10,
          spreadMs: 0,
        },
      ],
      hits: 4,
      rawOffsetMs: 25,
    });
  });

  it('is not swung by one stray hit', () => {
    const timing = new TimingFeedback();

    [5, 5, 5, 5, 95].forEach((ms) => timing.record('kick', ms));

    expect(timing.getSummary().elements[0].offsetMs).toBe(5);
  });

  it('forgets old hits so it follows recent playing', () => {
    const timing = new TimingFeedback();

    for (let i = 0; i < MAX_HITS_PER_ELEMENT; i += 1) {
      timing.record('kick', 80);
    }

    for (let i = 0; i < MAX_HITS_PER_ELEMENT; i += 1) {
      timing.record('kick', 0);
    }

    expect(timing.getSummary().elements[0]).toMatchObject({
      hits: MAX_HITS_PER_ELEMENT,
      offsetMs: 0,
    });
  });

  it('shifts each drum by the calibration but keeps the raw offset', () => {
    const timing = new TimingFeedback();

    timing.record('kick', 50);
    timing.setCalibration(20);

    expect(timing.getSummary().elements[0].offsetMs).toBe(30);
    expect(timing.getSummary().rawOffsetMs).toBe(50);
  });

  it('notifies on changes only, and keeps a stable summary between them', () => {
    const timing = new TimingFeedback();
    const listener = vi.fn();

    timing.subscribe(listener);
    timing.clear();
    timing.setCalibration(0);
    expect(listener).not.toHaveBeenCalled();

    timing.record('kick', 1);
    expect(timing.getSummary()).toBe(timing.getSummary());
    timing.clear();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(timing.getSummary().hits).toBe(0);
  });

  describe('run result', () => {
    it('is empty until something is hit', () => {
      expect(new TimingFeedback().getRunResult()).toBeUndefined();
    });

    it('awards points by distance from the beat', () => {
      const timing = new TimingFeedback();

      [30, -31, 60, -61].forEach((ms) => timing.record('kick', ms));

      expect(timing.getRunResult()?.score).toBeCloseTo(
        (1 + 0.6 + 0.6 + 0.25) / 4,
      );
    });

    it('scores after calibration', () => {
      const timing = new TimingFeedback();

      timing.record('kick', 70);
      timing.setCalibration(50);

      expect(timing.getRunResult()).toEqual({
        score: 1,
        elements: [{ element: 'kick', hits: 1, offsetMs: 20 }],
      });
    });

    it('covers every hit, not only recent ones', () => {
      const timing = new TimingFeedback();

      for (let i = 0; i < MAX_HITS_PER_ELEMENT * 2; i += 1) {
        timing.record('kick', 0, i);
      }

      expect(timing.getRunResult()?.elements[0].hits).toBe(
        MAX_HITS_PER_ELEMENT * 2,
      );
    });

    it('keeps the run up to where playback resumes', () => {
      const timing = new TimingFeedback();

      [0, 480, 960].forEach((tick) => timing.record('kick', 0, tick));
      timing.rewindTo(480);

      expect(timing.getRunResult()?.elements[0].hits).toBe(1);
      expect(timing.getSummary().hits).toBe(0);

      timing.rewindTo(0);
      expect(timing.getRunResult()).toBeUndefined();
    });
  });
});
