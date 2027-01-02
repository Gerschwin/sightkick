import { describe, expect, it } from 'vitest';
import { Stroke } from '../../../chart-parser/sticking';
import { hatOpenness, pedalPress, stickPose, strikePoint } from './stick-pose';

function stroke(time: number, element: string): Stroke {
  return { time, element, hand: 'right', isAccent: false, isGhost: false };
}

const STROKES = [stroke(1, 'hihat'), stroke(1.25, 'hihat'), stroke(3, 'ride')];

function distance(time: number, element: string): number {
  const point = strikePoint(element, 'right');
  const { tip } = stickPose(STROKES, 'right', time);

  return Math.hypot(tip.x - point.x, tip.y - point.y);
}

describe('stickPose', () => {
  it('lands on each drum exactly on its beat', () => {
    expect(distance(1, 'hihat')).toBeLessThan(0.01);
    expect(distance(1.25, 'hihat')).toBeLessThan(0.01);
    expect(distance(3, 'ride')).toBeLessThan(0.01);
  });

  it('lifts between strokes on the same drum', () => {
    const struck = stickPose(STROKES, 'right', 1).tip.y;

    expect(stickPose(STROKES, 'right', 1.125).tip.y).toBeLessThan(struck - 10);
  });

  it('turns about the hand, which stays by the drum', () => {
    const struck = stickPose(STROKES, 'right', 1);
    const raised = stickPose(STROKES, 'right', 1.125);

    expect(raised.grip).toEqual(struck.grip);
    expect(raised.tip).not.toEqual(struck.tip);
  });

  it('keeps the hand where it was until it is time to move on', () => {
    const grip = (time: number) => stickPose(STROKES, 'right', time).grip;

    expect(grip(2.5)).toEqual(grip(1.25));
    expect(grip(2.9).x).toBeGreaterThan(grip(1.25).x + 100);
  });

  it('lifts less for fast strokes and for ghost notes', () => {
    const height = (gap: number, isGhost = false) => {
      const strokes = [
        stroke(1, 'snare'),
        { ...stroke(1 + gap, 'snare'), isGhost },
      ];

      return (
        stickPose(strokes, 'right', 1).tip.y -
        stickPose(strokes, 'right', 1 + gap / 2).tip.y
      );
    };

    expect(height(0.1)).toBeLessThan(height(0.35) * 0.7);
    expect(height(0.35, true)).toBeLessThan(height(0.35) * 0.7);
  });

  it('fades a hand that has nothing to do for a while', () => {
    expect(stickPose(STROKES, 'right', 1).presence).toBe(1);
    expect(stickPose(STROKES, 'right', 9).presence).toBe(0);
  });

  it('moves without jumps', () => {
    let last = stickPose(STROKES, 'right', 0).tip;

    for (let time = 0; time < 4; time += 0.005) {
      const { tip } = stickPose(STROKES, 'right', time);

      expect(Math.hypot(tip.x - last.x, tip.y - last.y)).toBeLessThan(20);
      last = tip;
    }
  });

  it('rests when a hand has nothing to play', () => {
    expect(stickPose([], 'left', 5)).toEqual(stickPose([], 'left', 0));
  });
});

describe('pedalPress', () => {
  it('is down on the beat and up in between', () => {
    const kicks = [stroke(1, 'kick'), stroke(2, 'kick')];

    expect(pedalPress(kicks, 1)).toBe(1);
    expect(pedalPress(kicks, 1.5)).toBe(0);
    expect(pedalPress(kicks, 1.97)).toBeGreaterThan(0.3);
    expect(pedalPress([], 1)).toBe(0);
  });
});

describe('hatOpenness', () => {
  it('opens for as long as the chart says, and is shut by the end', () => {
    const openings = [{ start: 1, end: 1.25 }];

    expect(hatOpenness(openings, 0.9)).toBe(0);
    expect(hatOpenness(openings, 1.12)).toBe(1);
    expect(hatOpenness(openings, 1.25)).toBe(0);
    expect(hatOpenness(openings, 2)).toBe(0);
  });
});
