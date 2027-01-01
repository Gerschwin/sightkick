import { useCallback, useMemo } from 'react';
import {
  completeMeasures,
  Exercise,
  exerciseChart,
  exerciseHandHints,
  exerciseHandLabels,
  exerciseStrokes,
} from '../../../exercises';
import { SheetMusicExtras } from '../../hooks/useSheetMusic';
import { AudioPlayerFactory } from '../../services/audio-player';
import { ExercisePlayer, playedStrokes } from '../../services/exercise-player';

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
) {
  const sheet = useMemo(() => {
    const bars = [
      ...written.bars,
      ...(isScrolling ? written.bars.slice(0, BARS_AHEAD) : []),
    ];
    const strokes = exerciseStrokes(bars);
    const handLabels = exerciseHandLabels(bars, strokes);
    const extras: SheetMusicExtras = {
      handHints: exerciseHandHints(strokes),
      handLabels: handLabels.size > 0 ? handLabels : undefined,
      amend: (measures) => completeMeasures(measures, strokes),
    };

    return { fileData: exerciseChart(written, strokes), extras, strokes };
  }, [written, isScrolling]);
  const createPlayer = useCallback<AudioPlayerFactory>(
    (_tracks, onEnded) => {
      const { strokes, duration } = playedStrokes(exercise.bars, exercise.bpm);
      const player = new ExercisePlayer(strokes, duration, onEnded);

      player.setPlaybackSpeed(initialSpeed());

      return player;
    },
    [exercise, initialSpeed],
  );

  return { ...sheet, createPlayer };
}
