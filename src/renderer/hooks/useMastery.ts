import { useCallback, useEffect, useRef, useState } from 'react';
import { calculateAccuracy } from '../scoring';
import { Engine } from '../services/engine';

export const LOOPS_TO_MASTER = 3;

export const MASTERY_ACCURACY = 0.95;

/** Adding steps to a speed can leave it a hair under the whole. */
const FULL_SPEED = 0.999;

interface Options {
  /** Turned off while only some of what is to be mastered is looping. */
  isCounting?: boolean;
  forgivesExtraHits?: boolean;
}

/** Keeps count of clean loops at full speed, until there are enough in a row. */
export function useMastery(
  engine: Engine | undefined,
  onMastered: () => void,
  { isCounting = true, forgivesExtraHits = false }: Options = {},
) {
  const [lastAccuracy, setLastAccuracy] = useState<number>();
  const [streak, setStreak] = useState(0);
  const streakRef = useRef(0);
  const onMasteredRef = useRef(onMastered);
  const count = useCallback((next: number) => {
    streakRef.current = next;
    setStreak(next);
  }, []);

  useEffect(() => {
    onMasteredRef.current = onMastered;
  });

  useEffect(
    () =>
      engine?.onLoop((score) => {
        // Only listening, or there is no kit.
        if (!isCounting || score.hitNotes + score.falseHits === 0) {
          setLastAccuracy(undefined);
          count(0);

          return;
        }

        const accuracy = calculateAccuracy(
          forgivesExtraHits ? { ...score, falseHits: 0 } : score,
        );
        const isClean =
          accuracy >= MASTERY_ACCURACY && score.speed >= FULL_SPEED;

        setLastAccuracy(accuracy);
        count(isClean ? Math.min(LOOPS_TO_MASTER, streakRef.current + 1) : 0);

        if (isClean && streakRef.current === LOOPS_TO_MASTER) {
          onMasteredRef.current();
        }
      }),
    [engine, count, isCounting, forgivesExtraHits],
  );

  const restart = useCallback(() => count(0), [count]);

  return { lastAccuracy, streak, restart };
}
