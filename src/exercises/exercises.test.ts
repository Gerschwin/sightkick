import { describe, expect, it } from 'vitest';
import { parseChartFile } from 'scan-chart';
import { KEY_TO_ELEMENT } from '../chart-parser/constants';
import { ChartParser } from '../chart-parser/parser';
import { buildSticking } from '../chart-parser/sticking';
import {
  addGraceNotes,
  exerciseChart,
  exerciseHandHints,
  exerciseHandLabels,
  exerciseStrokes,
  swapHands,
} from './chart';
import { EXERCISES, findExercise } from './exercises';
import { EXERCISE_DRUMS, Exercise } from './types';

function read(exercise: Exercise) {
  const strokes = exerciseStrokes(exercise.bars);
  const chart = parseChartFile(exerciseChart(exercise, strokes), 'chart', {
    pro_drums: true,
  });
  const { measures } = new ChartParser(chart, false, 'expert', true);

  addGraceNotes(measures, strokes);

  return { strokes, chart, measures };
}

const exercise = (id: string) => findExercise(id) as Exercise;

describe('exercises', () => {
  it('have names of their own', () => {
    expect(new Set(EXERCISES.map(({ id }) => id)).size).toBe(EXERCISES.length);
  });

  it.each(EXERCISES.map((item) => [item.id, item] as const))(
    '%s is written and played the same',
    (_id, item) => {
      item.bars.forEach((bar) => {
        const lengths = [...EXERCISE_DRUMS, 'hands' as const].flatMap((row) =>
          bar[row] ? [bar[row].replaceAll(' ', '').length] : [],
        );

        expect(new Set(lengths).size).toBe(1);
      });

      const { strokes, chart, measures } = read(item);

      expect(measures).toHaveLength(item.bars.length);

      const written = measures.flatMap(({ notes }) =>
        notes
          .filter(({ isRest }) => !isRest)
          .flatMap((note) =>
            note.notes.map((key) => `${note.tick} ${KEY_TO_ELEMENT[key]}`),
          ),
      );

      expect(written.sort()).toEqual(
        strokes.map(({ tick, drum }) => `${tick} ${drum}`).sort(),
      );

      const { strokes: inHands, isGuess } = buildSticking(
        measures,
        chart,
        exerciseHandHints(strokes),
      );
      const handsOf = (items: { element: string; hand?: string }[]) =>
        items.map(({ element, hand }) => `${element} ${hand}`).sort();

      expect(isGuess).toBe(false);
      expect(handsOf(inHands)).toEqual(
        handsOf(strokes.map((stroke) => ({ ...stroke, element: stroke.drum }))),
      );
    },
  );

  it('never asks one hand for two drums at once', () => {
    EXERCISES.forEach(({ bars }) => {
      const inHand = exerciseStrokes(bars).filter(({ hand }) => hand);

      expect(
        new Set(inHand.map(({ tick, hand }) => `${tick} ${hand}`)).size,
      ).toBe(inHand.length);
    });
  });

  it('spells out the sticking, with grace notes by the other hand', () => {
    const labels = (id: string, count: number) => {
      const { bars } = exercise(id);

      return [...exerciseHandLabels(bars, exerciseStrokes(bars)).values()]
        .slice(0, count)
        .join(' ');
    };

    expect(labels('single-paradiddle', 8)).toBe('R L R R L R L L');
    expect(labels('flam-accent', 6)).toBe('lR L R rL R L');
    expect(labels('single-drag-tap', 4)).toBe('llR L rrL R');
    expect(labels('basic-rock', 8)).toBe('');
    // Only the fill itself, and not the groove before it.
    expect(labels('snare-beat-four', 8)).toBe('R L R L');
  });

  it('swaps hands, and only the hands', () => {
    const flam = exercise('flam-accent');
    const swapped = swapHands(flam);

    expect(swapped.bars[0].hands).toBe('LRL RLR LRL RLR');
    expect(swapHands(swapped)).toEqual(flam);
    expect(swapHands(exercise('basic-rock'))).toEqual(exercise('basic-rock'));
  });

  it('gives the very first note its grace note too', () => {
    const { measures } = read(exercise('flam'));

    expect(measures[0].notes[0].graceNotes).toEqual([['c/5']]);
  });

  it('marks accents and ghost notes', () => {
    const notes = read(exercise('ghost-notes')).measures[0].notes;

    expect(notes.find(({ accents }) => accents)?.accents).toEqual(['c/5']);
    expect(notes.find(({ ghosts }) => ghosts)?.ghosts).toEqual(['c/5']);
  });
});
