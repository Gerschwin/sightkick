import { range } from 'es-toolkit';
import {
  Hand,
  HandHint,
  LEFT_TO_RIGHT,
  otherHand,
} from '../chart-parser/sticking';
import { sortKeys } from '../chart-parser/utils';
import { KEY_TO_ELEMENT } from '../chart-parser/constants';
import { Measure } from '../chart-parser/types';
import {
  Exercise,
  EXERCISE_DRUMS,
  ExerciseBar,
  ExerciseDrum,
  ExerciseStroke,
} from './types';

export const RESOLUTION = 480;

export const BAR_TICKS = RESOLUTION * 4;

const CYMBALS: ExerciseDrum[] = ['hihat', 'ride', 'crash'];
const GRACE_NOTES: Record<string, number> = { f: 1, F: 1, d: 2, D: 2 };
// How .chart files number the drums, and what marks them as more than a hit.
const CHART_CODES: Record<
  ExerciseDrum,
  { note: number; cymbal?: number; accent?: number; ghost?: number }
> = {
  kick: { note: 0 },
  snare: { note: 1, accent: 34, ghost: 40 },
  hihat: { note: 2, cymbal: 66, accent: 35, ghost: 41 },
  tom1: { note: 2, accent: 35, ghost: 41 },
  ride: { note: 3, cymbal: 67, accent: 36, ghost: 42 },
  tom2: { note: 3, accent: 36, ghost: 42 },
  crash: { note: 4, cymbal: 68, accent: 37, ghost: 43 },
  tom3: { note: 4, accent: 37, ghost: 43 },
};
const characters = (row: string) => [...row.replaceAll(' ', '')];

/** When each of a bar's characters comes, from the start of the bar. */
function slotTicks(bar: ExerciseBar, length: number): number[] {
  return bar.beats
    ? bar.beats.flatMap((slots, beat) =>
        range(slots).map(
          (slot) => beat * RESOLUTION + (slot * RESOLUTION) / slots,
        ),
      )
    : range(length).map((slot) => (slot * BAR_TICKS) / length);
}

function handFor(
  drum: ExerciseDrum,
  letter: string | undefined,
  together: ExerciseDrum[],
): Hand | undefined {
  if (drum === 'kick') {
    return undefined;
  }

  // Two at once take a hand each, without crossing if they'd want the same one.
  if (together.length > 1) {
    const [first, second] = [...together].sort(
      (a, b) => LEFT_TO_RIGHT.indexOf(a) - LEFT_TO_RIGHT.indexOf(b),
    );

    return CYMBALS.includes(first) === CYMBALS.includes(second)
      ? drum === first
        ? 'left'
        : 'right'
      : CYMBALS.includes(drum)
      ? 'right'
      : 'left';
  }

  if (letter === 'R' || letter === 'L') {
    return letter === 'R' ? 'right' : 'left';
  }

  return CYMBALS.includes(drum) ? 'right' : 'left';
}

/** The same exercise with each hand playing what the other did. */
export function swapHands(exercise: Exercise): Exercise {
  return {
    ...exercise,
    bars: exercise.bars.map((bar) => ({
      ...bar,
      hands: bar.hands?.replace(/[RL]/g, (hand) => (hand === 'R' ? 'L' : 'R')),
    })),
  };
}

function barStrokes(bar: ExerciseBar, startTick: number): ExerciseStroke[] {
  const hands = characters(bar.hands ?? '');
  const rows = EXERCISE_DRUMS.map((drum) => ({
    drum,
    hits: characters(bar[drum] ?? ''),
  }));
  const inHandsAt = (index: number) =>
    rows
      .filter(
        ({ drum, hits }) => drum !== 'kick' && (hits[index] ?? '-') !== '-',
      )
      .map(({ drum }) => drum);

  return rows
    .flatMap(({ drum, hits }) => {
      const ticks = slotTicks(bar, hits.length);

      return hits.flatMap((hit, index) =>
        hit === '-'
          ? []
          : [
              {
                tick: startTick + ticks[index],
                drum,
                hand: handFor(drum, hands[index], inHandsAt(index)),
                isAccent: 'XFD'.includes(hit),
                isGhost: hit === 'g',
                graceNotes: GRACE_NOTES[hit] ?? 0,
              },
            ],
      );
    })
    .sort((a, b) => a.tick - b.tick);
}

/** Everything played in `bars`, in order. */
export function exerciseStrokes(bars: ExerciseBar[]): ExerciseStroke[] {
  return bars.flatMap((bar, index) => barStrokes(bar, index * BAR_TICKS));
}

/** Whether there is anything to see on a kit, rather than one drum. */
export function movesAroundKit({ bars }: Exercise): boolean {
  return new Set(exerciseStrokes(bars).map(({ drum }) => drum)).size > 1;
}

/**
 * Chart files have one lane for a cymbal and a tom, so they can't hold both at
 * once. Which tom shares with each cymbal:
 */
const SAME_LANE: Partial<Record<ExerciseDrum, ExerciseDrum>> = {
  tom1: 'hihat',
  tom2: 'ride',
  tom3: 'crash',
};
const isLeftOut = (stroke: ExerciseStroke, strokes: ExerciseStroke[]) =>
  strokes.some(
    ({ tick, drum }) => tick === stroke.tick && drum === SAME_LANE[stroke.drum],
  );
const withoutSharedLanes = (strokes: ExerciseStroke[]) =>
  strokes.filter((stroke) => !isLeftOut(stroke, strokes));

/** Puts what a chart file has no room for into what was read from it. */
export function completeMeasures(
  measures: Measure[],
  strokes: ExerciseStroke[],
): void {
  const notes = new Map(
    measures.flatMap((measure) =>
      measure.notes.map((note) => [note.tick, note] as const),
    ),
  );

  strokes
    .filter((stroke) => isLeftOut(stroke, strokes))
    .forEach(({ tick, drum, isAccent, isGhost }) => {
      const note = notes.get(tick);
      const key = Object.keys(KEY_TO_ELEMENT).find(
        (item) => KEY_TO_ELEMENT[item] === drum,
      );

      if (note && !note.isRest && key) {
        note.notes = sortKeys([...note.notes, key]);

        if (isAccent) {
          note.accents = [...(note.accents ?? []), key];
        }

        if (isGhost) {
          note.ghosts = [...(note.ghosts ?? []), key];
        }
      }
    });
  addGraceNotes(measures, strokes);
}

/**
 * The exercise as a chart file, to be read and drawn as a song would be. A chart
 * ends with its last note, unless it says how many bars there are.
 */
export function exerciseChart(
  { name, bpm }: Pick<Exercise, 'name' | 'bpm'>,
  strokes: ExerciseStroke[],
  barCount?: number,
): Uint8Array {
  const notes = withoutSharedLanes(strokes).flatMap(
    ({ tick, drum, isAccent, isGhost }) => {
      const { note, cymbal, accent, ghost } = CHART_CODES[drum];

      return [
        note,
        cymbal,
        isAccent ? accent : undefined,
        isGhost ? ghost : undefined,
      ]
        .filter((code) => code !== undefined)
        .map((code) => `  ${tick} = N ${code} 0`);
    },
  );

  return new TextEncoder().encode(
    [
      '[Song]',
      '{',
      `  Name = "${name.replace(/["\r\n]/g, ' ')}"`,
      `  Resolution = ${RESOLUTION}`,
      '}',
      '[SyncTrack]',
      '{',
      '  0 = TS 4',
      `  0 = B ${bpm * 1000}`,
      // Bars go on until the next time signature, whether or not they have notes.
      ...(barCount ? [`  ${barCount * BAR_TICKS} = TS 4`] : []),
      '}',
      '[Events]',
      '{',
      '}',
      '[ExpertDrums]',
      '{',
      ...notes,
      '}',
      '',
    ].join('\n'),
  );
}

/**
 * Chart files can only hold grace notes as hits just before the main one, and
 * there is nothing before the first beat, so they are added to what was read.
 */
export function addGraceNotes(
  measures: Measure[],
  strokes: ExerciseStroke[],
): void {
  const byTick = new Map(
    strokes
      .filter(({ graceNotes }) => graceNotes > 0)
      .map((stroke) => [stroke.tick, stroke]),
  );

  measures
    .flatMap(({ notes }) => notes)
    .forEach((note) => {
      const stroke = byTick.get(note.tick);

      if (stroke && !note.isRest) {
        note.graceNotes = Array.from({ length: stroke.graceNotes }, () =>
          note.notes.filter((key) => KEY_TO_ELEMENT[key] === stroke.drum),
        );
      }
    });
}

export function exerciseHandHints(strokes: ExerciseStroke[]): HandHint[] {
  return strokes.flatMap(({ tick, drum, hand }) =>
    hand ? [{ tick, element: drum, hand }] : [],
  );
}

const letterOf = (hand: Hand) => (hand === 'left' ? 'L' : 'R');

/**
 * What to write under each note: R or L, with grace notes as small letters
 * before it. Only where the bar spells out its hands, so that a groove isn't
 * buried in letters.
 */
export function exerciseHandLabels(
  bars: ExerciseBar[],
  strokes: ExerciseStroke[],
): Map<number, string> {
  return new Map(
    strokes.flatMap(({ tick, hand, graceNotes }): [number, string][] => {
      const bar = bars[Math.floor(tick / BAR_TICKS)];
      const { hands } = bar;

      if (!hand || !hands) {
        return [];
      }

      const letters = characters(hands);
      const letter =
        letters[slotTicks(bar, letters.length).indexOf(tick % BAR_TICKS)];

      if (letter === '-') {
        return [];
      }

      return [
        [
          tick,
          letterOf(otherHand(hand)).toLowerCase().repeat(graceNotes) +
            letterOf(hand),
        ],
      ];
    }),
  );
}
