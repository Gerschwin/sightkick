import { useCallback } from 'react';
import { usePersisted } from '../usePersisted';

const NONE: string[] = [];

/** Exercises with a star, which are listed with the player's own as well. */
export function useFavouriteExercises() {
  const [favourites, setFavourites] = usePersisted(
    'exercises.favourites',
    NONE,
  );
  const toggle = useCallback(
    (exerciseId: string) =>
      setFavourites((ids) =>
        ids.includes(exerciseId)
          ? ids.filter((id) => id !== exerciseId)
          : [...ids, exerciseId],
      ),
    [setFavourites],
  );

  return { favourites, toggle };
}
