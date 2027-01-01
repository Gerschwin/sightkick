import { saveValue } from '../../services/personal-storage';
import { usePersisted } from '../usePersisted';

export interface ExerciseRecord {
  /** The speed the player last chose. */
  bpm?: number;
  /** The fastest they have kept going for a whole round. */
  bestBpm?: number;
  /** Where the speed builder stops. */
  targetBpm?: number;
  /** Played cleanly enough to go on to the next rudiment. */
  isCompleted?: boolean;
}

const KEY = 'exercises.records';

export function useExerciseRecords() {
  return usePersisted<Record<string, ExerciseRecord>>(KEY, {});
}

/** Starts a record for something new, from a page that doesn't show any. */
export function startExerciseRecord(id: string, record: ExerciseRecord): void {
  saveValue(KEY, {
    ...JSON.parse(localStorage.getItem(KEY) ?? '{}'),
    [id]: record,
  });
}
