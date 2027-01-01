import { Hand } from '../chart-parser/sticking';

export const EXERCISE_GROUPS = [
  'My exercises',
  'Rudiments',
  'Rudiments around the kit',
  'Grooves',
  'Fills',
] as const;

export type ExerciseGroup = (typeof EXERCISE_GROUPS)[number];

export const EXERCISE_DRUMS = [
  'crash',
  'hihat',
  'ride',
  'tom1',
  'tom2',
  'snare',
  'tom3',
  'kick',
] as const;

export type ExerciseDrum = (typeof EXERCISE_DRUMS)[number];

/**
 * A bar as one row of characters per drum, all the same length, so a character
 * is an equal share of the bar, or of its beat if `beats` is there. Spaces are
 * only for reading.
 *
 * `x` hit, `X` accent, `g` ghost note, `f` flam, `F` accented flam, `d` drag,
 * `D` accented drag, `-` nothing.
 */
export interface ExerciseBar extends Partial<Record<ExerciseDrum, string>> {
  /**
   * `R` or `L` for each character. Where it is missing or `-`, cymbals are
   * played by the right hand and drums by the left.
   */
  hands?: string;
  /** How many characters each beat has, where they aren't all the same. */
  beats?: number[];
}

export interface Exercise {
  id: string;
  group: ExerciseGroup;
  name: string;
  description: string;
  /** The speed it starts at until the player picks their own. */
  bpm: number;
  bars: ExerciseBar[];
  /** Which part of its group it is in, where that is in parts. */
  level?: string;
  /** Each stroke bounces, so that more hits than are written is right. */
  hasBounces?: boolean;
  /** Made in the editor, whichever group it is in. */
  isOwn?: boolean;
}

/** An exercise made in the editor, as it is saved. */
export interface OwnExercise extends Pick<Exercise, 'id' | 'name' | 'bpm'> {
  /** Without spaces, and with `hands` always there. */
  bars: ExerciseBar[];
  /** Whether three bars of groove come first, as in the fills. */
  hasGroove: boolean;
  /** Where it is listed: with the rest of the player's own if not chosen. */
  group?: ExerciseGroup;
}

export interface ExerciseStroke {
  tick: number;
  drum: ExerciseDrum;
  /** Missing for the kick. */
  hand?: Hand;
  isAccent: boolean;
  isGhost: boolean;
  /** Quiet strokes just before this one, by the other hand. */
  graceNotes: number;
}
