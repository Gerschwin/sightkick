import { describe, expect, it } from 'vitest';
import { Stroke } from '../../../chart-parser/sticking';
import { PIECE_BY_ELEMENT } from './constants';
import { stickPose } from './stick-pose';

function stroke(time: number, element: string): Stroke {
  return { time, element, hand: 'right', isAccent: false, isGhost: false };
}

const STROKES = [stroke(1, 'hihat'), stroke(1.25, 'hihat'), stroke(3, 'ride')];

function distance(time: number, element: string): number {
  const piece = PIECE_BY_ELEMENT.get(element)!;
  const { tip } = stickPose(STROKES, 'right', time);

  return Math.hypot(tip.x - piece.x, tip.y - piece.y);
}

describe('stickPose', () => {
  it('lands on each drum exactly on its beat', () => {
    expect(distance(1, 'hihat')).toBeLessThan(13);
    expect(distance(1.25, 'hihat')).toBeLessThan(13);
    expect(distance(3, 'ride')).toBeLessThan(13);
  });

  it('lifts between strokes on the same drum', () => {
    const struck = stickPose(STROKES, 'right', 1).tip.y;

    expect(stickPose(STROKES, 'right', 1.125).tip.y).toBeLessThan(struck - 10);
  });

  it('waits where it was until it is time to move on', () => {
    expect(distance(2.5, 'hihat')).toBeLessThan(20);
    expect(distance(2.85, 'ride')).toBeLessThan(distance(2.7, 'ride'));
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
