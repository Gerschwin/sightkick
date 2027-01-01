import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Profiles } from '../profiles';
import { ProfileListing } from '../../types';
import { FakeStore, lastReply, makeEvent, makeStore } from './test-support';

const { holder, trashItem, showOpenDialog } = vi.hoisted(() => ({
  holder: {} as { store: FakeStore; profiles: Profiles },
  trashItem: vi.fn(async () => {}),
  showOpenDialog: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcMain: { on: vi.fn() },
  shell: { trashItem },
  dialog: { showOpenDialog },
}));
vi.mock('../AppState', () => ({
  appState: {
    get store() {
      return holder.store;
    },
    get profiles() {
      return holder.profiles;
    },
  },
}));

const ipc = await import('./profiles');
const { updateSong } = await import('./updateSong');
const { loadSongList } = await import('./loadSongList');

describe('profiles', () => {
  let root: string;
  const ask = async (
    handler: (event: never, ...args: never[]) => unknown,
    ...args: unknown[]
  ) => {
    const event = makeEvent();

    await handler(event as never, ...(args as never[]));

    return event.replies.at(-1)?.args[0] as ProfileListing & { error?: string };
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-profiles-ipc-'));

    const dir = path.join(root, 'songs/one');

    fs.mkdirSync(dir, { recursive: true });
    holder.store = makeStore({
      lastOpenedPath: path.join(root, 'songs'),
      songs: { abc: { id: 'abc', dir, name: 'One', liked: true } },
    });
    holder.profiles = new Profiles(holder.store, path.join(root, 'profiles'));
  });

  afterEach(() => {
    holder.profiles.flush();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('saves hearts and scores with whoever is playing', async () => {
    const { profiles } = await ask(ipc.createProfile, 'Neil');

    ipc.openProfile(makeEvent() as never, profiles[0].id);
    ipc.likeSong(makeEvent() as never, 'abc', false);

    const score = { hitNotes: 9, totalNotes: 10, falseHits: 0 };
    const event = makeEvent();

    updateSong(
      event as never,
      { id: 'abc', scoreData: { expert: score } } as never,
    );
    expect(lastReply(event, 'update-song')!.args[0]).toMatchObject({
      scoreData: { expert: score },
    });

    const list = makeEvent();

    await loadSongList(list as never);
    expect(lastReply(list, 'load-song-list')!.args[0]).toMatchObject({
      songs: [{ liked: false, scoreData: { expert: score } }],
    });
    // What was there before profiles is left as it was.
    expect(holder.store.get('songs.abc.liked')).toBe(true);
    expect(holder.store.get('songs.abc.scoreData')).toBeUndefined();
  });

  it('keeps a record of practice, with songs by what they are', async () => {
    const { profiles } = await ask(ipc.createProfile, 'Neil');

    ipc.openProfile(makeEvent() as never, profiles[0].id);
    ipc.logPractice(makeEvent() as never, {
      kind: 'song',
      song: 'abc',
      seconds: 60,
    });
    ipc.logPractice(makeEvent() as never, {
      kind: 'exercise',
      id: 'flam',
      name: 'Flam',
      bpm: 90,
      seconds: 30,
    });

    const folder = path.join(root, 'profiles', profiles[0].id);
    const file = fs
      .readdirSync(folder)
      .find((name) => name.endsWith('.history.jsonl'))!;
    const lines = fs
      .readFileSync(path.join(folder, file), 'utf-8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));

    expect(lines).toMatchObject([
      { kind: 'song', song: 'one||', seconds: 60 },
      { kind: 'exercise', id: 'flam', bpm: 90, seconds: 30 },
    ]);
    expect(Date.parse(lines[0].at)).not.toBeNaN();
  });

  it('keeps hard parts one by one, and logs them as they are', async () => {
    const { profiles } = await ask(ipc.createProfile, 'Neil');
    const folder = path.join(root, 'profiles', profiles[0].id);
    const part = (id: string) => ({ id, name: id, song: 'one||' });

    fs.writeFileSync(
      path.join(folder, 'other.json'),
      JSON.stringify({
        entries: {
          'item:exercises.hardParts:b': { value: part('b'), at: 1 },
        },
      }),
    );
    ipc.openProfile(makeEvent() as never, profiles[0].id);
    holder.profiles.saveValue('exercises.hardParts', [part('b'), part('a')]);

    const event = makeEvent();

    ipc.openProfile(event as never, profiles[0].id);
    expect(lastReply(event, 'open-profile')!.args[0]).toMatchObject({
      values: {
        'exercises.hardParts': expect.arrayContaining([part('a'), part('b')]),
      },
    });

    const entry = {
      kind: 'part' as const,
      id: 'a',
      name: 'a',
      speed: 70,
      seconds: 9,
    };

    ipc.logPractice(makeEvent() as never, entry);
    expect(holder.profiles.history()).toEqual([expect.objectContaining(entry)]);
  });

  it('gathers progress from every computer', async () => {
    const { profiles } = await ask(ipc.createProfile, 'Neil');
    const folder = path.join(root, 'profiles', profiles[0].id);
    const score = { hitNotes: 9, totalNotes: 10, falseHits: 0 };

    fs.writeFileSync(
      path.join(folder, 'other.json'),
      JSON.stringify({
        entries: { 'score:hard:else: where|band|me': { value: score, at: 1 } },
      }),
    );
    fs.writeFileSync(
      path.join(folder, 'other.history.jsonl'),
      '{"at":"2020-01-01T00:00:00.000Z","kind":"song","song":"x||","seconds":9}\n{"at":"20',
    );
    ipc.openProfile(makeEvent() as never, profiles[0].id);
    updateSong(
      makeEvent() as never,
      { id: 'abc', scoreData: { expert: score } } as never,
    );
    ipc.logPractice(makeEvent() as never, {
      kind: 'result',
      song: 'abc',
      difficulty: 'expert',
      score,
    });

    expect(await ask(ipc.loadProgress)).toEqual({
      history: [
        expect.objectContaining({ kind: 'song', seconds: 9 }),
        expect.objectContaining({ kind: 'result', song: 'one||' }),
      ],
      songs: expect.arrayContaining([
        { key: 'one||', name: 'One', artist: '', scores: { expert: score } },
        {
          key: 'else: where|band|me',
          name: 'else: where',
          artist: 'band',
          scores: { hard: score },
        },
      ]),
    });
  });

  it('puts a deleted profile in the bin', async () => {
    const { profiles } = await ask(ipc.createProfile, 'Neil');

    await ask(ipc.deleteProfile, profiles[0].id);
    expect(trashItem).toHaveBeenCalledWith(
      path.join(root, 'profiles', profiles[0].id),
    );
    expect(await ask(ipc.deleteProfile, '..')).toMatchObject({
      error: expect.any(String),
    });
    expect(trashItem).toHaveBeenCalledTimes(1);
  });

  it('moves to the folder that was chosen, if one was', async () => {
    await ask(ipc.createProfile, 'Neil');
    showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
    expect((await ask(ipc.chooseProfilesFolder)).syncedFolder).toBeUndefined();

    showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: [root],
    });
    expect(await ask(ipc.chooseProfilesFolder)).toMatchObject({
      syncedFolder: path.join(root, 'SightKick profiles'),
      profiles: [{ name: 'Neil' }],
    });
    expect((await ask(ipc.keepProfilesHere, true)).profiles).toHaveLength(1);
  });
});
