import { useCallback, useMemo, useState } from 'react';
import { isEqual } from 'es-toolkit';
import {
  Exercise,
  Limb,
  LIMBS,
  limbsIn,
  movesAroundKit,
} from '../../../exercises';
import { playsPerRound } from '../../hooks/useExerciseSpeed';
import { usePersisted } from '../../hooks/usePersisted';
import { calculateAccuracy } from '../../scoring';
import { LoopScore } from '../../services/engine';
import { LimbPlan } from '../../services/exercise-player';

/** When the next limb joins: once it goes well, or after so long, or never. */
export type AddLimb = 'clean' | 'rounds' | 'byHand';

export interface LimbSettings {
  addNext: AddLimb;
  rounds: number;
  order: readonly Limb[];
}

export const CLEAN_ROUNDS = 2;

// Lower than it takes to master a rudiment, as this is still learning it.
export const CLEAN_ACCURACY = 0.9;

const DEFAULTS: LimbSettings = { addNext: 'clean', rounds: 2, order: LIMBS };

interface Progress {
  limbs: Limb[];
  plays: number;
  cleanLoops: number;
  lastAccuracy?: number;
  /** Whether it went well, so the next one joins when the loop comes round. */
  isJoining: boolean;
}

const startWith = (limbs: Limb[]): Progress => ({
  limbs,
  plays: 0,
  cleanLoops: 0,
  isJoining: false,
});

/** Learning an exercise one limb at a time, until it is all there. */
export function useLimbs(exercise: Exercise) {
  const [saved, setSettings] = usePersisted<Partial<LimbSettings>>(
    'exercises.limbBuilder',
    DEFAULTS,
  );
  const settings = useMemo(() => ({ ...DEFAULTS, ...saved }), [saved]);
  const { addNext, rounds, order } = settings;
  const all = useMemo(() => {
    const used = limbsIn(exercise);

    return order.filter((limb) => used.includes(limb));
  }, [exercise, order]);
  const [progress, setProgress] = useState<Progress>();
  const limbs = progress?.limbs ?? all;
  const next = all.find((limb) => !limbs.includes(limb));
  const roundPlays = playsPerRound(exercise);
  const cleanLoopsNeeded = CLEAN_ROUNDS * roundPlays;
  const isOn = progress !== undefined;
  const isJoining = progress?.isJoining ?? false;
  const plan = useMemo<LimbPlan | undefined>(() => {
    if (!isOn) {
      return undefined;
    }

    return addNext === 'rounds'
      ? { limbs, next, plays: rounds * roundPlays }
      : { limbs, next: isJoining ? next : undefined, plays: 1 };
  }, [isOn, limbs, next, addNext, isJoining, rounds, roundPlays]);
  const onPlays = useCallback(
    (plays: number, joined?: Limb) =>
      setProgress(
        (previous) =>
          previous &&
          (joined
            ? startWith([...previous.limbs, joined])
            : { ...previous, plays }),
      ),
    [],
  );
  const canJoin = addNext === 'clean' && next !== undefined;
  const onLoop = useCallback(
    (score: LoopScore) =>
      setProgress((previous) => {
        // What was needed has been done already.
        if (!previous || previous.isJoining) {
          return previous;
        }

        // Only listening, or there is no kit.
        if (score.hitNotes + score.falseHits === 0) {
          return { ...previous, cleanLoops: 0, lastAccuracy: undefined };
        }

        const lastAccuracy = calculateAccuracy(score);
        const cleanLoops =
          lastAccuracy >= CLEAN_ACCURACY
            ? Math.min(cleanLoopsNeeded, previous.cleanLoops + 1)
            : 0;

        return {
          ...previous,
          lastAccuracy,
          cleanLoops,
          isJoining: canJoin && cleanLoops === cleanLoopsNeeded,
        };
      }),
    [canJoin, cleanLoopsNeeded],
  );

  return {
    /** Empty where there is nothing to take apart. */
    all: all.length > 1 && movesAroundKit(exercise) ? all : [],
    isOn,
    setIsOn: (value: boolean) =>
      setProgress(value ? startWith(all.slice(0, 1)) : undefined),
    limbs,
    toggle: (limb: Limb) => {
      const others = limbs.filter((other) => other !== limb);

      // There is nothing to play without any.
      if (others.length > 0) {
        setProgress(
          startWith(others.length < limbs.length ? others : [...limbs, limb]),
        );
      }
    },
    next,
    isWhole: next === undefined,
    round: Math.max(0, Math.floor((progress?.plays ?? 0) / roundPlays)),
    cleanRounds: Math.floor((progress?.cleanLoops ?? 0) / roundPlays),
    lastAccuracy: progress?.lastAccuracy,
    isJoining,
    isLastPlay:
      plan?.next !== undefined && (progress?.plays ?? 0) + 1 >= plan.plays,
    settings,
    setSettings: (changed: Partial<LimbSettings>) => {
      setSettings({ ...settings, ...changed });
      setProgress((previous) => previous && startWith(previous.limbs));
    },
    /** Starts again, with the first of them. Any not used here stay put. */
    setOrder: (limbOrder: Limb[]) => {
      if (isEqual(limbOrder, all)) {
        return;
      }

      const rest = [...limbOrder];

      setSettings({
        ...settings,
        order: order.map((limb) =>
          limbOrder.includes(limb) ? rest.shift()! : limb,
        ),
      });
      setProgress((previous) => previous && startWith(limbOrder.slice(0, 1)));
    },
    plan,
    onPlays,
    onLoop,
  };
}
