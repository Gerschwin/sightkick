import { useCallback, useState } from 'react';
import { Difficulty } from 'scan-chart';
import { PracticeRange } from '../../types';
import { saveValue } from '../../services/personal-storage';

/** Some bars of a song to work on until they are mastered. */
export interface HardPart extends PracticeRange {
  id: string;
  name: string;
  /** What the song is known by on every computer. */
  song: string;
  difficulty: Difficulty;
  isMastered?: boolean;
}

const KEY = 'exercises.hardParts';

function isHardPart(value: unknown): value is HardPart {
  const part = value as Partial<HardPart> | null;

  return (
    typeof part?.id === 'string' &&
    typeof part.name === 'string' &&
    typeof part.song === 'string' &&
    typeof part.difficulty === 'string' &&
    Number.isInteger(part.start) &&
    Number.isInteger(part.end)
  );
}

function read(): HardPart[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');

    return Array.isArray(saved) ? saved.filter(isHardPart) : [];
  } catch {
    return [];
  }
}

/** As it is counted on the staff, where the first bar is 1. */
export const describeBars = ({ start, end }: PracticeRange) =>
  start === end ? `bar ${start + 1}` : `bars ${start + 1}–${end + 1}`;

/** Saved at once, so that none is lost on leaving the page. */
export function useHardParts() {
  const [parts, setParts] = useState(read);
  const write = useCallback((next: HardPart[]) => {
    saveValue(KEY, next);
    setParts(next);
  }, []);
  const save = useCallback(
    (part: HardPart) => {
      const saved = read();

      write(
        saved.some(({ id }) => id === part.id)
          ? saved.map((item) => (item.id === part.id ? part : item))
          : [...saved, part],
      );
    },
    [write],
  );
  const remove = useCallback(
    (partId: string) => write(read().filter(({ id }) => id !== partId)),
    [write],
  );

  return { parts, save, remove };
}
