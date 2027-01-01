import { useCallback, useState } from 'react';
import { isOwnExercise, OwnExercise } from '../../../exercises';
import { saveValue } from '../../services/personal-storage';

const KEY = 'exercises.own';

function read(): OwnExercise[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');

    return Array.isArray(saved) ? saved.filter(isOwnExercise) : [];
  } catch {
    return [];
  }
}

/**
 * Exercises made in the editor. Changes are saved at once, and not after the
 * next render, so that none is lost on leaving the page.
 */
export function useOwnExercises() {
  const [own, setOwn] = useState(read);
  const write = useCallback((next: OwnExercise[]) => {
    saveValue(KEY, next);
    setOwn(next);
  }, []);
  const save = useCallback(
    (exercise: OwnExercise) => {
      const saved = read();

      write(
        saved.some(({ id }) => id === exercise.id)
          ? saved.map((item) => (item.id === exercise.id ? exercise : item))
          : [...saved, exercise],
      );
    },
    [write],
  );
  const remove = useCallback(
    (exerciseId: string) => write(read().filter(({ id }) => id !== exerciseId)),
    [write],
  );

  return { own, save, remove };
}
