import { useCallback, useMemo } from 'react';
import {
  addGraceNotes,
  BAR_TICKS,
  Exercise,
  exerciseChart,
  exerciseHandHints,
  exerciseHandLabels,
  exerciseStrokes,
  RESOLUTION,
} from '../../../exercises';
import { SheetMusicExtras } from '../../hooks/useSheetMusic';
import { AudioPlayerFactory } from '../../services/audio-player';
import { ExercisePlayer } from '../../services/exercise-player';

/** Bars drawn past the end, so that a scrolling staff shows the way round. */
const BARS_AHEAD = 2;

/** The exercise as the sheet music and the engine want it. */
export function useExerciseMusic(
  exercise: Exercise,
  isScrolling: boolean,
  initialSpeed: () => number,
) {
  const sheet = useMemo(() => {
    const bars = [
      ...exercise.bars,
      ...(isScrolling ? exercise.bars.slice(0, BARS_AHEAD) : []),
    ];
    const strokes = exerciseStrokes(bars);
    const handLabels = exerciseHandLabels(bars, strokes);
    const extras: SheetMusicExtras = {
      handHints: exerciseHandHints(strokes),
      handLabels: handLabels.size > 0 ? handLabels : undefined,
      amend: (measures) => addGraceNotes(measures, strokes),
    };

    return { fileData: exerciseChart(exercise, strokes), extras };
  }, [exercise, isScrolling]);
  const createPlayer = useCallback<AudioPlayerFactory>(
    (_tracks, onEnded) => {
      const secondsPerTick = 60 / exercise.bpm / RESOLUTION;
      const player = new ExercisePlayer(
        exerciseStrokes(exercise.bars).map(({ tick, ...stroke }) => ({
          ...stroke,
          time: tick * secondsPerTick,
        })),
        exercise.bars.length * BAR_TICKS * secondsPerTick,
        onEnded,
      );

      player.setPlaybackSpeed(initialSpeed());

      return player;
    },
    [exercise, initialSpeed],
  );

  return { ...sheet, createPlayer };
}
