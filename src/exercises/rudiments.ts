import { chunk } from 'es-toolkit';
import { Exercise, ExerciseBar } from './types';

type Rudiment = Omit<Exercise, 'group' | 'level'>;

const times = (count: number, ...bars: ExerciseBar[]): ExerciseBar[] =>
  Array.from({ length: count }, () => bars).flat();
const snare = (hits: string, hands: string): ExerciseBar => ({
  snare: hits,
  hands,
});

/** For one that doesn't fit a bar, as many times as it takes to come out even. */
function acrossBars(hits: string, hands: string, count: number): ExerciseBar[] {
  const slots = 24;
  const both = hands.replaceAll(' ', '').repeat(count / 2);
  const rows = chunk([...hits.repeat(count)], slots);

  return rows.map((row, index) =>
    snare(row.join(''), both.slice(index * slots, (index + 1) * slots)),
  );
}

// The 40 of the Percussive Arts Society, as written on its own sheet, except
// that ones in 6/8 are here as triplets. Two bars each where they fit, so that
// all of one can stay in view while it goes round.
const FIRST_FIVE: Rudiment[] = [
  {
    id: 'single-stroke-roll',
    name: 'Single stroke roll',
    description: 'Hands take turns. Keep both sounding the same.',
    bpm: 80,
    bars: times(2, snare('xxxx xxxx xxxx xxxx', 'RLRL RLRL RLRL RLRL')),
  },
  {
    id: 'double-stroke-roll',
    name: 'Double stroke roll',
    description: 'Two with each hand. The second is the one that gets lost.',
    bpm: 70,
    bars: times(2, snare('xxxx xxxx xxxx xxxx', 'RRLL RRLL RRLL RRLL')),
  },
  {
    id: 'single-paradiddle',
    name: 'Single paradiddle',
    description: 'Two singles and a double, so the leading hand swaps.',
    bpm: 75,
    bars: times(2, snare('Xxxx Xxxx Xxxx Xxxx', 'RLRR LRLL RLRR LRLL')),
  },
  {
    id: 'flam',
    name: 'Flam',
    description: 'A soft stroke just before the main one, swapping hands.',
    bpm: 70,
    bars: times(2, snare('ffff', 'RLRL')),
  },
  {
    id: 'five-stroke-roll',
    name: 'Five stroke roll',
    description: 'Two quick doubles into an accent.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'xxxxX--- xxxxX--- xxxxX--- xxxxX---',
        'RRLLR--- LLRRL--- RRLLR--- LLRRL---',
      ),
    ),
  },
];
const BUILDING_UP: Rudiment[] = [
  {
    id: 'multiple-bounce-roll',
    name: 'Multiple bounce roll',
    description:
      'Press each stroke so it buzzes into the next, with no gaps. Extra bounces are fine.',
    bpm: 60,
    hasBounces: true,
    bars: times(2, snare('xx xx xx xx', 'RL RL RL RL')),
  },
  {
    id: 'drag',
    name: 'Drag',
    description:
      'Two soft bounces just before the main stroke, swapping hands.',
    bpm: 60,
    bars: times(2, snare('dddd', 'RLRL')),
  },
  {
    id: 'single-stroke-four',
    name: 'Single stroke four',
    description: 'Three quick singles into a longer fourth.',
    bpm: 60,
    bars: times(
      2,
      snare('xxxx-- xxxx-- xxxx-- xxxx--', 'RLRL-- RLRL-- RLRL-- RLRL--'),
    ),
  },
  {
    id: 'single-stroke-seven',
    name: 'Single stroke seven',
    description: 'Six quick singles that land on the next beat.',
    bpm: 60,
    bars: times(
      2,
      snare('xxxxxx x----- xxxxxx x-----', 'RLRLRL R----- LRLRLR L-----'),
    ),
  },
  {
    id: 'double-paradiddle',
    name: 'Double paradiddle',
    description: 'Four singles and a double, six to a beat.',
    bpm: 50,
    bars: times(
      2,
      snare('Xxxxxx Xxxxxx Xxxxxx Xxxxxx', 'RLRLRR LRLRLL RLRLRR LRLRLL'),
    ),
  },
  {
    id: 'triple-paradiddle',
    name: 'Triple paradiddle',
    description: 'Six singles and a double before the leading hand swaps.',
    bpm: 75,
    bars: times(2, snare('Xxxx xxxx Xxxx xxxx', 'RLRL RLRR LRLR LRLL')),
  },
  {
    id: 'paradiddle-diddle',
    name: 'Paradiddle-diddle',
    description: 'Always leads with the same hand, so practise it both ways.',
    bpm: 50,
    bars: times(
      2,
      snare('Xxxxxx Xxxxxx Xxxxxx Xxxxxx', 'RLRRLL RLRRLL RLRRLL RLRRLL'),
    ),
  },
  {
    id: 'nine-stroke-roll',
    name: 'Nine stroke roll',
    description: 'Four quick doubles into an accent on the next beat.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'xxxxxxxx X------- xxxxxxxx X-------',
        'RRLLRRLL R------- LLRRLLRR L-------',
      ),
    ),
  },
  {
    id: 'seven-stroke-roll',
    name: 'Seven stroke roll',
    description: 'Three quick doubles into an accent on the next beat.',
    bpm: 60,
    bars: times(
      1,
      snare('xxxxxx X----- xxxxxx X-----', 'RRLLRR L----- RRLLRR L-----'),
      snare('xxxxxx X----- xxxxxx X-----', 'LLRRLL R----- LLRRLL R-----'),
    ),
  },
  {
    id: 'flam-tap',
    name: 'Flam tap',
    description: 'Doubles that each start with a flam.',
    bpm: 55,
    bars: times(2, snare('FxFx FxFx FxFx FxFx', 'RRLL RRLL RRLL RRLL')),
  },
  {
    id: 'flam-accent',
    name: 'Flam accent',
    description: 'A flam to start each triplet, leading with each hand.',
    bpm: 65,
    bars: times(2, snare('Fxx Fxx Fxx Fxx', 'RLR LRL RLR LRL')),
  },
  {
    id: 'lesson-25',
    name: 'Lesson 25',
    description:
      'A drag, a tap and an accent, always leading with the same hand.',
    bpm: 60,
    bars: times(2, snare('dxX- dxX- dxX- dxX-', 'RLR- RLR- RLR- RLR-')),
  },
  {
    id: 'single-drag-tap',
    name: 'Single drag tap',
    description: 'Two soft strokes into a tap, then an accent.',
    bpm: 65,
    bars: times(2, snare('dXdX dXdX', 'RLLR RLLR')),
  },
];
const TOGETHER: Rudiment[] = [
  {
    id: 'thirteen-stroke-roll',
    name: 'Thirteen stroke roll',
    description: 'Six quick doubles into an accent.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'xxxxxxxx xxxxX--- xxxxxxxx xxxxX---',
        'RRLLRRLL RRLLR--- LLRRLLRR LLRRL---',
      ),
    ),
  },
  {
    id: 'fifteen-stroke-roll',
    name: 'Fifteen stroke roll',
    description: 'Seven quick doubles into an accent just before the beat.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'xxxxxxxx xxxxxxX- xxxxxxxx xxxxxxX-',
        'RRLLRRLL RRLLRRL- RRLLRRLL RRLLRRL-',
      ),
    ),
  },
  {
    id: 'seventeen-stroke-roll',
    name: 'Seventeen stroke roll',
    description: 'Eight quick doubles, two beats long, into an accent.',
    bpm: 50,
    bars: times(
      1,
      snare(
        'xxxxxxxx xxxxxxxx X------- --------',
        'RRLLRRLL RRLLRRLL R------- --------',
      ),
      snare(
        'xxxxxxxx xxxxxxxx X------- --------',
        'LLRRLLRR LLRRLLRR L------- --------',
      ),
    ),
  },
  {
    id: 'six-stroke-roll',
    name: 'Six stroke roll',
    description: 'Two quick doubles between an accent for each hand.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'X-xxxxX- X-xxxxX- X-xxxxX- X-xxxxX-',
        'R-LLRRL- R-LLRRL- R-LLRRL- R-LLRRL-',
      ),
    ),
  },
  {
    id: 'ten-stroke-roll',
    name: 'Ten stroke roll',
    description: 'Four quick doubles, then two accents.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'xxxxxxxx X-X----- xxxxxxxx X-X-----',
        'RRLLRRLL R-L----- RRLLRRLL R-L-----',
      ),
    ),
  },
  {
    id: 'eleven-stroke-roll',
    name: 'Eleven stroke roll',
    description: 'Five quick doubles into an accent.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'xxxxxxxx xxX----- xxxxxxxx xxX-----',
        'RRLLRRLL RRL----- RRLLRRLL RRL-----',
      ),
    ),
  },
  {
    id: 'single-dragadiddle',
    name: 'Single dragadiddle',
    description: 'A paradiddle whose first stroke is a quick double.',
    bpm: 50,
    bars: times(
      2,
      snare(
        'Xxx-x-x- Xxx-x-x- Xxx-x-x- Xxx-x-x-',
        'RRL-R-R- LLR-L-L- RRL-R-R- LLR-L-L-',
      ),
    ),
  },
  {
    id: 'drag-paradiddle-1',
    name: 'Drag paradiddle no. 1',
    description: 'An accent, then a paradiddle that starts with a drag.',
    bpm: 45,
    bars: times(
      2,
      snare('X-dxxx X-dxxx X-dxxx X-dxxx', 'R-RLRR L-LRLL R-RLRR L-LRLL'),
    ),
  },
  {
    id: 'drag-paradiddle-2',
    name: 'Drag paradiddle no. 2',
    description:
      'An accent and a drag, then a paradiddle that starts with a drag.',
    bpm: 55,
    bars: times(2, snare('X-d- dxxx X-d- dxxx', 'R-R- RLRR L-L- LRLL')),
  },
  {
    id: 'single-flammed-mill',
    name: 'Single flammed mill',
    description:
      'A paradiddle turned round, with the double first, and a flam on top.',
    bpm: 55,
    bars: times(2, snare('Fxxx Fxxx Fxxx Fxxx', 'RRLR LLRL RRLR LLRL')),
  },
  {
    id: 'swiss-army-triplet',
    name: 'Swiss Army triplet',
    description: 'A flam and two taps, always leading with the same hand.',
    bpm: 65,
    bars: times(2, snare('Fxx Fxx Fxx Fxx', 'RRL RRL RRL RRL')),
  },
  {
    id: 'flamacue',
    name: 'Flamacue',
    description:
      'A flam, with the accent on the stroke after it, and a flam to end.',
    bpm: 60,
    bars: times(2, snare('fXxx f--- fXxx f---', 'RLRL R--- LRLR L---')),
  },
];
const HARDEST: Rudiment[] = [
  {
    id: 'triple-stroke-roll',
    name: 'Triple stroke roll',
    description: 'Three with each hand, as triplets.',
    bpm: 70,
    bars: times(2, snare('xxx xxx xxx xxx', 'RRR LLL RRR LLL')),
  },
  {
    id: 'flam-paradiddle',
    name: 'Flam paradiddle',
    description: 'A paradiddle with a flam on each accent.',
    bpm: 60,
    bars: times(2, snare('Fxxx Fxxx Fxxx Fxxx', 'RLRR LRLL RLRR LRLL')),
  },
  {
    id: 'pataflafla',
    name: 'Pataflafla',
    description: 'Four strokes with a flam on the first and the last.',
    bpm: 50,
    bars: times(2, snare('FxxF FxxF FxxF FxxF', 'RLRL RLRL RLRL RLRL')),
  },
  {
    id: 'double-drag-tap',
    name: 'Double drag tap',
    description: 'Two drags by the same hand, then an accent.',
    bpm: 55,
    bars: times(2, snare('ddX ddX ddX ddX', 'RRL LLR RRL LLR')),
  },
  {
    id: 'flam-paradiddle-diddle',
    name: 'Flam paradiddle-diddle',
    description:
      'A paradiddle-diddle with a flam to start, swapping hands each time.',
    bpm: 45,
    bars: times(
      2,
      snare('Fxxxxx Fxxxxx Fxxxxx Fxxxxx', 'RLRRLL LRLLRR RLRRLL LRLLRR'),
    ),
  },
  {
    id: 'single-ratamacue',
    name: 'Single ratamacue',
    description: 'A drag to start a quick triplet, then an accent.',
    bpm: 50,
    bars: times(
      2,
      snare('dxxX-- dxxX-- dxxX-- dxxX--', 'RLRL-- LRLR-- RLRL-- LRLR--'),
    ),
  },
  {
    id: 'double-ratamacue',
    name: 'Double ratamacue',
    description:
      'A drag, then a single ratamacue, so it falls across the beats.',
    bpm: 50,
    bars: acrossBars('d--dxxX--', 'R--RLRL-- L--LRLR--', 8),
  },
  {
    id: 'triple-ratamacue',
    name: 'Triple ratamacue',
    description: 'Two drags, then a single ratamacue.',
    bpm: 50,
    bars: times(
      2,
      snare('d--d-- dxxX-- d--d-- dxxX--', 'R--R-- RLRL-- L--L-- LRLR--'),
    ),
  },
  {
    id: 'inverted-flam-tap',
    name: 'Inverted flam tap',
    description: 'A flam tap where the tap is by the other hand.',
    bpm: 50,
    bars: times(2, snare('FxFx FxFx FxFx FxFx', 'RLLR RLLR RLLR RLLR')),
  },
  {
    id: 'flam-drag',
    name: 'Flam drag',
    description: 'A flam, a quick double and a tap in each triplet.',
    bpm: 50,
    bars: times(
      2,
      snare('F-xxx- F-xxx- F-xxx- F-xxx-', 'R-LLR- L-RRL- R-LLR- L-RRL-'),
    ),
  },
];

/**
 * In the order to learn them: five to start with, then the four tiers that
 * Dr John Wooton put them in for Vic Firth, with the first tier's other two at
 * the front of the second.
 */
export const RUDIMENT_LEVELS = [
  {
    title: 'The first five',
    intro: 'What everything else is built from.',
    rudiments: FIRST_FIVE,
  },
  {
    title: 'Building up',
    intro: 'Short rolls, longer paradiddles, and the first drags.',
    rudiments: BUILDING_UP,
  },
  {
    title: 'Putting them together',
    intro: 'Longer rolls, and drags and flams within other patterns.',
    rudiments: TOGETHER,
  },
  {
    title: 'The hardest',
    intro: 'Several flams or drags in a row, at speed.',
    rudiments: HARDEST,
  },
];

export const RUDIMENTS: Exercise[] = RUDIMENT_LEVELS.flatMap(
  ({ title, rudiments }) =>
    rudiments.map((rudiment) => ({
      ...rudiment,
      group: 'Rudiments' as const,
      level: title,
    })),
);

/** What has been done with each, by its id. */
type Progress = Record<string, { isCompleted?: boolean } | undefined>;

export const rudimentAfter = (id: string): Exercise | undefined => {
  const index = RUDIMENTS.findIndex((rudiment) => rudiment.id === id);

  return index < 0 ? undefined : RUDIMENTS[index + 1];
};

/**
 * What has to be completed before `id` can be opened, if anything. One that
 * has been practised before stays open, whatever comes before it.
 */
export function lockedBehind(
  id: string,
  progress: Progress,
): Exercise | undefined {
  const index = RUDIMENTS.findIndex((rudiment) => rudiment.id === id);
  const before = RUDIMENTS[index - 1];

  return before && !progress[id] && !progress[before.id]?.isCompleted
    ? before
    : undefined;
}
