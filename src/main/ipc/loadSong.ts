import { StorageSchema } from '../../types';
import path from 'path';
import fs from 'fs';
import { toPlayersSong } from '../playersSong';
import { appState } from '../AppState';
import { readScoreFile } from '../util';

export async function loadSong(event: Electron.IpcMainEvent, id: string) {
  try {
    const songData = (appState.store.get('songs') as StorageSchema['songs'])[
      id
    ];

    if (!songData) {
      throw new Error(`Song "${id}" not found`);
    }

    const fileData =
      songData.format === 'musicxml'
        ? await readScoreFile(songData.dir)
        : fs.readFileSync(
            path.join(
              songData.dir,
              songData.format === 'mid' ? 'notes.mid' : 'notes.chart',
            ),
          );

    event.reply('load-song', { data: toPlayersSong(songData), fileData });
  } catch (error) {
    event.reply('load-song', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
