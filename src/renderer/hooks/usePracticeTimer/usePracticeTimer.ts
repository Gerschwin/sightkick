import { useCallback, useEffect, useRef, useState } from 'react';
import { usePersisted } from '../usePersisted';

export const MAX_TIMER_MINUTES = 60;

const TICK_MS = 200;

export interface TimerSettings {
  isOn: boolean;
  minutes: number;
}

/**
 * Counts down the time spent playing, and calls `onDone` when it runs out.
 * Playing again after that starts it over.
 */
export function usePracticeTimer(isPlaying: boolean, onDone: () => void) {
  const [settings, setSettings] = usePersisted<TimerSettings>(
    'exercises.timer',
    { isOn: false, minutes: 5 },
  );
  const { isOn, minutes } = settings;
  const fullMs = minutes * 60_000;
  const leftRef = useRef(fullMs);
  const [secondsLeft, setSecondsLeft] = useState(minutes * 60);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const changeSettings = useCallback(
    (next: TimerSettings) => {
      leftRef.current = next.minutes * 60_000;
      setSecondsLeft(next.minutes * 60);
      setSettings(next);
    },
    [setSettings],
  );

  useEffect(() => {
    if (!isOn || !isPlaying) {
      return undefined;
    }

    const startedAt = performance.now();
    const leftAtStart = leftRef.current > 0 ? leftRef.current : fullMs;
    const update = () => {
      const left = Math.max(0, leftAtStart - (performance.now() - startedAt));

      leftRef.current = left;
      setSecondsLeft(Math.ceil(left / 1000));

      if (left === 0) {
        clearInterval(interval);
        onDoneRef.current();
      }
    };
    const interval = setInterval(update, TICK_MS);

    update();

    return () => clearInterval(interval);
  }, [isOn, isPlaying, fullMs]);

  return { settings, setSettings: changeSettings, secondsLeft };
}
