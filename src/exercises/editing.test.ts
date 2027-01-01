import { range } from 'es-toolkit';
import { describe, expect, it } from 'vitest';
import { parseChartFile } from 'scan-chart';
import { KEY_TO_ELEMENT } from '../chart-parser/constants';
import { ChartParser } from '../chart-parser/parser';
import { buildSticking } from '../chart-parser/sticking';
import {
  completeMeasures,
  exerciseChart,
  exerciseHandHints,
  exerciseHandLabels,
  exerciseStrokes,
} from './chart';
import {
  beatsOf,
  changeBeats,
  copyExercise,
  countLabel,
  DIVISIONS,
  emptyBar,
  evenBeats,
  handAt,
  isEmpty,
  isOwnExercise,
  marksFor,
  newExercise,
  nextMark,
  placesOf,
  setMark,
  slotsOf,
  swapHandAt,
  toExercise,
} from './editing';
import { EXERCISES } from './exercises';
import { EXERCISE_DRUMS, ExerciseBar, ExerciseDrum } from './types';

const put = (
  bar: ExerciseBar,
  ...marks: [drum: ExerciseDrum, slot: number, mark?: string][]
) =>
  marks.reduce(
    (result, [drum, slot, mark = 'x']) =>
      setMark(result, drum, slot, mark) ?? result,
    bar,
  );
const letters = (bar: ExerciseBar) =>
  range(slotsOf(bar)).flatMap((slot) => handAt(bar, slot)?.letter ?? []);

/** The same numbers every time, so that a failure can be repeated. */
function randomFrom(seed: number) {
  let state = seed;

  return (below: number) => {
    state = (state * 48271) % 2147483647;

    return state % below;
  };
}

describe('editing a bar', () => {
  it('goes round hit, accent, ghost note and nothing', () => {
    expect(nextMark('snare', '-')).toBe('x');
    expect(nextMark('snare', 'x')).toBe('X');
    expect(nextMark('snare', 'X')).toBe('g');
    expect(nextMark('snare', 'g')).toBe('-');
    expect(nextMark('snare', 'f')).toBe('-');
    expect(nextMark('kick', 'x')).toBe('-');
  });

  it('only offers what each drum can do', () => {
    expect(marksFor('kick')).toHaveLength(1);
    expect(marksFor('hihat').map(({ mark }) => mark)).toEqual(['x', 'X', 'g']);
    expect(marksFor('tom1')).toHaveLength(7);
  });

  it('refuses a third hand, but not the foot', () => {
    const two = put(emptyBar(), ['snare', 0], ['hihat', 0]);

    expect(setMark(two, 'tom1', 0, 'x')).toBeUndefined();
    expect(setMark(two, 'kick', 0, 'x')?.kick?.[0]).toBe('x');
  });

  it('needs both hands for a flam or drag', () => {
    const flam = put(emptyBar(), ['snare', 0, 'f']);
    const both = put(emptyBar(), ['snare', 0], ['hihat', 0]);

    expect(setMark(flam, 'hihat', 0, 'x')).toBeUndefined();
    expect(setMark(both, 'snare', 0, 'd')).toBeUndefined();
    expect(setMark(flam, 'kick', 0, 'x')).toBeDefined();
  });

  it('guesses alternate hands, or one on the cymbal in a groove', () => {
    const run = put(emptyBar(), ['snare', 0], ['snare', 1], ['tom1', 2]);

    expect(letters(run)).toEqual(['R', 'L', 'R']);

    const groove = put(
      emptyBar(),
      ['hihat', 0],
      ['hihat', 1],
      ['snare', 2],
      ['hihat', 4],
      ['snare', 4],
      ['kick', 6],
    );

    expect(letters(groove)).toEqual(['R', 'R', 'L', 'both']);
  });

  it('goes on alternating when a fill touches the ride', () => {
    const fill = put(
      emptyBar(),
      ['snare', 0],
      ['snare', 1],
      ['tom1', 2],
      ['ride', 3],
    );

    expect(letters(fill)).toEqual(['R', 'L', 'R', 'L']);
  });

  it('keeps a hand that was chosen until the stroke goes', () => {
    const bar = put(emptyBar(), ['snare', 0]);
    const chosen = swapHandAt(bar, 0);

    expect(handAt(chosen, 0)).toEqual({ letter: 'L', isGuess: false });
    expect(handAt(put(chosen, ['snare', 0, 'X']), 0)?.letter).toBe('L');
    expect(
      handAt(put(chosen, ['snare', 0, '-'], ['snare', 0]), 0)?.letter,
    ).toBe('R');
  });

  it('counts each way of splitting a bar', () => {
    const counts = (...beats: number[]) =>
      placesOf(emptyBar(beats)).map(countLabel).join(' ');

    expect(counts(4, 4, 3, 3)).toBe('1 e & a 2 e & a 3 trip let 4 trip let');
    expect(counts(6, 8, 4, 4)).toBe(
      '1 trip let & trip let 2  e  &  a  3 e & a 4 e & a',
    );
  });

  it('changes one beat and leaves the others alone', () => {
    const bar = swapHandAt(
      put(
        emptyBar(),
        ['snare', 0],
        ['snare', 3, 'X'],
        ['tom1', 8],
        ['tom1', 11],
        ['kick', 15],
      ),
      3,
    );
    const mixed = changeBeats(bar, [4, 4, 3, 4]);

    expect(mixed).toMatchObject({
      beats: [4, 4, 3, 4],
      snare: 'x--X-----------',
      tom1: '--------x-x----',
      kick: '--------------x',
      hands: '---R-----------',
    });
    expect(
      exerciseStrokes([mixed]).map(({ tick, drum }) => `${tick} ${drum}`),
    ).toEqual(['0 snare', '360 snare', '960 tom1', '1280 tom1', '1800 kick']);
    // With nothing mixed any more, it is saved as it always was.
    expect(changeBeats(mixed, evenBeats(4))).not.toHaveProperty('beats');
  });

  it('keeps the last stroke of a beat in that beat', () => {
    const bar = put(emptyBar(evenBeats(8)), ['snare', 7], ['snare', 31]);

    expect(changeBeats(bar, evenBeats(4)).snare).toBe('---x-----------x');
  });

  it('keeps strokes in place when splitting a bar more finely, and back', () => {
    const bar = swapHandAt(
      put(emptyBar(), ['snare', 0, 'F'], ['tom1', 3], ['kick', 12]),
      3,
    );
    const fine = changeBeats(bar, evenBeats(8));

    expect(fine.tom1?.[6]).toBe('x');
    expect(fine.hands).toHaveLength(32);
    expect(changeBeats(fine, evenBeats(4))).toEqual(bar);

    const beats = put(emptyBar(), ['snare', 4], ['snare', 8]);

    expect(changeBeats(beats, evenBeats(3)).snare).toBe('---x--x-----');
  });
});

describe('own exercises', () => {
  it('start empty, and say so', () => {
    const own = newExercise();

    expect(isEmpty(own)).toBe(true);
    expect(isEmpty({ bars: [put(emptyBar(), ['kick', 0])] })).toBe(false);
    expect(isOwnExercise(own)).toBe(true);
  });

  it('are left alone if they make no sense', () => {
    [
      null,
      3,
      {},
      { ...newExercise(), bars: [] },
      { ...newExercise(), bars: [{ snare: 'x' }] },
    ].forEach((value) => expect(isOwnExercise(value)).toBe(false));
  });

  it.each(EXERCISES.map((item) => [item.id, item] as const))(
    'copy %s without changing what is played',
    (_id, item) => {
      const own = copyExercise(item);
      const strokes = (bars: ExerciseBar[]) =>
        exerciseStrokes(bars).map(
          ({ tick, drum, isAccent, isGhost, graceNotes }) => ({
            tick,
            drum,
            isAccent,
            isGhost,
            graceNotes,
          }),
        );

      expect(isOwnExercise(own)).toBe(true);
      expect(own.hasGroove).toBe(item.group === 'Fills');
      expect(strokes(toExercise(own).bars)).toEqual(strokes(item.bars));
    },
  );

  it.each(EXERCISES.map((item) => [item.id, item] as const))(
    'copy the sticking of %s',
    (_id, item) => {
      const hands = (bars: ExerciseBar[]) =>
        exerciseStrokes(bars).map(({ tick, drum, hand }) =>
          [tick, drum, hand].join(' '),
        );

      expect(hands(toExercise(copyExercise(item)).bars)).toEqual(
        hands(item.bars),
      );
    },
  );

  it('write the hands for a fill, but not what goes without saying', () => {
    const labels = (bar: ExerciseBar) => {
      const { bars } = toExercise({ ...newExercise(), bars: [bar] });

      return [...exerciseHandLabels(bars, exerciseStrokes(bars)).values()];
    };

    expect(labels(put(emptyBar(), ['snare', 0], ['tom1', 1]))).toEqual([
      'R',
      'L',
    ]);
    expect(labels(put(emptyBar(), ['hihat', 0], ['snare', 4]))).toEqual([]);
  });

  it('are filed with what they were copied from, or on their own', () => {
    const own = newExercise();

    expect(toExercise(own)).toMatchObject({
      group: 'My exercises',
      isOwn: true,
    });
    expect(toExercise({ ...own, group: 'Grooves' }).group).toBe('Grooves');
    expect(toExercise({ ...own, group: 'Gone' as 'Fills' }).group).toBe(
      'My exercises',
    );
    EXERCISES.forEach((item) =>
      expect(toExercise(copyExercise(item)).group).toBe(item.group),
    );
  });

  it('can only be split in ways there are', () => {
    const withBeats = (beats: unknown, hands = '-'.repeat(14)) => ({
      ...newExercise(),
      bars: [{ hands, beats }],
    });

    expect(isOwnExercise(withBeats([4, 4, 3, 3]))).toBe(true);
    [[4, 4, 3, 4], [4, 4, 6], [5, 3, 3, 3], 'x', null].forEach((beats) =>
      expect(isOwnExercise(withBeats(beats))).toBe(false),
    );
  });

  it.each([...DIVISIONS.map(({ slots }) => slots), 'mixed'] as const)(
    'are written and played just as drawn, in %s parts',
    (split) => {
      for (let seed = 1; seed <= 60; seed += 1) {
        const random = randomFrom(seed * 7919);
        const bars = range(1 + random(3)).map(() => {
          const empty = emptyBar(
            range(4).map(() =>
              split === 'mixed'
                ? DIVISIONS[random(DIVISIONS.length)].slots
                : split,
            ),
          );
          const slots = slotsOf(empty);

          return range(1 + random(slots * 2)).reduce((bar) => {
            const drum = EXERCISE_DRUMS[random(EXERCISE_DRUMS.length)];
            const marks = marksFor(drum);

            return put(bar, [
              drum,
              random(slots),
              marks[random(marks.length)].mark,
            ]);
          }, empty);
        });
        const item = toExercise({ ...newExercise(), name: 'A "test"', bars });
        const strokes = exerciseStrokes(item.bars);
        const chart = parseChartFile(exerciseChart(item, strokes), 'chart', {
          pro_drums: true,
        });
        const { measures } = new ChartParser(chart, false, 'expert', true);

        completeMeasures(measures, strokes);

        const describeStroke = (
          tick: number,
          drum: string,
          isAccent: boolean,
          isGhost: boolean,
          grace: number,
        ) => `${tick} ${drum} ${isAccent} ${isGhost} ${grace}`;
        const written = measures.flatMap(({ notes }) =>
          notes
            .filter(({ isRest }) => !isRest)
            .flatMap((note) =>
              note.notes.map((key) =>
                describeStroke(
                  note.tick,
                  KEY_TO_ELEMENT[key],
                  !!note.accents?.includes(key),
                  !!note.ghosts?.includes(key),
                  note.graceNotes?.filter((keys) => keys.includes(key))
                    .length ?? 0,
                ),
              ),
            ),
        );

        expect(written.sort()).toEqual(
          strokes
            .map((stroke) =>
              describeStroke(
                stroke.tick,
                stroke.drum,
                stroke.isAccent,
                stroke.isGhost,
                stroke.graceNotes,
              ),
            )
            .sort(),
        );

        expect(
          item.bars.every(
            (bar, i) => beatsOf(bar).join() === beatsOf(bars[i]).join(),
          ),
        ).toBe(true);

        const labels = exerciseHandLabels(item.bars, strokes);
        const letterCount = item.bars.reduce(
          (total, { hands = '' }) => total + hands.replaceAll('-', '').length,
          0,
        );

        expect(labels.size).toBe(letterCount);

        // Nobody has two of the same hand, and the kit agrees with the exercise.
        const inHand = strokes.filter(({ hand }) => hand);

        expect(
          new Set(inHand.map(({ tick, hand }) => `${tick} ${hand}`)).size,
        ).toBe(inHand.length);

        const kit = buildSticking(measures, chart, exerciseHandHints(strokes));

        expect(
          kit.strokes.map(({ element, hand }) => `${element} ${hand}`).sort(),
        ).toEqual(strokes.map(({ drum, hand }) => `${drum} ${hand}`).sort());
      }
    },
  );

  it('can be empty', () => {
    const item = toExercise(newExercise());
    const chart = parseChartFile(exerciseChart(item, []), 'chart', {
      pro_drums: true,
    });

    expect(
      () => new ChartParser(chart, false, 'expert', true).measures,
    ).not.toThrow();
  });
});
