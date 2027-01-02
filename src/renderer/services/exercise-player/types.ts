import { ExerciseDrum, Limb } from '../../../exercises';

export interface PlayedStroke {
  /** Seconds from the start, at normal speed. */
  time: number;
  drum: ExerciseDrum;
  limb?: Limb;
  isAccent: boolean;
  isGhost: boolean;
  graceNotes: number;
}

/** Which limbs to play, and when another one joins them. */
export interface LimbPlan {
  limbs: Limb[];
  next?: Limb;
  /** How many times to play it all before then. */
  plays: number;
}
