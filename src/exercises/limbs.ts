import { exerciseStrokes } from './chart';
import { Exercise, ExerciseStroke } from './types';

/**
 * In the order to add them: the right hand keeps time, the left sits on top of
 * it, and the foot is what the hands are the most easily thrown by.
 */
export const LIMBS = ['rightHand', 'leftHand', 'kick'] as const;

export type Limb = (typeof LIMBS)[number];

export const limbOf = ({ hand }: Pick<ExerciseStroke, 'hand'>): Limb =>
  hand === undefined ? 'kick' : hand === 'right' ? 'rightHand' : 'leftHand';

/** The limbs that have something to play, in the order to add them. */
export function limbsIn({ bars }: Pick<Exercise, 'bars'>): Limb[] {
  const used = new Set(exerciseStrokes(bars).map(limbOf));

  return LIMBS.filter((limb) => used.has(limb));
}
