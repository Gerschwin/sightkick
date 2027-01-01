import { usePersisted } from '../usePersisted';

export interface ExerciseRecord {
  /** The speed the player last chose. */
  bpm?: number;
  /** The fastest they have kept going for a whole round. */
  bestBpm?: number;
  /** Where the speed builder stops. */
  targetBpm?: number;
}

export function useExerciseRecords() {
  return usePersisted<Record<string, ExerciseRecord>>('exercises.records', {});
}
