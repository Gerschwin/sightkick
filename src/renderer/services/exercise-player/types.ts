import { ExerciseDrum } from '../../../exercises';

export interface PlayedStroke {
  /** Seconds from the start, at normal speed. */
  time: number;
  drum: ExerciseDrum;
  isAccent: boolean;
  isGhost: boolean;
  graceNotes: number;
}
