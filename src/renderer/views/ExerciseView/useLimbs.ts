import { useCallback, useMemo, useState } from 'react';
import { Exercise, Limb, limbsIn, movesAroundKit } from '../../../exercises';
import { playsPerRound } from '../../hooks/useExerciseSpeed';
import { usePersisted } from '../../hooks/usePersisted';
import { LimbPlan } from '../../services/exercise-player';

export interface LimbSettings {
  /** Whether the next limb joins by itself. */
  isAuto: boolean;
  rounds: number;
}

/** Learning an exercise one limb at a time, until it is all there. */
export function useLimbs(exercise: Exercise) {
  const all = useMemo(() => limbsIn(exercise), [exercise]);
  const [chosen, setChosen] = useState<Limb[]>();
  const [plays, setPlays] = useState(0);
  const [settings, setSettings] = usePersisted<LimbSettings>(
    'exercises.limbBuilder',
    { isAuto: true, rounds: 2 },
  );
  const { isAuto, rounds } = settings;
  const limbs = chosen ?? all;
  const next = all.find((limb) => !limbs.includes(limb));
  const roundPlays = playsPerRound(exercise);
  const plan = useMemo<LimbPlan | undefined>(
    () =>
      chosen && {
        limbs: chosen,
        next: isAuto ? next : undefined,
        plays: rounds * roundPlays,
      },
    [chosen, next, isAuto, rounds, roundPlays],
  );
  const onPlays = useCallback((count: number, joined?: Limb) => {
    setPlays(count);

    if (joined) {
      setChosen((previous) => previous && [...previous, joined]);
    }
  }, []);

  return {
    /** Empty where there is nothing to take apart. */
    all: all.length > 1 && movesAroundKit(exercise) ? all : [],
    isOn: chosen !== undefined,
    setIsOn: (isOn: boolean) => setChosen(isOn ? all.slice(0, 1) : undefined),
    limbs,
    toggle: (limb: Limb) => {
      const others = limbs.filter((other) => other !== limb);

      // There is nothing to play without any.
      if (others.length > 0) {
        setChosen(others.length < limbs.length ? others : [...limbs, limb]);
      }
    },
    next,
    isWhole: next === undefined,
    round: Math.floor(plays / roundPlays),
    isLastPlay: plan?.next !== undefined && plays + 1 >= plan.plays,
    settings,
    setSettings,
    plan,
    onPlays,
  };
}
