import { dialog, IpcMainEvent } from 'electron';
import { randomUUID } from 'crypto';
import fs from 'fs';
import ini from 'ini';
import JSZip from 'jszip';
import path from 'path';
import { stripColorMarkup } from '../../colorMarkup';
import {
  IpcImportSongsResponse,
  Song,
  SongData,
  SongImportProblem,
} from '../../types';
import { appState } from '../AppState';
import { toPlayersSong } from '../playersSong';
import {
  readSng,
  SongFile,
  songFolderName,
  writeSongFiles,
} from '../songFiles';
import { buildSongFromDir, isScoreFile, writeSongIdFile } from '../util';

/** A song inside a chosen file, unpacked only when its turn comes. */
interface PackedSong {
  name: string;
  read: () => Promise<SongFile[]>;
}

class ImportError extends Error {
  constructor(readonly problem: SongImportProblem) {
    super(problem);
  }
}

const CHART_FILES = ['notes.mid', 'notes.chart'];

function startsWith(bytes: Uint8Array, text: string): boolean {
  return (
    Buffer.from(bytes.subarray(0, text.length)).toString('latin1') === text
  );
}

async function songsInZip(
  bytes: Uint8Array,
  zipName: string,
): Promise<PackedSong[]> {
  const zip = await JSZip.loadAsync(bytes);
  const folders = new Map<
    string,
    { name: string; entry: JSZip.JSZipObject }[]
  >();
  const songs: PackedSong[] = [];

  for (const entry of Object.values(zip.files)) {
    const parts = entry.name.split(/[\\/]/);
    // Windows, where most charts are made, doesn't mind about capitals.
    const name = parts.pop()!.toLowerCase();
    const folder = parts.join('/');

    // A Mac adds its own notes about each file, under the same names.
    if (entry.dir || !name || name.startsWith('.') || parts[0] === '__MACOSX') {
      continue;
    }

    if (name.endsWith('.sng')) {
      songs.push({
        name: path.parse(name).name,
        read: async () => readSng(await entry.async('uint8array')),
      });
    } else {
      folders.set(folder, [...(folders.get(folder) ?? []), { name, entry }]);
    }
  }

  for (const [folder, entries] of folders) {
    if (
      entries.some(
        ({ name }) => CHART_FILES.includes(name) || isScoreFile(name),
      )
    ) {
      songs.push({
        name: folder.split('/').pop() || zipName,
        read: () =>
          Promise.all(
            entries.map(async ({ name, entry }) => ({
              name,
              data: await entry.async('uint8array'),
            })),
          ),
      });
    }
  }

  return songs;
}

async function songsInFile(file: string): Promise<PackedSong[]> {
  const bytes = new Uint8Array(await fs.promises.readFile(file));
  const { name } = path.parse(file);

  if (startsWith(bytes, 'SNGPKG')) {
    return [{ name, read: () => readSng(bytes) }];
  }

  if (startsWith(bytes, 'PK')) {
    return songsInZip(bytes, name);
  }

  // Rar, 7-Zip, and the packages that Rock Band keeps songs in.
  if (['Rar!', '7z', 'CON ', 'LIVE'].some((kind) => startsWith(bytes, kind))) {
    throw new ImportError('packed');
  }

  throw new ImportError('no-song');
}

function folderFor(files: SongFile[], fallbackName: string): string {
  const songIni = files.find(({ name }) => name === 'song.ini');

  if (!songIni) {
    throw new ImportError('no-song');
  }

  const info = ini.parse(
    stripColorMarkup(Buffer.from(songIni.data).toString('utf-8')),
  );
  const meta = info.song ?? info.Song ?? info;

  return songFolderName({
    name: String(meta.name ?? fallbackName).trim(),
    artist: String(meta.artist ?? 'Unknown').trim(),
    charter: String(meta.charter ?? meta.frets ?? 'Unknown').trim(),
  });
}

async function addSong(packed: PackedSong, library: string): Promise<SongData> {
  const files = await packed.read();
  const dir = path.join(library, folderFor(files, packed.name));

  if (fs.existsSync(dir)) {
    throw new ImportError('already-exists');
  }

  try {
    const id = randomUUID();

    writeSongFiles(dir, files);
    writeSongIdFile(dir, id);

    const song = buildSongFromDir(dir, { id });

    if (!song) {
      throw new ImportError('no-song');
    }

    // It would never be listed, as the list is by drum difficulty.
    if (!song.drumDifficulties?.length) {
      throw new ImportError('no-drums');
    }

    appState.store.set(`songs.${id}`, song);

    return song;
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });

    throw error;
  }
}

function problemOf(error: unknown): SongImportProblem {
  return error instanceof ImportError ? error.problem : 'failed';
}

export async function importSongs(event: IpcMainEvent) {
  const added: Song[] = [];
  const skipped: IpcImportSongsResponse['skipped'] = [];
  const library = appState.store.get('lastOpenedPath') as string | undefined;

  try {
    const chosen = library
      ? await dialog.showOpenDialog({
          properties: ['openFile', 'multiSelections'],
          title: 'Add songs to your library',
          filters: [
            { name: 'Songs (.zip, .sng)', extensions: ['zip', 'sng'] },
            { name: 'All files', extensions: ['*'] },
          ],
        })
      : undefined;

    // One at a time, as a pack of songs can be far bigger than any one song.
    for (const file of chosen?.filePaths ?? []) {
      try {
        const songs = await songsInFile(file);

        if (songs.length === 0) {
          throw new ImportError('no-song');
        }

        for (const packed of songs) {
          try {
            added.push(toPlayersSong(await addSong(packed, library!)));
          } catch (error) {
            skipped.push({ name: packed.name, problem: problemOf(error) });
          }
        }
      } catch (error) {
        skipped.push({ name: path.basename(file), problem: problemOf(error) });
      }
    }
  } finally {
    event.reply('import-songs', { added, skipped });
  }
}
