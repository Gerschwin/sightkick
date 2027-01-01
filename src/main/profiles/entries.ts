import { isEqual } from 'es-toolkit';
import { Difficulty } from 'scan-chart';
import { ScoreData } from '../../types';

/** One thing that is remembered, and when it was last changed. */
export interface Entry {
  /** Null once it has been taken away, so that other computers hear of it. */
  value: unknown;
  at: number;
}

export type Entries = Map<string, Entry>;

type Items = [id: string, item: unknown][];

/**
 * Values that hold many things. Each is kept by itself, so that what was done
 * on two computers adds up, where the last one would otherwise replace it all.
 */
const COLLECTIONS: Record<
  string,
  { split: (value: never) => Items; join: (items: Items) => unknown }
> = {
  'exercises.records': {
    split: (value: Record<string, unknown>) => Object.entries(value),
    join: (items) => Object.fromEntries(items),
  },
  'exercises.own': {
    split: (value: { id: string }[]) => value.map((item) => [item.id, item]),
    join: (items) => items.map(([, item]) => item),
  },
  'exercises.hardParts': {
    split: (value: { id: string }[]) => value.map((item) => [item.id, item]),
    join: (items) => items.map(([, item]) => item),
  },
  'exercises.favourites': {
    split: (value: string[]) => value.map((id) => [id, true]),
    join: (items) => items.map(([id]) => id),
  },
};
const VALUE = 'value:';
const ITEM = 'item:';
const RECORD = `${ITEM}exercises.records:`;
const SCORE = 'score:';

export const NAME = 'name';

export const likedKey = (song: string) => `liked:${song}`;

export const scoreKey = (song: string, difficulty: string) =>
  `${SCORE}${difficulty}:${song}`;

/** The best scores of every song that has any, by the song's key. */
export function scoresOf(
  entries: Entries,
): Map<string, Partial<Record<Difficulty, ScoreData>>> {
  const songs = new Map<string, Partial<Record<Difficulty, ScoreData>>>();

  entries.forEach(({ value }, key) => {
    if (!key.startsWith(SCORE) || value === null) {
      return;
    }

    const [difficulty, ...rest] = key.slice(SCORE.length).split(':');
    const song = rest.join(':');

    songs.set(song, {
      ...songs.get(song),
      [difficulty]: value as ScoreData,
    });
  });

  return songs;
}

const accuracyOf = ({ hitNotes = 0, totalNotes, falseHits }: ScoreData) =>
  hitNotes / Math.max(1, totalNotes + falseHits);

/** What to keep of two accounts of the same thing. */
export function pick(key: string, a: Entry, b: Entry): Entry {
  const [older, newer] = a.at <= b.at ? [a, b] : [b, a];

  if (older.value === null || newer.value === null) {
    return newer;
  }

  if (key.startsWith(SCORE)) {
    return accuracyOf(older.value as ScoreData) >
      accuracyOf(newer.value as ScoreData)
      ? older
      : newer;
  }

  if (key.startsWith(RECORD)) {
    const records = [older, newer].map(
      ({ value }) => value as { bestBpm?: number; isCompleted?: boolean },
    );
    const bests = records.flatMap(({ bestBpm }) => bestBpm ?? []);

    return {
      ...newer,
      value: {
        ...newer.value,
        ...(bests.length > 0 && { bestBpm: Math.max(...bests) }),
        ...(records.some(({ isCompleted }) => isCompleted) && {
          isCompleted: true,
        }),
      },
    };
  }

  return newer;
}

export function mergeEntries(all: Entries[]): Entries {
  const merged: Entries = new Map();

  all.forEach((entries) =>
    entries.forEach((entry, key) => {
      const existing = merged.get(key);

      merged.set(key, existing ? pick(key, existing, entry) : entry);
    }),
  );

  return merged;
}

/** What has to change in `entries` for `key` to have `value`. */
export function changesFor(
  entries: Entries,
  key: string,
  value: unknown,
): [key: string, value: unknown][] {
  const collection = Object.hasOwn(COLLECTIONS, key)
    ? COLLECTIONS[key]
    : undefined;
  const prefix = `${ITEM}${key}:`;
  const wanted = new Map(
    collection
      ? collection
          .split(value as never)
          .map(([id, item]) => [`${prefix}${id}`, item] as const)
      : [[`${VALUE}${key}`, value] as const],
  );
  const removed = collection
    ? [...entries].flatMap(([entryKey, entry]): [string, unknown][] =>
        entryKey.startsWith(prefix) &&
        entry.value !== null &&
        !wanted.has(entryKey)
          ? [[entryKey, null]]
          : [],
      )
    : [];

  return [
    ...removed,
    ...[...wanted].filter(
      ([entryKey, item]) => !isEqual(entries.get(entryKey)?.value, item),
    ),
  ];
}

/** Everything that was saved with a key, put back together. */
export function valuesOf(entries: Entries): Record<string, unknown> {
  const present = [...entries].filter(([, { value }]) => value !== null);
  const single = present.flatMap(([key, { value }]): [string, unknown][] =>
    key.startsWith(VALUE) ? [[key.slice(VALUE.length), value]] : [],
  );
  const collected = Object.entries(COLLECTIONS).flatMap(
    ([key, { join }]): [string, unknown][] => {
      const prefix = `${ITEM}${key}:`;
      const items = present.flatMap(
        ([entryKey, { value }]): Items =>
          entryKey.startsWith(prefix)
            ? [[entryKey.slice(prefix.length), value]]
            : [],
      );

      return items.length > 0 ? [[key, join(items)]] : [];
    },
  );

  return Object.fromEntries([...single, ...collected]);
}
