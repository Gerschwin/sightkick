import { MidiEvent, writeMidi } from 'midi-file';
import { describe, expect, it } from 'vitest';
import { buildSticking, readHandHints, readHatOpenings } from './sticking';
import { Measure, Note, ParsedChart } from './types';

const CHART = {
  resolution: 480,
  tempos: [{ tick: 0, beatsPerMinute: 120, msTime: 0 }],
} as unknown as ParsedChart;

function hit(tick: number, ...notes: string[]): Note {
  return { tick, notes, duration: '8', dots: 0, isRest: false };
}

function play(notes: Note[], hints: ReturnType<typeof readHandHints> = []) {
  return buildSticking([{ notes } as Measure], CHART, hints);
}

function hands(notes: Note[], hints?: ReturnType<typeof readHandHints>) {
  return play(notes, hints).strokes.map(
    ({ element, hand }) => `${element}:${hand ?? '-'}`,
  );
}

function midi(
  track: string,
  notes: [tick: number, note: number, velocity?: number][],
) {
  let last = 0;
  const events: MidiEvent[] = [
    { deltaTime: 0, type: 'trackName', text: track, meta: true },
    ...notes.map(([tick, noteNumber, velocity = 100]): MidiEvent => {
      const deltaTime = tick - last;

      last = tick;

      return {
        deltaTime,
        type: 'noteOn',
        channel: 0,
        noteNumber,
        velocity,
      };
    }),
    { deltaTime: 0, type: 'endOfTrack', meta: true },
  ];

  return new Uint8Array(
    writeMidi({
      header: { format: 1, numTracks: 1, ticksPerBeat: 480 },
      tracks: [events],
    }),
  );
}

describe('readHandHints', () => {
  it('reads the hands from the animated drummer', () => {
    const file = midi('PART DRUMS', [
      [0, 31],
      [0, 24],
      [240, 26],
      [480, 96],
    ]);

    expect(readHandHints(file)).toEqual([
      { tick: 0, element: 'hihat', hand: 'right' },
      { tick: 240, element: 'snare', hand: 'left' },
    ]);
  });

  it('ignores other instruments and files it cannot read', () => {
    expect(readHandHints(midi('PART GUITAR', [[0, 31]]))).toEqual([]);
    expect(readHandHints(new Uint8Array([1, 2, 3]))).toEqual([]);
  });
});

describe('readHatOpenings', () => {
  const file = midi('PART DRUMS', [
    [240, 25],
    [240, 31],
    [480, 25, 0],
    [960, 25],
    [960, 25, 0],
    [1200, 25],
    [1440, 25, 0],
  ]);

  it('reads when the foot is off the pedal', () => {
    expect(readHatOpenings(file)).toEqual([
      { start: 240, end: 480 },
      { start: 1200, end: 1440 },
    ]);
    expect(readHatOpenings(new Uint8Array([1, 2, 3]))).toEqual([]);
  });

  it('is kept in seconds, and left out of charts that never say', () => {
    const notes = [hit(0, 'c/5')];

    expect(
      buildSticking(
        [{ notes } as Measure],
        CHART,
        [],
        [{ start: 480, end: 960 }],
      ).hatOpenings,
    ).toEqual([{ start: expect.closeTo(0.5), end: expect.closeTo(1) }]);
    expect(play(notes)).not.toHaveProperty('hatOpenings');
  });
});

describe('buildSticking', () => {
  it('follows the hands in the chart, even if unusual', () => {
    const { strokes, isGuess } = play(
      [hit(0, 'g/5/x2', 'c/5'), hit(480, 'c/5')],
      [
        { tick: 0, element: 'hihat', hand: 'left' },
        { tick: 0, element: 'snare', hand: 'right' },
        { tick: 482, element: 'snare', hand: 'right' },
      ],
    );

    expect(isGuess).toBe(false);
    expect(strokes.map(({ hand }) => hand)).toEqual(['left', 'right', 'right']);
    expect(strokes[2].time).toBeCloseTo(0.5);
  });

  it('uses the hand even when the drummer is animated on another drum', () => {
    expect(
      hands(
        [hit(0, 'f/5/x2', 'c/5')],
        [
          { tick: 0, element: 'crash', hand: 'right' },
          { tick: 0, element: 'snare', hand: 'left' },
        ],
      ),
    ).toEqual(['ride:right', 'snare:left']);
  });

  it('keeps hands uncrossed when the drummer is one tom along', () => {
    const notes = [hit(0, 'e/5', 'd/5')];
    const played = (...animations: number[]) =>
      hands(
        notes,
        readHandHints(
          midi(
            'PART DRUMS',
            animations.map((note) => [0, note]),
          ),
        ),
      ).sort();

    expect(played(48, 51)).toEqual(['tom1:left', 'tom2:right']);
    expect(played(47, 48)).toEqual(['tom1:right', 'tom2:left']);
  });

  it('tells two crashes apart, but only in charts that use both', () => {
    const notes = [0, 480, 960].map((tick) => hit(tick, 'a/5/x2'));
    const crashes = (...animations: number[]) => {
      const { strokes, hasTwoCrashes } = play(
        notes,
        readHandHints(
          midi(
            'PART DRUMS',
            animations.map((note, index) => [index * 480, note]),
          ),
        ),
      );

      return {
        hasTwoCrashes,
        second: strokes.map(({ isSecondCrash }) => !!isSecondCrash),
      };
    };

    expect(crashes(36, 38, 44)).toEqual({
      hasTwoCrashes: true,
      second: [false, true, true],
    });
    expect(crashes(38, 38, 39)).toEqual({
      hasTwoCrashes: false,
      second: [false, false, false],
    });
  });

  it('guesses, and says so, when the chart has no hands', () => {
    const { isGuess } = play([hit(0, 'c/5')]);

    expect(isGuess).toBe(true);
    expect(hands([hit(0, 'g/5/x2', 'c/5', 'f/4')])).toEqual([
      'hihat:right',
      'snare:left',
      'kick:-',
    ]);
  });

  it('guesses alternate hands for fast notes', () => {
    const roll = [0, 60, 120, 180].map((tick) => hit(tick, 'c/5'));

    expect(hands(roll)).toEqual([
      'snare:left',
      'snare:right',
      'snare:left',
      'snare:right',
    ]);
  });

  it('counts the small notes of a flam or drag, by drum', () => {
    const { strokes } = play([
      { ...hit(0, 'c/5', 'g/5/x2'), graceNotes: [['c/5']] },
      { ...hit(480, 'c/5'), graceNotes: [['c/5'], ['c/5']] },
      hit(960, 'c/5'),
    ]);

    expect(
      strokes.map(({ element, graceNotes }) => [element, graceNotes]),
    ).toEqual([
      ['snare', 1],
      ['hihat', undefined],
      ['snare', 2],
      ['snare', undefined],
    ]);
  });

  it('marks accents and ghost notes, and skips rests', () => {
    const { strokes } = play([
      { ...hit(0, 'c/5'), accents: ['c/5'] },
      { ...hit(240, 'c/5'), ghosts: ['c/5'] },
      { ...hit(480, 'b/4'), isRest: true },
    ]);

    expect(strokes.map(({ isAccent, isGhost }) => [isAccent, isGhost])).toEqual(
      [
        [true, false],
        [false, true],
      ],
    );
  });
});
