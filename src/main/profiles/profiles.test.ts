import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Song } from '../../types';
import { makeStore } from '../ipc/test-support';
import { Profiles } from './profiles';

const song = (over: Partial<Song> = {}) =>
  ({
    id: 'random',
    dir: '/songs/one',
    name: 'One',
    artist: 'Band',
    charter: 'Someone',
    ...over,
  }) as Song;
const score = (hitNotes: number) => ({
  hitNotes,
  totalNotes: 100,
  falseHits: 0,
});

describe('Profiles', () => {
  let root: string;
  let synced: string;
  const computer = (name: string, data = {}) => {
    const store = makeStore(data);
    const onSaveFailed = vi.fn();
    const profiles = new Profiles(
      store,
      path.join(root, name, 'profiles'),
      onSaveFailed,
    );

    return { store, profiles, onSaveFailed };
  };
  const reopen = (profiles: Profiles, id: string) => {
    profiles.flush();

    return profiles.open(id).values;
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z') });
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-profiles-'));
    synced = path.join(root, 'Dropbox');
    fs.mkdirSync(synced);
  });

  afterEach(() => {
    vi.useRealTimers();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('keeps people apart', () => {
    const { profiles } = computer('a');
    const neil = profiles.create('Neil');
    const alexander = profiles.create('Alexander');

    profiles.open(neil);
    profiles.saveValue('settings.zoom', 2);
    profiles.saveLiked(song(), true);
    profiles.saveScores(song(), { expert: score(90) });

    expect(profiles.open(alexander).values).toEqual({});
    expect(profiles.personalise(song({ liked: true }))).toMatchObject({
      liked: false,
      scoreData: undefined,
    });

    expect(profiles.open(neil).values).toEqual({ 'settings.zoom': 2 });
    expect(profiles.personalise(song())).toMatchObject({
      liked: true,
      scoreData: { expert: score(90) },
    });
    expect(profiles.list()).toMatchObject({
      profiles: [{ name: 'Alexander' }, { name: 'Neil' }],
      lastId: neil,
    });
  });

  it('starts the first one with what was saved before', () => {
    const stored = {
      id: 'x',
      dir: '/songs/one',
      name: 'One',
      artist: 'Band',
      charter: 'Someone',
      liked: true,
      scoreData: { hard: score(70) },
    };
    const { profiles, store } = computer('a', { songs: { x: stored } });
    const existing = {
      'settings.sheetLayout': 'Scrolling',
      'exercises.favourites': ['flam'],
      'exercises.records': { flam: { bpm: 90 } },
    };
    const id = profiles.create('Neil', existing);

    expect(profiles.open(id).values).toEqual(existing);
    expect(profiles.personalise(song())).toMatchObject({
      liked: true,
      scoreData: { hard: score(70) },
    });
    // It is still there for a version without profiles.
    expect(store.get('songs')).toEqual({ x: stored });
    profiles.open(profiles.create('Alexander'));
    expect(profiles.personalise(song()).liked).toBe(false);
  });

  it('saves a moment after a change, and at once when told to', () => {
    const { profiles, store } = computer('a');
    const id = profiles.create('Neil');
    const file = path.join(
      root,
      'a/profiles',
      id,
      `${store.get('computerId')}.json`,
    );

    profiles.open(id);
    profiles.saveValue('settings.zoom', 2);
    expect(fs.readFileSync(file, 'utf-8')).not.toContain('zoom');
    vi.advanceTimersByTime(500);
    expect(fs.readFileSync(file, 'utf-8')).toContain('zoom');

    profiles.saveValue('settings.zoom', 3);
    profiles.flush();
    expect(JSON.parse(fs.readFileSync(file, 'utf-8')).entries).toMatchObject({
      'value:settings.zoom': { value: 3 },
    });
  });

  it('adds up what was done on two computers at the same time', () => {
    const a = computer('a');
    const b = computer('b');
    const id = a.profiles.create('Neil', {
      'exercises.favourites': ['flam', 'drag'],
    });

    a.profiles.moveTo(synced);
    b.profiles.moveTo(synced);
    a.profiles.open(id);
    b.profiles.open(id);

    a.profiles.saveValue('exercises.favourites', ['flam', 'drag', 'shuffle']);
    a.profiles.saveValue('exercises.records', {
      flam: { bpm: 120, bestBpm: 120, isCompleted: true },
    });
    a.profiles.saveScores(song(), { expert: score(95) });
    vi.advanceTimersByTime(1000);
    b.profiles.saveValue('exercises.favourites', ['flam']);
    b.profiles.saveValue('exercises.records', {
      flam: { bpm: 100, bestBpm: 100 },
      drag: { bpm: 70 },
    });
    b.profiles.saveScores(song({ id: 'other', dir: '/elsewhere' }), {
      expert: score(80),
      easy: score(99),
    });
    a.profiles.flush();
    b.profiles.flush();

    [a, b].forEach(({ profiles }) => {
      const { values } = profiles.open(id);

      expect(values['exercises.favourites']).toEqual(
        expect.arrayContaining(['flam', 'shuffle']),
      );
      expect(values['exercises.favourites']).toHaveLength(2);
      expect(values['exercises.records']).toEqual({
        flam: { bpm: 100, bestBpm: 120, isCompleted: true },
        drag: { bpm: 70 },
      });
      expect(profiles.personalise(song()).scoreData).toEqual({
        expert: score(95),
        easy: score(99),
      });
    });
    // One file each, so a sync service never finds two versions of one.
    expect(
      fs.readdirSync(path.join(synced, 'SightKick profiles', id)),
    ).toHaveLength(2);
  });

  it('only changes what was changed here, however old the rest is', () => {
    const a = computer('a');
    const b = computer('b');
    const id = a.profiles.create('Neil');

    a.profiles.moveTo(synced);
    b.profiles.moveTo(synced);
    a.profiles.open(id);
    b.profiles.open(id);
    b.profiles.saveValue('settings.zoom', 3);
    b.profiles.saveValue('exercises.records', { flam: { bpm: 99 } });
    b.profiles.flush();
    vi.advanceTimersByTime(5000);
    // This one has been left open, and hasn't heard of any of that.
    a.profiles.saveValue('exercises.records', { drag: { bpm: 60 } });

    expect(reopen(a.profiles, id)).toEqual({
      'settings.zoom': 3,
      'exercises.records': { flam: { bpm: 99 }, drag: { bpm: 60 } },
    });
  });

  it('takes the latest change even from a computer whose clock is behind', () => {
    const a = computer('a');
    const b = computer('b');
    const id = a.profiles.create('Neil');

    a.profiles.moveTo(synced);
    b.profiles.moveTo(synced);
    a.profiles.open(id);
    a.profiles.saveValue('settings.zoom', 2);
    a.profiles.flush();
    b.profiles.open(id);
    vi.setSystemTime(new Date('2020-01-01T00:00:00Z'));
    b.profiles.saveValue('settings.zoom', 4);
    b.profiles.flush();

    expect(a.profiles.open(id).values).toEqual({ 'settings.zoom': 4 });
  });

  it('joins people with the same name when a folder is shared', () => {
    const a = computer('a');
    const b = computer('b');

    a.profiles.create('Neil', { 'exercises.records': { flam: { bpm: 90 } } });
    a.profiles.moveTo(synced);

    const onB = b.profiles.create('neil', {
      'exercises.records': { drag: { bpm: 70 } },
    });

    b.profiles.open(onB);
    b.profiles.log({ kind: 'song', song: 'one', seconds: 30 });
    b.profiles.create('Alexander');
    // Choosing the folder itself is as good as choosing what it is in.
    b.profiles.moveTo(path.join(synced, 'SightKick profiles'));

    const { profiles, syncedFolder } = b.profiles.list();

    expect(syncedFolder).toBe(path.join(synced, 'SightKick profiles'));
    expect(profiles).toHaveLength(2);
    expect(b.profiles.open(profiles[1].id).values).toEqual({
      'exercises.records': { flam: { bpm: 90 }, drag: { bpm: 70 } },
    });

    // And back again, with everything.
    b.profiles.moveTo(undefined);
    expect(b.profiles.list().syncedFolder).toBeFalsy();

    const back = b.profiles
      .list()
      .profiles.find(({ name }) => name.toLowerCase() === 'neil')!;

    expect(b.profiles.open(back.id).values['exercises.records']).toMatchObject({
      flam: { bpm: 90 },
      drag: { bpm: 70 },
    });

    const folder = path.join(root, 'b/profiles', back.id);
    const history = fs
      .readdirSync(folder)
      .filter((name) => name.endsWith('.history.jsonl'));

    expect(history).toHaveLength(1);
    expect(
      fs
        .readFileSync(path.join(folder, history[0]), 'utf-8')
        .trim()
        .split('\n'),
    ).toHaveLength(1);
  });

  it('says so when the folder has gone, and makes nothing in its place', () => {
    const { profiles, onSaveFailed } = computer('a');
    const id = profiles.create('Neil');

    profiles.moveTo(synced);
    profiles.open(id);
    fs.renameSync(synced, `${synced}-away`);
    profiles.saveValue('settings.zoom', 2);
    profiles.flush();

    expect(onSaveFailed).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(synced)).toBe(false);
    expect(profiles.list()).toMatchObject({
      isFolderMissing: true,
      profiles: [],
    });

    // What couldn't be saved goes in with the next change that can.
    fs.renameSync(`${synced}-away`, synced);
    profiles.saveValue('settings.countIn', false);
    expect(reopen(profiles, id)).toEqual({
      'settings.zoom': 2,
      'settings.countIn': false,
    });
  });

  it('never writes over a file it could not read', () => {
    const { profiles, store } = computer('a');
    const id = profiles.create('Neil');
    const file = path.join(
      root,
      'a/profiles',
      id,
      `${store.get('computerId')}.json`,
    );

    fs.writeFileSync(file, '{"entries": {"na');
    profiles.create('Alexander');
    expect(profiles.list().profiles).toHaveLength(2);
    expect(() => profiles.open(id)).toThrow();
    expect(fs.readFileSync(file, 'utf-8')).toBe('{"entries": {"na');
  });

  it('does without a file from another computer that is half there', () => {
    const { profiles } = computer('a');
    const id = profiles.create('Neil', { 'settings.zoom': 2 });

    fs.writeFileSync(path.join(root, 'a/profiles', id, 'other.json'), '{"en');
    expect(profiles.open(id).values).toEqual({ 'settings.zoom': 2 });
  });

  it('renames, and only opens what is there', () => {
    const { profiles } = computer('a');
    const id = profiles.create('Niel');

    profiles.rename(id, 'Neil');
    expect(profiles.list().profiles).toEqual([{ id, name: 'Neil' }]);
    expect(() => profiles.open('../../etc')).toThrow();
    expect(() => profiles.release('..')).toThrow();
    expect(profiles.release(id)).toBe(path.join(root, 'a/profiles', id));
  });
});
