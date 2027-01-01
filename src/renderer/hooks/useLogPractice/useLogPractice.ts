import { useEffect, useRef } from 'react';
import { PracticeLogEntry } from '../../../types';

const MIN_SECONDS = 5;

export function logPractice(entry: PracticeLogEntry): void {
  window.electron.ipcRenderer.sendMessage('log-practice', entry);
}

type Practised =
  | Omit<Extract<PracticeLogEntry, { kind: 'exercise' }>, 'seconds'>
  | Omit<Extract<PracticeLogEntry, { kind: 'part' }>, 'seconds'>
  | Omit<Extract<PracticeLogEntry, { kind: 'song' }>, 'seconds'>;

/** Keeps a record of each stretch of playing, to show progress from later. */
export function useLogPractice(
  isPlaying: boolean,
  practised: Practised | undefined,
): void {
  const practisedRef = useRef(practised);

  useEffect(() => {
    practisedRef.current = practised;
  });

  useEffect(() => {
    if (!isPlaying) {
      return undefined;
    }

    const startedAt = performance.now();

    return () => {
      const seconds = Math.round((performance.now() - startedAt) / 1000);

      if (practisedRef.current && seconds >= MIN_SECONDS) {
        logPractice({ ...practisedRef.current, seconds });
      }
    };
  }, [isPlaying]);
}
