import { describe, expect, it } from 'vitest';
import { Hand, Stroke } from '../../../chart-parser/sticking';
import { strokesByHand } from './hand-strokes';
import { stickPose } from './stick-pose';

const stroke = (
  time: number,
  hand: Hand,
  graceNotes?: number,
  element = 'snare',
): Stroke => ({
  time,
  element,
  hand,
  isAccent: false,
  isGhost: false,
  graceNotes,
});
const times = (strokes: Stroke[]) =>
  strokes.map(({ time }) => Number(time.toFixed(3)));

describe('strokesByHand', () => {
  it('gives the small note of a flam to the other hand, just before', () => {
    const { left, right } = strokesByHand([
      stroke(1, 'right', 1),
      stroke(2, 'left', 1),
    ]);

    expect(times(left)).toEqual([0.965, 2]);
    expect(times(right)).toEqual([1, 1.965]);
  });

  it('plays both small notes of a drag', () => {
    expect(times(strokesByHand([stroke(1, 'right', 2)]).left)).toEqual([
      0.93, 0.965,
    ]);
  });

  it('leaves a hand that is playing something else alone', () => {
    const together = [stroke(1, 'left', 1), stroke(1, 'right', 0, 'hihat')];
    const before = [stroke(0.95, 'right', 0, 'hihat'), stroke(1, 'left', 1)];

    expect(times(strokesByHand(together).right)).toEqual([1]);
    expect(times(strokesByHand(before).right)).toEqual([0.95]);
  });

  it('lifts the other stick and brings it down on the same drum', () => {
    const { left } = strokesByHand([
      stroke(0, 'left'),
      stroke(1, 'right', 1, 'tom3'),
    ]);
    const tip = (time: number) => stickPose(left, 'left', time).tip;

    expect(tip(0.965).x).toBeGreaterThan(tip(0).x + 100);
    expect(tip(0.8).y).toBeLessThan(tip(0.965).y - 20);
  });
});
