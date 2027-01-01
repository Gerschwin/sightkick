import fs from 'fs';
import os from 'os';
import path from 'path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IpcImportSongsResponse } from '../../types';
import { FakeStore, lastReply, makeEvent, makeStore } from './test-support';

const held = vi.hoisted(() => ({
  store: undefined as FakeStore | undefined,
  chosen: [] as string[],
}));

vi.mock('electron', () => ({
  dialog: {
    showOpenDialog: () => Promise.resolve({ filePaths: held.chosen }),
  },
}));

vi.mock('../AppState', () => ({
  appState: {
    store: {
      get: (key: string) => held.store!.get(key),
      set: (key: string, value: unknown) => held.store!.set(key, value),
    },
  },
}));

const { importSongs } = await import('./importSongs');
const INI = '[song]\nname = Test\nartist = Band\ncharter = Me\n';
const CHART =
  '[Song]\n{\n  Resolution = 192\n}\n[ExpertDrums]\n{\n  0 = N 0 0\n}\n';
const SONG = { 'song.ini': INI, 'notes.chart': CHART, 'song.ogg': 'sound' };

/** A song as Encore packs it, its contents scrambled by where they are. */
function makeSng(
  details: Record<string, string>,
  files: Record<string, string>,
): Uint8Array {
  const text = (value: string) => [...new TextEncoder().encode(value)];
  const number = (value: number, size: 4 | 8) =>
    Array.from({ length: size }, (_, i) =>
      i < 4 ? (value >>> (8 * i)) & 0xff : 0,
    );
  const meta = Object.entries(details).flatMap((pair) =>
    pair.flatMap((part) => [...number(text(part).length, 4), ...text(part)]),
  );
  const contents = Object.entries(files).map(([name, data]) => ({
    name: text(name),
    data: text(data).map((byte, i) => byte ^ (i & 0xff)),
  }));
  const indexSize = contents.reduce((sum, { name }) => sum + name.length, 0);
  const index: number[] = [];
  let at = 58 + meta.length + indexSize + 17 * contents.length;

  for (const { name, data } of contents) {
    index.push(name.length, ...name);
    index.push(...number(data.length, 8), ...number(at, 8));
    at += data.length;
  }

  return new Uint8Array([
    ...text('SNGPKG'),
    ...number(1, 4),
    ...new Array<number>(16).fill(0),
    ...number(meta.length + 8, 8),
    ...number(Object.keys(details).length, 8),
    ...meta,
    ...number(index.length + 8, 8),
    ...number(contents.length, 8),
    ...index,
    ...number(at, 8),
    ...contents.flatMap(({ data }) => data),
  ]);
}

describe('importSongs', () => {
  let root: string;
  let library: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'import-'));
    library = path.join(root, 'library');
    fs.mkdirSync(library);
    held.store = makeStore({ lastOpenedPath: library });
    held.chosen = [];
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  function choose(name: string, data: string | Uint8Array) {
    const file = path.join(root, name);

    fs.writeFileSync(file, data);
    held.chosen.push(file);
  }

  async function chooseZip(
    name: string,
    files: Record<string, string | Uint8Array>,
  ) {
    const zip = new JSZip();

    Object.entries(files).forEach(([file, data]) => zip.file(file, data));
    choose(name, await zip.generateAsync({ type: 'uint8array' }));
  }

  async function run() {
    const event = makeEvent();

    await importSongs(event as never);

    return lastReply(event, 'import-songs')!.args[0] as IpcImportSongsResponse;
  }

  it('adds a song from a zip, and keeps it after a restart', async () => {
    await chooseZip('a.zip', SONG);

    const { added, skipped } = await run();
    const dir = path.join(library, 'Band - Test (Me)');

    expect(skipped).toEqual([]);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({
      name: 'Test',
      drumDifficulties: ['expert'],
      audio: [{ name: 'song' }],
    });
    expect(held.store!.get(`songs.${added[0].id}`)).toMatchObject({ dir });
    expect(
      JSON.parse(fs.readFileSync(path.join(dir, '.sightkick'), 'utf-8')),
    ).toEqual({ id: added[0].id });
    expect(fs.readFileSync(path.join(dir, 'song.ogg'), 'utf-8')).toBe('sound');
  });

  it('adds a song from a .sng', async () => {
    choose(
      'a.sng',
      makeSng(
        { name: 'Packed', artist: 'Band', charter: 'Me' },
        { 'notes.chart': CHART, 'song.opus': 'sound' },
      ),
    );

    const { added, skipped } = await run();

    expect(skipped).toEqual([]);
    expect(added[0].name).toBe('Packed');
    expect(
      fs.readFileSync(
        path.join(library, 'Band - Packed (Me)', 'notes.chart'),
        'utf-8',
      ),
    ).toBe(CHART);
  });

  it('adds every song of a pack, whatever its folders and capitals', async () => {
    await chooseZip('pack.zip', {
      'Pack/One/Song.ini': INI.replace('Test', 'One'),
      'Pack/One/Notes.chart': CHART,
      'Pack/One/Guitar.OGG': 'sound',
      'Pack\\Two\\song.ini': INI.replace('Test', 'Two'),
      'Pack\\Two\\notes.chart': CHART,
      'Pack/three.sng': makeSng(
        { name: 'Three', artist: 'Band', charter: 'Me' },
        { 'notes.chart': CHART },
      ),
      'Pack/readme.txt': 'hello',
      '__MACOSX/Pack/One/._notes.chart': 'junk',
      '__MACOSX/Pack/One/notes.chart': 'junk',
    });

    const { added, skipped } = await run();

    expect(skipped).toEqual([]);
    expect(added.map(({ name }) => name).sort()).toEqual([
      'One',
      'Three',
      'Two',
    ]);
    expect(added.find(({ name }) => name === 'One')!.audio).toHaveLength(1);
  });

  it('skips songs without drums and leaves nothing of them behind', async () => {
    await chooseZip('a.zip', {
      ...SONG,
      'notes.chart': CHART.replace('ExpertDrums', 'ExpertSingle'),
    });

    expect(await run()).toEqual({
      added: [],
      skipped: [{ name: 'a', problem: 'no-drums' }],
    });
    expect(fs.readdirSync(library)).toEqual([]);
  });

  it('leaves a song that is already there as it is', async () => {
    const dir = path.join(library, 'Band - Test (Me)');

    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'mine.txt'), 'keep');
    await chooseZip('a.zip', SONG);

    expect((await run()).skipped).toEqual([
      { name: 'a', problem: 'already-exists' },
    ]);
    expect(fs.readdirSync(dir)).toEqual(['mine.txt']);
  });

  it('says what is wrong with each file, and still adds the rest', async () => {
    choose('a.rar', 'Rar!\x1a\x07');
    choose('b.zip', 'PK but broken');
    choose('c.txt', 'hello');
    await chooseZip('d.zip', { 'readme.txt': 'hello' });
    await chooseZip('e.zip', { 'notes.chart': CHART });
    choose('f.sng', 'SNGPKG cut short');
    await chooseZip('g.zip', SONG);

    const { added, skipped } = await run();

    expect(added).toHaveLength(1);
    expect(skipped).toEqual([
      { name: 'a.rar', problem: 'packed' },
      { name: 'b.zip', problem: 'failed' },
      { name: 'c.txt', problem: 'no-song' },
      { name: 'd.zip', problem: 'no-song' },
      { name: 'e', problem: 'no-song' },
      { name: 'f', problem: 'failed' },
    ]);
  });

  it('never writes outside the library', async () => {
    await chooseZip('a.zip', {
      'x/song.ini': INI.replace('Band', '../../Band'),
      'x/notes.chart': CHART,
      '../../evil/song.ini': INI.replace('Test', 'Evil'),
      '../../evil/notes.chart': CHART,
    });

    await run();

    expect(fs.readdirSync(root).sort()).toEqual(['a.zip', 'library']);
    expect(fs.readdirSync(library).sort()).toEqual([
      '....Band - Test (Me)',
      'Band - Evil (Me)',
    ]);
  });

  it('answers when nothing was chosen or there is no library', async () => {
    expect(await run()).toEqual({ added: [], skipped: [] });

    held.store = makeStore({});
    await chooseZip('a.zip', SONG);

    expect(await run()).toEqual({ added: [], skipped: [] });
  });
});
