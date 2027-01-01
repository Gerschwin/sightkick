import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { Difficulty } from 'scan-chart';
import {
  OpenProfile,
  PracticeHistoryEntry,
  PracticeLogEntry,
  ProfileListing,
  ScoreData,
  Song,
  StorageSchema,
} from '../../types';
import { toSong } from '../util';
import {
  changesFor,
  Entries,
  Entry,
  likedKey,
  mergeEntries,
  NAME,
  pick,
  scoreKey,
  scoresOf,
  valuesOf,
} from './entries';

interface Store {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}

interface ActiveProfile {
  id: string;
  /** What this computer has saved, which is all it ever writes. */
  mine: Entries;
  /** That with what other computers have saved. */
  all: Entries;
}

export const FOLDER_NAME = 'SightKick profiles';

const HISTORY = '.history.jsonl';
const UNREADABLE = 'Damaged profile';
const SAVE_DELAY_MS = 500;
const isMissing = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === 'ENOENT';

/**
 * Songs have a different id on every computer, so what is remembered about one
 * goes by what it is.
 */
export function songKey({
  name,
  artist,
  charter,
  dir,
}: Pick<Song, 'name' | 'artist' | 'charter' | 'dir'>): string {
  return [name.trim() || path.basename(dir), artist, charter]
    .map((part) => part.trim().toLowerCase())
    .join('|');
}

function readEntries(file: string): Entries {
  let text: string;

  try {
    text = fs.readFileSync(file, 'utf-8');
  } catch (error) {
    // Anything else could be a file that is there but not to be had just now,
    // and starting afresh would write over it.
    if (isMissing(error)) {
      return new Map();
    }

    throw error;
  }

  const entries = (JSON.parse(text) as { entries?: Record<string, Entry> })
    .entries;

  return new Map(
    Object.entries(entries ?? {}).filter(
      ([, entry]) => typeof entry?.at === 'number' && 'value' in entry,
    ),
  );
}

/** Nothing for a line that is only half there, as while it is being synced. */
function parseHistoryLine(line: string): PracticeHistoryEntry | undefined {
  try {
    const entry = JSON.parse(line) as PracticeHistoryEntry;

    return Number.isNaN(Date.parse(entry.at)) ? undefined : entry;
  } catch {
    return undefined;
  }
}

/** In one go, so that it is never half there. */
function writeEntries(file: string, entries: Entries): void {
  const temporary = `${file}.tmp`;

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    temporary,
    JSON.stringify({ version: 1, entries: Object.fromEntries(entries) }),
  );
  fs.renameSync(temporary, file);
}

/**
 * Who plays here, and what is remembered for each of them.
 *
 * Every computer has its own file in a profile's folder, and they are put
 * together when it is opened. A folder that is kept in sync can then be used
 * from several computers without one writing over another.
 */
export class Profiles {
  private active: ActiveProfile | undefined;

  private timer: NodeJS.Timeout | undefined;

  constructor(
    private store: Store,
    private localFolder: string,
    private onSaveFailed: (error: unknown) => void = () => {},
  ) {}

  private get syncedFolder(): string | undefined {
    return (this.store.get('profilesFolder') as string | null) ?? undefined;
  }

  private get folder(): string {
    return this.syncedFolder ?? this.localFolder;
  }

  private get computerId(): string {
    const saved = this.store.get('computerId') as string | undefined;

    if (saved) {
      return saved;
    }

    const id = randomUUID();

    this.store.set('computerId', id);

    return id;
  }

  private fileFor(id: string, folder = this.folder): string {
    return path.join(folder, id, `${this.computerId}.json`);
  }

  private idsIn(folder: string): string[] {
    try {
      return fs
        .readdirSync(folder, { withFileTypes: true })
        .filter((item) => item.isDirectory())
        .map(({ name }) => name);
    } catch (error) {
      if (isMissing(error)) {
        return [];
      }

      throw error;
    }
  }

  private filesIn(id: string, folder: string): string[] {
    return fs
      .readdirSync(path.join(folder, id))
      .filter((name) => name.endsWith('.json'))
      .map((name) => path.join(folder, id, name));
  }

  private readAll(id: string, folder = this.folder): Entries {
    const mine = this.fileFor(id, folder);

    return mergeEntries(
      this.filesIn(id, folder).map((file) => {
        try {
          return readEntries(file);
        } catch (error) {
          // Another computer's may still be on its way.
          if (file === mine) {
            throw error;
          }

          return new Map();
        }
      }),
    );
  }

  private namesIn(folder: string): { id: string; name: string }[] {
    return this.idsIn(folder)
      .flatMap((id) => {
        let name: unknown;

        try {
          name = this.readAll(id, folder).get(NAME)?.value;
        } catch {
          // Opening it says what is wrong, and nobody else is kept out.
          name = UNREADABLE;
        }

        return typeof name === 'string' ? [{ id, name }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private requireKnown(id: string): void {
    if (!this.idsIn(this.folder).includes(id)) {
      throw new Error('That profile is no longer there.');
    }
  }

  list(): ProfileListing {
    const isFolderMissing =
      this.syncedFolder !== undefined && !fs.existsSync(this.syncedFolder);

    return {
      profiles: isFolderMissing ? [] : this.namesIn(this.folder),
      syncedFolder: this.syncedFolder,
      isFolderMissing,
      lastId: this.store.get('lastProfile') as string | undefined,
    };
  }

  /** With `existing`, it starts with what was saved before there were any. */
  create(name: string, existing?: Record<string, unknown>): string {
    const id = randomUUID();
    const entries: Entries = new Map();
    const at = Date.now();
    const set = (key: string, value: unknown) => {
      const entry = { value, at };
      const previous = entries.get(key);

      entries.set(key, previous ? pick(key, previous, entry) : entry);
    };

    set(NAME, name);

    if (existing) {
      Object.entries(existing).forEach(([key, value]) =>
        changesFor(entries, key, value).forEach((change) => set(...change)),
      );

      const songs = (this.store.get('songs') ?? {}) as StorageSchema['songs'];

      Object.values(songs).forEach((stored) => {
        const key = songKey(toSong(stored));

        if (stored.liked) {
          set(likedKey(key), true);
        }

        Object.entries(stored.scoreData ?? {}).forEach(([difficulty, score]) =>
          set(scoreKey(key, difficulty), score),
        );
      });
    }

    writeEntries(this.fileFor(id), entries);

    return id;
  }

  open(id: string): OpenProfile {
    this.flush();
    this.requireKnown(id);

    const all = this.readAll(id);

    this.active = { id, mine: readEntries(this.fileFor(id)), all };
    this.store.set('lastProfile', id);

    return {
      id,
      name: String(all.get(NAME)?.value ?? ''),
      values: valuesOf(all),
    };
  }

  rename(id: string, name: string): void {
    this.flush();
    this.requireKnown(id);

    const file = this.fileFor(id);
    const entries = readEntries(file);

    entries.set(NAME, {
      value: name,
      at: Math.max(Date.now(), (this.readAll(id).get(NAME)?.at ?? 0) + 1),
    });
    writeEntries(file, entries);
    this.active = undefined;
  }

  /** Forgets about a profile, and says which folder is to be thrown away. */
  release(id: string): string {
    this.flush();
    this.requireKnown(id);
    this.active = undefined;

    return path.join(this.folder, id);
  }

  /** Keeps profiles somewhere else, adding them to any already there. */
  moveTo(parent: string | undefined): void {
    this.flush();

    const from = this.folder;
    const to =
      parent === undefined
        ? this.localFolder
        : path.basename(parent) === FOLDER_NAME
        ? parent
        : path.join(parent, FOLDER_NAME);

    if (path.resolve(from) !== path.resolve(to)) {
      fs.mkdirSync(to, { recursive: true });

      const there = this.namesIn(to);

      this.namesIn(from).forEach(({ id, name }) => {
        // The same name on two computers is the same person.
        const match =
          there.find((item) => item.id === id) ??
          there.find((item) => item.name.toLowerCase() === name.toLowerCase());

        this.copyProfile(path.join(from, id), path.join(to, match?.id ?? id));
      });
    }

    this.active = undefined;
    this.store.set('profilesFolder', parent === undefined ? null : to);
  }

  /** For when a synced folder can't be reached. */
  useThisComputer(): void {
    this.active = undefined;
    this.store.set('profilesFolder', null);
  }

  private copyProfile(from: string, to: string): void {
    fs.mkdirSync(to, { recursive: true });
    fs.readdirSync(from).forEach((name) => {
      const source = path.join(from, name);
      const target = path.join(to, name);

      if (name.endsWith('.json')) {
        writeEntries(
          target,
          mergeEntries([readEntries(target), readEntries(source)]),
        );
      } else if (name.endsWith(HISTORY)) {
        const lines = [target, source].flatMap((file) =>
          fs.existsSync(file)
            ? fs.readFileSync(file, 'utf-8').split('\n').filter(Boolean)
            : [],
        );

        fs.writeFileSync(
          target,
          [...new Set(lines)].map((line) => `${line}\n`).join(''),
        );
      }
    });
  }

  private set(key: string, value: unknown): void {
    if (!this.active) {
      return;
    }

    const { mine, all } = this.active;
    const previous = all.get(key);
    // Another computer's clock may be ahead, and this is still the latest.
    const entry = {
      value,
      at: Math.max(Date.now(), (previous?.at ?? 0) + 1),
    };
    const kept = previous ? pick(key, previous, entry) : entry;

    all.set(key, kept);
    mine.set(key, kept);
    this.timer ??= setTimeout(() => this.flush(), SAVE_DELAY_MS);
  }

  saveValue(key: string, value: unknown): void {
    if (this.active) {
      changesFor(this.active.all, key, value).forEach((change) =>
        this.set(...change),
      );
    }
  }

  saveLiked(song: Song, isLiked: boolean): void {
    this.set(likedKey(songKey(song)), isLiked);
  }

  saveScores(song: Song, scores: Partial<Record<Difficulty, ScoreData>>): void {
    Object.entries(scores).forEach(([difficulty, score]) =>
      this.set(scoreKey(songKey(song), difficulty), score),
    );
  }

  get isOpen(): boolean {
    return this.active !== undefined;
  }

  /** The song with the heart and scores of whoever is playing. */
  personalise(song: Song): Song {
    if (!this.active) {
      return song;
    }

    const { all } = this.active;
    const key = songKey(song);
    const scores = (['easy', 'medium', 'hard', 'expert'] as const).flatMap(
      (difficulty) => {
        const score = all.get(scoreKey(key, difficulty))?.value;

        return score ? [[difficulty, score as ScoreData] as const] : [];
      },
    );

    return {
      ...song,
      liked: all.get(likedKey(key))?.value === true,
      scoreData: scores.length > 0 ? Object.fromEntries(scores) : undefined,
    };
  }

  /** Adds to the record of what was played when. */
  log(entry: PracticeLogEntry): void {
    if (!this.active) {
      return;
    }

    try {
      fs.appendFileSync(
        path.join(this.folder, this.active.id, `${this.computerId}${HISTORY}`),
        `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`,
      );
    } catch (error) {
      this.onSaveFailed(error);
    }
  }

  /** Everything that was played, on any computer, oldest first. */
  history(): PracticeHistoryEntry[] {
    if (!this.active) {
      return [];
    }

    const folder = path.join(this.folder, this.active.id);

    return fs
      .readdirSync(folder)
      .filter((name) => name.endsWith(HISTORY))
      .flatMap((name) =>
        fs.readFileSync(path.join(folder, name), 'utf-8').split('\n'),
      )
      .flatMap((line) => parseHistoryLine(line) ?? [])
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  scores() {
    return scoresOf(this.active?.all ?? new Map());
  }

  /** Saves now what would have been saved in a moment. */
  flush(): void {
    if (!this.timer) {
      return;
    }

    clearTimeout(this.timer);
    this.timer = undefined;

    if (!this.active) {
      return;
    }

    try {
      // Not if the folder has gone, as one made in its place would be lost.
      if (this.syncedFolder && !fs.existsSync(this.syncedFolder)) {
        throw new Error(`${this.syncedFolder} can't be found`);
      }

      writeEntries(this.fileFor(this.active.id), this.active.mine);
    } catch (error) {
      this.onSaveFailed(error);
    }
  }
}
