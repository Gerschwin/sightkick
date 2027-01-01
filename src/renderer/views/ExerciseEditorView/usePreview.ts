import { useCallback, useEffect, useRef, useState } from 'react';
import { ExerciseBar } from '../../../exercises';
import { usePersisted } from '../../hooks/usePersisted';
import { ExercisePlayer, playedStrokes } from '../../services/exercise-player';

// The music is written out at one speed and played at another, so that changing
// the speed doesn't move it from where it is.
const WRITTEN_BPM = 100;
const ignore = () => {};

/**
 * Plays `bars` round and round, taking in changes as they are made.
 * `onPosition` gets the place in bars on every frame, or nothing once stopped.
 */
export function usePreview(
  bars: ExerciseBar[],
  bpm: number,
  onPosition: (position: number | undefined) => void,
) {
  const [masterVolume] = usePersisted('settings.masterVolume', 100);
  const [player, setPlayer] = useState<ExercisePlayer>();
  const onPositionRef = useRef(onPosition);

  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);

  useEffect(() => {
    const { strokes, duration } = playedStrokes(bars, WRITTEN_BPM);

    player?.setMusic(strokes, duration);
  }, [player, bars]);

  useEffect(() => {
    player?.setPlaybackSpeed(bpm / WRITTEN_BPM);
  }, [player, bpm]);

  useEffect(() => {
    if (!player) {
      return undefined;
    }

    const barSeconds = (60 / WRITTEN_BPM) * 4;
    let frame = 0;
    const follow = () => {
      onPositionRef.current(player.currentTime / barSeconds);
      frame = requestAnimationFrame(follow);
    };

    follow();

    return () => {
      cancelAnimationFrame(frame);
      onPositionRef.current(undefined);
      player.destroy();
    };
  }, [player]);

  const toggle = useCallback(() => {
    if (player) {
      setPlayer(undefined);

      return;
    }

    const { strokes, duration } = playedStrokes(bars, WRITTEN_BPM);
    const next = new ExercisePlayer(strokes, duration, ignore);

    next.setMasterVolume(masterVolume / 100);
    next.setPlaybackSpeed(bpm / WRITTEN_BPM);
    next.setLoop({ start: 0, end: duration });
    next.start();
    setPlayer(next);
  }, [player, bars, bpm, masterVolume]);

  return { isPlaying: player !== undefined, toggle };
}
