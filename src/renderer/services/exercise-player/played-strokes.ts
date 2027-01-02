import {
  BAR_TICKS,
  ExerciseBar,
  exerciseStrokes,
  limbOf,
  RESOLUTION,
} from '../../../exercises';
import { PlayedStroke } from './types';

/** What the player needs to play `bars`, in seconds at `bpm`. */
export function playedStrokes(
  bars: ExerciseBar[],
  bpm: number,
): { strokes: PlayedStroke[]; duration: number } {
  const secondsPerTick = 60 / bpm / RESOLUTION;

  return {
    strokes: exerciseStrokes(bars).map(({ tick, ...stroke }) => ({
      ...stroke,
      limb: limbOf(stroke),
      time: tick * secondsPerTick,
    })),
    duration: bars.length * BAR_TICKS * secondsPerTick,
  };
}
