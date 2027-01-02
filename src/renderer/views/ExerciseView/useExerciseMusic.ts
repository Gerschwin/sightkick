import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  BAR_TICKS,
  completeMeasures,
  Exercise,
  exerciseChart,
  exerciseHandHints,
  exerciseHandLabels,
  exerciseStrokes,
  Limb,
  limbOf,
} from '../../../exercises';
import { SheetMusicExtras } from '../../hooks/useSheetMusic';
import { AudioPlayerFactory } from '../../services/audio-player';
import {
  ExercisePlayer,
  LimbPlan,
  playedStrokes,
} from '../../services/exercise-player';

/** Bars past the end, for the kit and a scrolling staff to show the way round. */
const BARS_AHEAD = 2;

/**
 * The exercise as the sheet music and the engine want it. `written` is the one
 * to read, which only differs in its hands: they make no difference to the
 * sound, so changing them doesn't stop the music.
 */
export function useExerciseMusic(
  exercise: Exercise,
  written: Exercise,
  isScrolling: boolean,
  initialSpeed: () => number,
  limbs: {
    limbs: Limb[];
    next?: Limb;
    /** Whether the next one joins when this time through is over. */
    isLastPlay: boolean;
    plan: LimbPlan | undefined;
    onPlays: (plays: number, joined?: Limb) => void;
  },
) {
  const { limbs: shown, next, isLastPlay, plan, onPlays } = limbs;
  const joining = isLastPlay ? next : undefined;
  const playerRef = useRef<ExercisePlayer>(undefined);
  const planRef = useRef(plan);

  useEffect(() => {
    planRef.current = plan;
    playerRef.current?.setLimbPlan(plan);
  }, [plan]);

  const sheet = useMemo(() => {
    const bars = [
      ...written.bars,
      ...(isScrolling ? written.bars.slice(0, BARS_AHEAD) : []),
    ];
    // What comes round next is for reading ahead, so it shows who joins then.
    const strokes = exerciseStrokes(bars).filter((stroke) => {
      const limb = limbOf(stroke);

      return (
        shown.includes(limb) ||
        (limb === joining && stroke.tick >= written.bars.length * BAR_TICKS)
      );
    });
    const handLabels = exerciseHandLabels(bars, strokes);
    const extras: SheetMusicExtras = {
      handHints: exerciseHandHints(strokes),
      handLabels: handLabels.size > 0 ? handLabels : undefined,
      amend: (measures) => completeMeasures(measures, strokes),
    };

    return {
      fileData: exerciseChart(written, strokes, bars.length),
      extras,
      strokes,
    };
  }, [written, isScrolling, shown, joining]);
  const createPlayer = useCallback<AudioPlayerFactory>(
    (_tracks, onEnded) => {
      const { strokes, duration } = playedStrokes(exercise.bars, exercise.bpm);
      const player = new ExercisePlayer(strokes, duration, onEnded, onPlays);

      player.setPlaybackSpeed(initialSpeed());
      player.setLimbPlan(planRef.current);
      playerRef.current = player;

      return player;
    },
    [exercise, initialSpeed, onPlays],
  );

  return { ...sheet, createPlayer };
}
