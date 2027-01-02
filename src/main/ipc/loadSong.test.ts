import fs from 'fs';
import JSZip from 'jszip';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStore, lastReply, makeEvent, makeStore } from './test-support';

const storeHolder = vi.hoisted(() => ({
  current: undefined as FakeStore | undefined,
}));

vi.mock('../AppState', () => ({
  appState: {
    store: {
      get: (key: string) => storeHolder.current!.get(key),
      set: (key: string, value: unknown) =>
        storeHolder.current!.set(key, value),
    },
  },
}));

const { loadSong } = await import('./loadSong');
const { saveLineUp } = await import('./saveLineUp');

describe('loadSong', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'load-song-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('replies with the song metadata and the raw chart bytes', () => {
    fs.writeFileSync(path.join(dir, 'notes.mid'), 'MIDI-BYTES');
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'mid' } },
    });

    const event = makeEvent();

    loadSong(event as never, 'abc');

    const reply = lastReply(event, 'load-song')!;
    const payload = reply.args[0] as {
      data: { id: string };
      fileData: Buffer;
    };

    expect(payload.data.id).toBe('abc');
    expect(payload.fileData.toString()).toBe('MIDI-BYTES');
  });

  it('reads notes.chart when the song format is chart', () => {
    fs.writeFileSync(path.join(dir, 'notes.chart'), 'CHART-BYTES');
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'chart' } },
    });

    const event = makeEvent();

    loadSong(event as never, 'abc');

    const payload = lastReply(event, 'load-song')!.args[0] as {
      fileData: Buffer;
    };

    expect(payload.fileData.toString()).toBe('CHART-BYTES');
  });

  it('replies with an error when the song is not in the store', () => {
    storeHolder.current = makeStore({ songs: {} });

    const event = makeEvent();

    loadSong(event as never, 'missing');

    expect(lastReply(event, 'load-song')!.args[0]).toEqual({
      error: 'Song "missing" not found',
    });
  });

  it('replies with an error when the chart file cannot be read', () => {
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'mid' } },
    });

    const event = makeEvent();

    loadSong(event as never, 'abc');

    const payload = lastReply(event, 'load-song')!.args[0] as {
      error: string;
    };

    expect(payload.error).toContain('ENOENT');
  });

  it('unpacks the music from a compressed score', async () => {
    const zip = new JSZip();

    zip.file(
      'META-INF/container.xml',
      '<container><rootfiles><rootfile full-path="my song.xml"/></rootfiles></container>',
    );
    zip.file('my song.xml', 'SCORE');
    zip.file('other.xml', 'OTHER');
    fs.writeFileSync(
      path.join(dir, 'My Song.mxl'),
      await zip.generateAsync({ type: 'uint8array' }),
    );
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'musicxml' } },
    });

    const event = makeEvent();

    await loadSong(event as never, 'abc');

    const { fileData } = lastReply(event, 'load-song')!.args[0] as {
      fileData: Uint8Array;
    };

    expect(Buffer.from(fileData).toString()).toBe('SCORE');
  });

  it('replies with an error when the score has gone', async () => {
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'musicxml' } },
    });

    const event = makeEvent();

    await loadSong(event as never, 'abc');

    expect(lastReply(event, 'load-song')!.args[0]).toHaveProperty('error');
  });

  it('sends how the score was lined up, once that has been saved', async () => {
    fs.writeFileSync(path.join(dir, 'a.musicxml'), 'SCORE');
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'musicxml' } },
    });

    const lineUp = [
      { bar: 0, seconds: 1.5 },
      { bar: 8, seconds: 17 },
    ];
    const event = makeEvent();

    saveLineUp(event as never, { id: 'abc', lineUp });
    await loadSong(event as never, 'abc');

    expect(lastReply(event, 'save-line-up')!.args[0]).toEqual({});
    expect(lastReply(event, 'load-song')!.args[0]).toMatchObject({ lineUp });
  });

  it.each([
    [[{ bar: 0, seconds: 1 }]],
    [
      [
        { bar: 4, seconds: 1 },
        { bar: 2, seconds: 3 },
      ],
    ],
    ['nonsense'],
  ])("doesn't save a line-up that makes no sense: %j", (lineUp) => {
    storeHolder.current = makeStore({
      songs: { abc: { id: 'abc', dir, format: 'musicxml' } },
    });

    const event = makeEvent();

    saveLineUp(event as never, { id: 'abc', lineUp: lineUp as never });

    expect(lastReply(event, 'save-line-up')!.args[0]).toHaveProperty('error');
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});
