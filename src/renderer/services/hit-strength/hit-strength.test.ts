import { describe, expect, it } from 'vitest';
import { exerciseStrokes } from '../../../exercises';
import { compareHands } from './compare-hands';
import { Hit, HitStrength } from './hit-strength';

const strike = (tick: number, value: number, extra = {}) => ({
  tick,
  element: 'snare',
  value,
  counts: true,
  isExtra: false,
  ...extra,
});

describe('HitStrength', () => {
  it('keeps how hard each note was hit last', () => {
    const strength = new HitStrength();

    strength.record(strike(0, 50, { counts: false }));
    expect(strength.get(0, 'snare')).toMatchObject({
      value: 50,
      counts: false,
      isOld: false,
    });
    strength.record(strike(0, 100));
    expect(strength.get(0, 'snare')).toMatchObject({
      value: 100,
      counts: true,
    });
    expect(strength.get(0, 'kick')).toBeUndefined();
    expect(strength.recentHits).toHaveLength(1);
  });

  it('goes by the harder stroke of a flam, whichever was heard first', () => {
    const strength = new HitStrength();

    strength.record(strike(0, 30));
    strength.record(strike(0, 90, { isExtra: true }));
    strength.record(strike(480, 90));
    strength.record(strike(480, 30, { isExtra: true }));

    expect(strength.recentHits.map(({ value }) => value)).toEqual([90, 90]);
  });

  it('fades the last time round, then forgets what was missed', () => {
    const strength = new HitStrength();

    strength.record(strike(0, 80));
    strength.record(strike(480, 90));
    strength.startRound();
    strength.record(strike(0, 70));
    expect(strength.get(0, 'snare')).toMatchObject({ value: 70, isOld: false });
    expect(strength.get(480, 'snare')).toMatchObject({ isOld: true });

    strength.startRound();
    expect(strength.get(0, 'snare')).toMatchObject({ isOld: true });
    expect(strength.get(480, 'snare')).toBeUndefined();
    expect(strength.recentHits).toHaveLength(3);
  });

  it('keeps the bars when playback moves before anything new is hit', () => {
    const strength = new HitStrength();

    strength.record(strike(0, 80));
    strength.rewind();
    strength.rewind();
    expect(strength.get(0, 'snare')).toMatchObject({ isOld: true });
    strength.clear();
    expect(strength.get(0, 'snare')).toBeUndefined();
    expect(strength.recentHits).toEqual([]);
  });
});

describe('comparing hands', () => {
  const play = (
    snare: string,
    hands: string,
    valueOf: (index: number) => number,
  ) => {
    const strokes = exerciseStrokes([{ snare, hands }]);
    const hits = strokes.map(
      ({ tick, drum }, index): Hit => ({
        tick,
        element: drum,
        value: valueOf(index),
        counts: true,
      }),
    );

    return compareHands(hits, strokes);
  };
  const ALL = 'x'.repeat(16);

  it('says which is softer, or that they are even', () => {
    const singles = 'RL'.repeat(8);

    expect(play(ALL, singles, (i) => (i % 2 ? 80 : 100))).toEqual([
      'Left hand 20% softer than right',
    ]);
    expect(play(ALL, singles, (i) => (i % 2 ? 100 : 75))).toEqual([
      'Right hand 25% softer than left',
    ]);
    expect(play(ALL, singles, (i) => (i % 2 ? 97 : 100))).toEqual([
      'Both hands sound even',
    ]);
  });

  it('notices doubles that fade', () => {
    expect(play(ALL, 'RRLL'.repeat(4), (i) => (i % 2 ? 60 : 100))).toEqual([
      'Both hands sound even',
      'Second stroke of doubles 40% softer',
    ]);
  });

  it('compares accents only with accents', () => {
    expect(
      play('Xxxx'.repeat(4), 'RLRL'.repeat(4), (i) => (i % 4 ? 60 : 120)),
    ).toEqual(['Both hands sound even']);
  });

  it('says nothing after only a few hits', () => {
    expect(play('x-x-x-x---------', 'RLRLRLRLRLRLRLRL', () => 90)).toEqual([]);
    expect(compareHands([], [])).toEqual([]);
  });
});
