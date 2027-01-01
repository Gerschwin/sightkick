import { range, sum } from 'es-toolkit';
import { GROOVE_BARS } from './exercises';
import {
  Exercise,
  EXERCISE_DRUMS,
  EXERCISE_GROUPS,
  ExerciseBar,
  ExerciseDrum,
  OwnExercise,
} from './types';

export const MAX_BARS = 4;

/** How many equal parts a beat can be split into. */
export const DIVISIONS = [
  { slots: 4, name: 'Sixteenths', labels: ['', 'e', '&', 'a'] },
  { slots: 3, name: 'Triplets', labels: ['', 'trip', 'let'] },
  {
    slots: 6,
    name: 'Sextuplets',
    labels: ['', 'trip', 'let', '&', 'trip', 'let'],
  },
  {
    slots: 8,
    name: 'Thirty-seconds',
    labels: ['', '', 'e', '', '&', '', 'a', ''],
  },
];

const BEATS = 4;
const CYMBALS: ExerciseDrum[] = ['hihat', 'ride', 'crash'];
const CLICK_ORDER = ['-', 'x', 'X', 'g'];

export const MARKS = [
  { mark: 'x', name: 'Hit' },
  { mark: 'X', name: 'Accent' },
  { mark: 'g', name: 'Ghost note' },
  { mark: 'f', name: 'Flam' },
  { mark: 'F', name: 'Accented flam' },
  { mark: 'd', name: 'Drag' },
  { mark: 'D', name: 'Accented drag' },
];

/** What can be played on a drum: a pedal is only ever a plain hit. */
export function marksFor(drum: ExerciseDrum) {
  return drum === 'kick'
    ? MARKS.slice(0, 1)
    : CYMBALS.includes(drum)
    ? MARKS.slice(0, 3)
    : MARKS;
}

/** The hands are always written out, if only as `-`, so they give the length. */
export const slotsOf = (bar: ExerciseBar): number => bar.hands?.length ?? 16;

/** The same in every beat. */
export const evenBeats = (slots: number): number[] => Array(BEATS).fill(slots);

/** How many parts each beat is split into. */
export const beatsOf = (bar: ExerciseBar): number[] =>
  bar.beats ?? evenBeats(slotsOf(bar) / BEATS);

export function emptyBar(beats = evenBeats(4)): ExerciseBar {
  const hands = '-'.repeat(sum(beats));

  return new Set(beats).size > 1 ? { hands, beats } : { hands };
}

export interface Place {
  /** From 0, as is `part`. */
  beat: number;
  part: number;
  /** How many of them there are in this beat. */
  parts: number;
}

/** Where in the bar each character is. */
export const placesOf = (bar: ExerciseBar): Place[] =>
  beatsOf(bar).flatMap((parts, beat) =>
    range(parts).map((part) => ({ beat, part, parts })),
  );

export const markAt = (bar: ExerciseBar, drum: ExerciseDrum, slot: number) =>
  bar[drum]?.[slot] ?? '-';

const withCharacter = (row: string, index: number, character: string) =>
  row.slice(0, index) + character + row.slice(index + 1);
const handDrumsAt = (bar: ExerciseBar, slot: number) =>
  EXERCISE_DRUMS.filter(
    (drum) => drum !== 'kick' && markAt(bar, drum, slot) !== '-',
  );
/** The soft strokes of a flam or drag take the other hand. */
const handsNeeded = (bar: ExerciseBar, slot: number) =>
  handDrumsAt(bar, slot).reduce(
    (total, drum) => total + (/[fFdD]/.test(markAt(bar, drum, slot)) ? 2 : 1),
    0,
  );

export function countLabel({ beat, part, parts }: Place): string {
  return part === 0
    ? `${beat + 1}`
    : DIVISIONS.find(({ slots }) => slots === parts)?.labels[part] ?? '';
}

/** What clicking a box turns it into. */
export function nextMark(drum: ExerciseDrum, mark: string): string {
  const order = drum === 'kick' ? CLICK_ORDER.slice(0, 2) : CLICK_ORDER;
  const index = order.indexOf(mark);

  return index < 0 ? '-' : order[(index + 1) % order.length];
}

/** Returns nothing if it would take a third hand. */
export function setMark(
  bar: ExerciseBar,
  drum: ExerciseDrum,
  slot: number,
  mark: string,
): ExerciseBar | undefined {
  const row = bar[drum] ?? '-'.repeat(slotsOf(bar));
  const next = { ...bar, [drum]: withCharacter(row, slot, mark) };

  if (handsNeeded(next, slot) > 2) {
    return undefined;
  }

  // A hand that was chosen for one stroke means nothing for two, or for none.
  return handDrumsAt(next, slot).length === 1
    ? next
    : { ...next, hands: withCharacter(next.hands ?? '', slot, '-') };
}

export interface HandChoice {
  letter: 'R' | 'L' | 'both';
  isGuess: boolean;
}

/** Who plays what is under a count, as chosen or as would be usual. */
export function handAt(bar: ExerciseBar, slot: number): HandChoice | undefined {
  const drums = handDrumsAt(bar, slot);

  if (drums.length !== 1) {
    return drums.length > 1 ? { letter: 'both', isGuess: true } : undefined;
  }

  const chosen = bar.hands?.[slot];

  if (chosen === 'R' || chosen === 'L') {
    return { letter: chosen, isGuess: false };
  }

  if (keepsTimeOnCymbal(bar)) {
    return {
      letter: CYMBALS.includes(drums[0]) ? 'R' : 'L',
      isGuess: true,
    };
  }

  return { letter: slot % 2 === 0 ? 'R' : 'L', isGuess: true };
}

/**
 * Then one hand stays there, where a fill or rudiment swaps hands. A few cymbal
 * strokes in a fill don't count: at least half the bar has to be on it.
 */
function keepsTimeOnCymbal(bar: ExerciseBar): boolean {
  const played = range(slotsOf(bar)).filter(
    (slot) => handDrumsAt(bar, slot).length > 0,
  );
  const onCymbal = played.filter(
    (slot) =>
      markAt(bar, 'hihat', slot) !== '-' || markAt(bar, 'ride', slot) !== '-',
  );

  return onCymbal.length * 2 >= played.length;
}

export function swapHandAt(bar: ExerciseBar, slot: number): ExerciseBar {
  const hand = handAt(bar, slot);

  return !hand || hand.letter === 'both'
    ? bar
    : {
        ...bar,
        hands: withCharacter(
          bar.hands ?? '',
          slot,
          hand.letter === 'R' ? 'L' : 'R',
        ),
      };
}

/** Moves each stroke to the nearest place there is for it in its beat. */
export function changeBeats(bar: ExerciseBar, beats: number[]): ExerciseBar {
  const empty = emptyBar(beats);
  const places = placesOf(empty);

  return placesOf(bar).reduce((next, { beat, part, parts }, slot) => {
    const nearest = Math.min(
      beats[beat] - 1,
      Math.round((part * beats[beat]) / parts),
    );
    const to = places.findIndex(
      (place) => place.beat === beat && place.part === nearest,
    );
    const moved = EXERCISE_DRUMS.reduce((result, drum) => {
      const mark = markAt(bar, drum, slot);

      return mark === '-' || markAt(result, drum, to) !== '-'
        ? result
        : setMark(result, drum, to, mark) ?? result;
    }, next);
    const hand = bar.hands?.[slot] ?? '-';

    return hand === '-' || handDrumsAt(moved, to).length !== 1
      ? moved
      : { ...moved, hands: withCharacter(moved.hands ?? '', to, hand) };
  }, empty);
}

/** Without the spaces, and split finely enough for the editor. */
function editableBar(bar: ExerciseBar): ExerciseBar {
  const rows = [...EXERCISE_DRUMS, 'hands' as const].flatMap((name) =>
    bar[name] ? [[name, bar[name].replaceAll(' ', '')] as const] : [],
  );
  const length = rows[0]?.[1].length ?? 16;
  const slots =
    DIVISIONS.map((division) => division.slots * BEATS).find(
      (item) => item % length === 0,
    ) ?? length;
  const gap = '-'.repeat(slots / length - 1);

  return {
    ...emptyBar(evenBeats(slots / BEATS)),
    ...Object.fromEntries(
      rows.map(([name, row]) => [
        name,
        [...row].map((mark) => mark + gap).join(''),
      ]),
    ),
  };
}

const newId = () => `own-${crypto.randomUUID()}`;

export const newExercise = (): OwnExercise => ({
  id: newId(),
  name: 'My exercise',
  bpm: 80,
  bars: [emptyBar()],
  hasGroove: false,
});

export function copyExercise(exercise: Exercise): OwnExercise {
  const hasGroove = exercise.group === 'Fills';

  return {
    id: newId(),
    name: `${exercise.name} (copy)`,
    bpm: exercise.bpm,
    bars: exercise.bars
      .slice(hasGroove ? GROOVE_BARS.length : 0)
      .map(editableBar),
    hasGroove,
    group: exercise.group,
  };
}

export const isEmpty = ({ bars }: Pick<OwnExercise, 'bars'>): boolean =>
  bars.every((bar) =>
    EXERCISE_DRUMS.every((drum) => !/[^-]/.test(bar[drum] ?? '')),
  );

function writtenBar(bar: ExerciseBar): ExerciseBar {
  const hands = range(slotsOf(bar)).map((slot) => {
    const hand = handAt(bar, slot);

    // A groove reads better without letters for what goes without saying.
    return !hand ||
      hand.letter === 'both' ||
      (hand.isGuess && keepsTimeOnCymbal(bar))
      ? '-'
      : hand.letter;
  });

  return { ...bar, hands: hands.join('') };
}

/** The exercise as it is practised, with the groove before it if it has one. */
export function toExercise({
  id,
  name,
  bpm,
  bars,
  hasGroove,
  group,
}: OwnExercise): Exercise {
  const length = `${bars.length} ${bars.length === 1 ? 'bar' : 'bars'}`;

  return {
    id,
    name,
    bpm,
    group: EXERCISE_GROUPS.find((item) => item === group) ?? 'My exercises',
    isOwn: true,
    description: hasGroove
      ? `Three bars of groove, then ${length}.`
      : `${length}.`,
    bars: [...(hasGroove ? GROOVE_BARS : []), ...bars.map(writtenBar)],
  };
}

function hasKnownBeats(bar: ExerciseBar): boolean {
  const beats: unknown = beatsOf(bar);

  return (
    Array.isArray(beats) &&
    beats.length === BEATS &&
    beats.every((beat) => DIVISIONS.some(({ slots }) => slots === beat)) &&
    sum(beats) === slotsOf(bar)
  );
}

/** Guards against anything unexpected in what was saved. */
export function isOwnExercise(value: unknown): value is OwnExercise {
  const item = value as Partial<OwnExercise> | null;

  return (
    typeof item === 'object' &&
    item !== null &&
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.bpm === 'number' &&
    Array.isArray(item.bars) &&
    item.bars.length > 0 &&
    item.bars.every(
      (bar) =>
        typeof bar?.hands === 'string' &&
        hasKnownBeats(bar) &&
        EXERCISE_DRUMS.every(
          (drum) =>
            bar[drum] === undefined || bar[drum].length === bar.hands?.length,
        ),
    )
  );
}
