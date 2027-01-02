import { omit } from 'es-toolkit';
import { parseMidi } from 'midi-file';
import { CROSS_STICK_KEY, FOOT_ELEMENTS, KEY_TO_ELEMENT } from './constants';
import { ticksToSeconds } from './timing';
import { Measure, ParsedChart } from './types';

export type Hand = 'left' | 'right';

export interface Stroke {
  time: number;
  element: string;
  /** Missing for the feet, and for a third drum when both hands are busy. */
  hand?: Hand;
  /** Set for the crash on the right, in charts that play two. */
  isSecondCrash?: boolean;
  /** Set when it is the rim that is hit. */
  isCrossStick?: boolean;
  isAccent: boolean;
  isGhost: boolean;
  /** Soft strokes just before this one, as in a flam. Missing if none. */
  graceNotes?: number;
}

export interface Sticking {
  strokes: Stroke[];
  /** True when the chart doesn't say which hand plays, so it is a guess. */
  isGuess: boolean;
  /** When the left foot is off the hi-hat pedal, if the chart says. */
  hatOpenings?: HatOpening[];
}

/** In seconds, or ticks where it says so. */
export interface HatOpening {
  start: number;
  end: number;
}

export interface HandHint {
  tick: number;
  element: string;
  hand: Hand;
  isSecondCrash?: boolean;
}

const DRUM_TRACK = 'PART DRUMS';
// The notes that animate the drummer in Rock Band charts.
const ANIMATIONS: Record<number, [element: string, hand: Hand]> = {
  26: ['snare', 'left'],
  27: ['snare', 'right'],
  28: ['snare', 'left'],
  29: ['snare', 'right'],
  30: ['hihat', 'left'],
  31: ['hihat', 'right'],
  34: ['crash', 'left'],
  35: ['crash', 'left'],
  36: ['crash', 'right'],
  37: ['crash', 'right'],
  38: ['crash', 'right'],
  39: ['crash', 'right'],
  42: ['ride', 'right'],
  43: ['ride', 'left'],
  44: ['crash', 'left'],
  45: ['crash', 'left'],
  46: ['tom1', 'left'],
  47: ['tom1', 'right'],
  48: ['tom2', 'left'],
  49: ['tom2', 'right'],
  50: ['tom3', 'left'],
  51: ['tom3', 'right'],
};
const HAT_PEDAL_UP = 25;
// The notes themselves only have one crash, but the drummer may use two.
const SECOND_CRASH = new Set([38, 39, 44, 45]);

// Drums from the drummer's left to right, to keep guessed hands uncrossed.
export const LEFT_TO_RIGHT = [
  'snare',
  'tambourine',
  'hihat',
  'crash',
  'splash',
  'tom1',
  'cowbell',
  'tom2',
  'ride',
  'tom3',
  'china',
];

const TOMS = ['tom1', 'tom2', 'tom3'];
// Written notes are tidied onto a grid, so they can sit slightly off the chart.
const MATCH_BEATS = 1 / 12;
// Closer than this, one hand can't comfortably play both.
const FAST_SECONDS = 0.13;

interface DrummerEvent {
  tick: number;
  noteNumber: number;
  isOn: boolean;
}

/** The notes of the drum track, in order. */
function readDrummer(file: Uint8Array): DrummerEvent[] {
  try {
    const track = parseMidi(file).tracks.find((events) =>
      events.some(
        (event) => event.type === 'trackName' && event.text === DRUM_TRACK,
      ),
    );
    let tick = 0;

    return (track ?? []).flatMap((event) => {
      tick += event.deltaTime;

      return event.type === 'noteOn' || event.type === 'noteOff'
        ? [
            {
              tick,
              noteNumber: event.noteNumber,
              isOn: event.type === 'noteOn' && event.velocity > 0,
            },
          ]
        : [];
    });
  } catch {
    // The drummer is an extra: a file this can't read may still be playable.
    return [];
  }
}

/** Which hand plays what, from charts that animate a drummer. */
export function readHandHints(file: Uint8Array): HandHint[] {
  return readDrummer(file).flatMap(({ tick, noteNumber, isOn }) => {
    const animation = ANIMATIONS[noteNumber] as
      | (typeof ANIMATIONS)[number]
      | undefined;

    return isOn && animation
      ? [
          {
            tick,
            element: animation[0],
            hand: animation[1],
            ...(SECOND_CRASH.has(noteNumber) && { isSecondCrash: true }),
          },
        ]
      : [];
  });
}

/** When the hi-hat is held open, in ticks. It is closed the rest of the time. */
export function readHatOpenings(file: Uint8Array): HatOpening[] {
  let start: number | undefined;

  return readDrummer(file)
    .filter(({ noteNumber }) => noteNumber === HAT_PEDAL_UP)
    .flatMap(({ tick, isOn }) => {
      const opened = start;

      start = isOn ? start ?? tick : undefined;

      return !isOn && opened !== undefined && tick > opened
        ? [{ start: opened, end: tick }]
        : [];
    });
}

export const otherHand = (hand: Hand): Hand =>
  hand === 'left' ? 'right' : 'left';

function guessHands(
  elements: string[],
  previous: { hand: Hand; time: number } | undefined,
  time: number,
): Map<string, Hand> {
  const ordered = [...elements].sort(
    (a, b) => LEFT_TO_RIGHT.indexOf(a) - LEFT_TO_RIGHT.indexOf(b),
  );

  if (ordered.length > 1) {
    return new Map([
      [ordered[0], 'left'],
      [ordered[ordered.length - 1], 'right'],
    ]);
  }

  const [element] = ordered;
  const usual: Hand = element === 'snare' ? 'left' : 'right';

  return new Map([
    [
      element,
      previous && time - previous.time < FAST_SECONDS
        ? otherHand(previous.hand)
        : usual,
    ],
  ]);
}

/** Uses the chart's hands, by drum where it can and by elimination if not. */
function hintedHands(elements: string[], hints: HandHint[]): Map<string, Hand> {
  const hands = new Map<string, Hand>();
  const spare = hints.filter(({ element, hand }) => {
    const matches =
      elements.includes(element) &&
      !hands.has(element) &&
      ![...hands.values()].includes(hand);

    if (matches) {
      hands.set(element, hand);
    }

    return !matches;
  });

  // The drummer is often animated one tom along from the notes. Going by only
  // one of the two would cross the hands.
  if (
    elements.length === 2 &&
    elements.every((element) => TOMS.includes(element)) &&
    hands.size < 2 &&
    new Set(hints.map(({ hand }) => hand)).size === 2
  ) {
    const [left, right] = TOMS.filter((tom) => elements.includes(tom));

    return new Map([
      [left, 'left'],
      [right, 'right'],
    ]);
  }

  elements
    .filter((element) => !hands.has(element))
    .forEach((element) => {
      const used = [...hands.values()];
      const hint = spare.find(({ hand }) => !used.includes(hand));

      if (hint) {
        hands.set(element, hint.hand);
      } else if (used.length === 1) {
        hands.set(element, otherHand(used[0]));
      }
    });

  return hands;
}

/** Charts that only ever use one crash don't need to tell them apart. */
function tellCrashesApart(strokes: Stroke[]): Stroke[] {
  const crashes = strokes.filter(({ element }) => element === 'crash');
  const hasTwoCrashes =
    crashes.some(({ isSecondCrash }) => isSecondCrash) &&
    crashes.some(({ isSecondCrash }) => !isSecondCrash);

  return hasTwoCrashes
    ? strokes
    : strokes.map((stroke) => omit(stroke, ['isSecondCrash']));
}

export function buildSticking(
  measures: Measure[],
  chart: Pick<ParsedChart, 'resolution' | 'tempos'>,
  hints: HandHint[] = [],
  hatOpenings: HatOpening[] = [],
): Sticking {
  const toSeconds = (tick: number) =>
    ticksToSeconds(tick, chart.resolution, chart.tempos);
  const tolerance = chart.resolution * MATCH_BEATS;
  let firstHint = 0;
  let previous: { hand: Hand; time: number } | undefined;
  const strokes = measures
    .flatMap(({ notes }) => notes)
    .filter((note) => !note.isRest)
    .flatMap((note): Stroke[] => {
      const time = toSeconds(note.tick);
      const elements = [
        ...new Set(
          note.notes.flatMap((key) =>
            KEY_TO_ELEMENT[key] ? [KEY_TO_ELEMENT[key]] : [],
          ),
        ),
      ];
      const inHands = elements.filter((element) => !FOOT_ELEMENTS.has(element));

      while (
        firstHint < hints.length &&
        hints[firstHint].tick < note.tick - tolerance
      ) {
        firstHint += 1;
      }

      let lastHint = firstHint;

      while (
        lastHint < hints.length &&
        hints[lastHint].tick <= note.tick + tolerance
      ) {
        lastHint += 1;
      }

      const near = hints
        .slice(firstHint, lastHint)
        .sort(
          (a, b) => Math.abs(a.tick - note.tick) - Math.abs(b.tick - note.tick),
        );
      let hands = new Map<string, Hand>();

      if (inHands.length > 0) {
        hands =
          near.length > 0
            ? hintedHands(inHands, near)
            : guessHands(inHands, previous, time);

        const [hand] = hands.values();

        previous = hand && { hand, time };
      }

      const has = (keys: string[] | undefined, element: string) =>
        !!keys?.some((key) => KEY_TO_ELEMENT[key] === element);
      const crashes = near.filter(({ element }) => element === 'crash');
      const crash =
        crashes.find(({ hand }) => hand === hands.get('crash')) ?? crashes[0];
      const graceCount = (element: string) =>
        note.graceNotes?.filter((keys) => has(keys, element)).length ?? 0;

      return elements.map((element) => ({
        time,
        element,
        hand: hands.get(element),
        ...(graceCount(element) > 0 && { graceNotes: graceCount(element) }),
        ...(element === 'crash' &&
          crash?.isSecondCrash && { isSecondCrash: true }),
        ...(element === 'snare' &&
          note.notes.includes(CROSS_STICK_KEY) && { isCrossStick: true }),
        isAccent: has(note.accents, element),
        isGhost: has(note.ghosts, element),
      }));
    });

  return {
    strokes: tellCrashesApart(strokes),
    isGuess: hints.length === 0,
    ...(hatOpenings.length > 0 && {
      hatOpenings: hatOpenings.map(({ start, end }) => ({
        start: toSeconds(start),
        end: toSeconds(end),
      })),
    }),
  };
}
