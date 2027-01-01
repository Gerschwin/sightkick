import { Exercise, ExerciseBar } from './types';

const times = (count: number, ...bars: ExerciseBar[]): ExerciseBar[] =>
  Array.from({ length: count }, () => bars).flat();
const snare = (hits: string, hands: string): ExerciseBar => ({
  snare: hits,
  hands,
});
const ROCK: ExerciseBar = {
  hihat: 'x-x- x-x- x-x- x-x-',
  snare: '---- x--- ---- x---',
  kick: 'x--- ---- x-x- ----',
};
const ROCK_AFTER_CRASH: ExerciseBar = {
  ...ROCK,
  crash: 'x--- ---- ---- ----',
  hihat: '--x- x-x- x-x- x-x-',
};

/** What comes before a fill, with a crash where the fill before it lands. */
export const GROOVE_BARS: ExerciseBar[] = [ROCK_AFTER_CRASH, ROCK, ROCK];

const fill = (bar: ExerciseBar): ExerciseBar[] => [...GROOVE_BARS, bar];
// Two bars each, so that all of one can stay in view while it goes round.
const RUDIMENTS: Omit<Exercise, 'group'>[] = [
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
    id: 'triple-stroke-roll',
    name: 'Triple stroke roll',
    description: 'Three with each hand, as triplets.',
    bpm: 70,
    bars: times(2, snare('xxx xxx xxx xxx', 'RRR LLL RRR LLL')),
  },
  {
    id: 'single-paradiddle',
    name: 'Single paradiddle',
    description: 'Two singles and a double, so the leading hand swaps.',
    bpm: 75,
    bars: times(2, snare('Xxxx Xxxx Xxxx Xxxx', 'RLRR LRLL RLRR LRLL')),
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
    id: 'flam',
    name: 'Flam',
    description: 'A soft stroke just before the main one, swapping hands.',
    bpm: 70,
    bars: times(2, snare('ffff', 'RLRL')),
  },
  {
    id: 'flam-accent',
    name: 'Flam accent',
    description: 'A flam to start each triplet, leading with each hand.',
    bpm: 65,
    bars: times(2, snare('Fxx Fxx Fxx Fxx', 'RLR LRL RLR LRL')),
  },
  {
    id: 'single-drag-tap',
    name: 'Single drag tap',
    description: 'Two soft strokes into a tap, then an accent.',
    bpm: 65,
    bars: times(2, snare('dXdX dXdX', 'RLLR RLLR')),
  },
];
// Their hands are tied to the drums, so that neither has to cross the other.
const KIT_RUDIMENTS: Omit<Exercise, 'group'>[] = [
  {
    id: 'singles-around-the-kit',
    name: 'Singles around the kit',
    description: 'Hands take turns, with four strokes on each drum.',
    bpm: 70,
    bars: times(2, {
      snare: 'Xxxx ---- ---- ----',
      tom1: '---- Xxxx ---- ----',
      tom2: '---- ---- Xxxx ----',
      tom3: '---- ---- ---- Xxxx',
      hands: 'RLRL RLRL RLRL RLRL',
    }),
  },
  {
    id: 'doubles-around-the-kit',
    name: 'Doubles around the kit',
    description: 'Two with each hand before moving to the next drum.',
    bpm: 60,
    bars: times(2, {
      snare: 'xxxx ---- ---- ----',
      tom1: '---- xxxx ---- ----',
      tom2: '---- ---- xxxx ----',
      tom3: '---- ---- ---- xxxx',
      hands: 'RRLL RRLL RRLL RRLL',
    }),
  },
  {
    id: 'paradiddle-toms',
    name: 'Paradiddle, accents on the toms',
    description: 'The accents move to the toms. The rest stays on the snare.',
    bpm: 65,
    bars: times(2, {
      snare: '-xxx -xxx -xxx -xxx',
      tom1: '---- X--- ---- X---',
      tom3: 'X--- ---- X--- ----',
      hands: 'RLRR LRLL RLRR LRLL',
    }),
  },
  {
    id: 'paradiddle-hats',
    name: 'Paradiddle, hi-hat and snare',
    description: 'Right on the hi-hat, left on the snare: it becomes a groove.',
    bpm: 70,
    bars: times(2, {
      hihat: 'x-xx -x-- x-xx -x--',
      snare: '-x-- X-xx -x-- X-xx',
      kick: 'x--- ---- x--- ----',
      hands: 'RLRR LRLL RLRR LRLL',
    }),
  },
  {
    id: 'six-stroke-roll-toms',
    name: 'Six stroke roll, accents on the toms',
    description: 'Doubles on the snare between an accent for each hand.',
    bpm: 50,
    bars: times(2, {
      snare: '-xxxx- -xxxx- -xxxx- -xxxx-',
      tom1: '-----X -----X -----X -----X',
      tom3: 'X----- X----- X----- X-----',
      hands: 'RLLRRL RLLRRL RLLRRL RLLRRL',
    }),
  },
];
const GROOVES: Omit<Exercise, 'group'>[] = [
  {
    id: 'basic-rock',
    name: 'Basic rock',
    description: 'Eighths on the hi-hat, snare on 2 and 4.',
    bpm: 80,
    bars: times(4, {
      hihat: 'xx xx xx xx',
      snare: '-- x- -- x-',
      kick: 'x- -- x- --',
    }),
  },
  {
    id: 'rock-two-kicks',
    name: 'Rock with an extra kick',
    description: 'A second kick on the & of 3.',
    bpm: 85,
    bars: times(4, {
      hihat: 'xx xx xx xx',
      snare: '-- x- -- x-',
      kick: 'x- -- xx --',
    }),
  },
  {
    id: 'four-on-the-floor',
    name: 'Four on the floor',
    description: 'The kick on every beat, hi-hat in between.',
    bpm: 110,
    bars: times(4, {
      hihat: '-x -x -x -x',
      snare: '-- x- -- x-',
      kick: 'x- x- x- x-',
    }),
  },
  {
    id: 'pushed-kick',
    name: 'Pushed kick',
    description: 'The kick comes early, just before beat 3.',
    bpm: 90,
    bars: times(4, {
      hihat: 'xx xx xx xx',
      snare: '-- x- -- x-',
      kick: 'x- -x -x --',
    }),
  },
  {
    id: 'sixteenth-hats',
    name: 'Sixteenths, two hands',
    description: 'Both hands on the hi-hat. The right drops to the snare.',
    bpm: 75,
    bars: times(4, {
      hihat: 'xxxx -xxx xxxx -xxx',
      snare: '---- x--- ---- x---',
      kick: 'x--- ---- x-x- ----',
      hands: 'RLRL RLRL RLRL RLRL',
    }),
  },
  {
    id: 'sixteenth-kicks',
    name: 'Sixteenth kicks',
    description: 'Kicks that fall between the hi-hats.',
    bpm: 75,
    bars: times(4, {
      hihat: 'x-x- x-x- x-x- x-x-',
      snare: '---- x--- ---- x---',
      kick: 'x--x --x- --x- ----',
    }),
  },
  {
    id: 'ghost-notes',
    name: 'Funk with ghost notes',
    description: 'Very soft snare taps around a strong 2 and 4.',
    bpm: 75,
    bars: times(4, {
      hihat: 'x-x- x-x- x-x- x-x-',
      snare: '---- X--g -g-- X--g',
      kick: 'x-x- ---- --x- ----',
    }),
  },
  {
    id: 'shuffle',
    name: 'Shuffle',
    description: 'The first and last of each triplet.',
    bpm: 90,
    bars: times(4, {
      hihat: 'x-x x-x x-x x-x',
      snare: '--- x-- --- x--',
      kick: 'x-- --- x-- ---',
    }),
  },
  {
    id: 'half-time',
    name: 'Half-time',
    description: 'One snare, on beat 3. It feels half as fast.',
    bpm: 110,
    bars: times(4, {
      hihat: 'xx xx xx xx',
      snare: '-- -- x- --',
      kick: 'x- -x -- --',
    }),
  },
  {
    id: 'ride-groove',
    name: 'Ride groove',
    description: 'The rock beat on the ride, with a crash to start.',
    bpm: 90,
    bars: [
      {
        crash: 'x- -- -- --',
        ride: '-x xx xx xx',
        snare: '-- x- -- x-',
        kick: 'x- -- xx --',
      },
      ...times(3, {
        ride: 'xx xx xx xx',
        snare: '-- x- -- x-',
        kick: 'x- -- xx --',
      }),
    ],
  },
];
const FILLS: Omit<Exercise, 'group'>[] = [
  {
    id: 'snare-beat-four',
    name: 'One beat on the snare',
    description: 'Groove to beat 4, then four on the snare.',
    bpm: 80,
    bars: fill({
      hihat: 'x-x- x-x- x-x- ----',
      snare: '---- x--- ---- xxxx',
      kick: 'x--- ---- x-x- ----',
      hands: '---- ---- ---- RLRL',
    }),
  },
  {
    id: 'two-beat-snare-tom',
    name: 'Two beats, snare to tom',
    description: 'Four on the snare and four on the high tom.',
    bpm: 80,
    bars: fill({
      hihat: 'x-x- x-x- ---- ----',
      snare: '---- x--- xxxx ----',
      tom1: '---- ---- ---- xxxx',
      kick: 'x--- ---- ---- ----',
      hands: '---- ---- RLRL RLRL',
    }),
  },
  {
    id: 'eighths-down-the-kit',
    name: 'Eighths down the kit',
    description: 'Two on each drum, from the snare to the floor tom.',
    bpm: 90,
    bars: fill({
      snare: 'xx -- -- --',
      tom1: '-- xx -- --',
      tom2: '-- -- xx --',
      tom3: '-- -- -- xx',
      hands: 'RL RL RL RL',
    }),
  },
  {
    id: 'sixteenths-down-the-kit',
    name: 'Sixteenths down the kit',
    description: 'The classic. Four on each drum.',
    bpm: 75,
    bars: fill({
      snare: 'xxxx ---- ---- ----',
      tom1: '---- xxxx ---- ----',
      tom2: '---- ---- xxxx ----',
      tom3: '---- ---- ---- xxxx',
      hands: 'RLRL RLRL RLRL RLRL',
    }),
  },
  {
    id: 'triplets-down-the-kit',
    name: 'Triplets down the kit',
    description: 'Three on each drum, so the leading hand swaps.',
    bpm: 80,
    bars: fill({
      snare: 'xxx --- --- ---',
      tom1: '--- xxx --- ---',
      tom2: '--- --- xxx ---',
      tom3: '--- --- --- xxx',
      hands: 'RLR LRL RLR LRL',
    }),
  },
  {
    id: 'hand-foot-triplets',
    name: 'Hands and foot triplets',
    description: 'Right, left, kick, moving around the toms.',
    bpm: 75,
    bars: fill({
      snare: 'xx- -x- -x- -x-',
      tom1: '--- x-- --- ---',
      tom2: '--- --- x-- ---',
      tom3: '--- --- --- x--',
      kick: '--x --x --x --x',
      hands: 'RL- RL- RL- RL-',
    }),
  },
  {
    id: 'paradiddle-fill',
    name: 'Paradiddle fill',
    description: 'Paradiddles with the accents on the toms.',
    bpm: 70,
    bars: fill({
      snare: '-xxx -xxx -xxx -xxx',
      tom1: '---- X--- ---- X---',
      tom3: 'X--- ---- X--- ----',
      hands: 'RLRR LRLL RLRR LRLL',
    }),
  },
  {
    id: 'flam-fill',
    name: 'Flam fill',
    description: 'Flams on the beat, with a run of sixteenths to finish.',
    bpm: 80,
    bars: fill({
      snare: 'F--- F--- F--- xx--',
      tom3: '---- ---- ---- --xx',
      hands: 'R--- R--- R--- RLRL',
    }),
  },
];

export const EXERCISES: Exercise[] = [
  ...RUDIMENTS.map((exercise) => ({
    ...exercise,
    group: 'Rudiments' as const,
  })),
  ...KIT_RUDIMENTS.map((exercise) => ({
    ...exercise,
    group: 'Rudiments around the kit' as const,
  })),
  ...GROOVES.map((exercise) => ({ ...exercise, group: 'Grooves' as const })),
  ...FILLS.map((exercise) => ({ ...exercise, group: 'Fills' as const })),
];

export const findExercise = (id: string | undefined): Exercise | undefined =>
  EXERCISES.find((exercise) => exercise.id === id);
