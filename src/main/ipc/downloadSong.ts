import path from 'path';
import fs from 'fs';
import { toPlayersSong } from '../playersSong';
import { appState } from '../AppState';
import { StorageSchema } from '../../types';
import { readSng, songFolderName, writeSongFiles } from '../songFiles';
import { buildSongFromDir, writeSongIdFile } from '../util';

type Props = {
  url: string;
  md5: string;
  name: string;
  artist: string;
  charter: string;
};

export async function downloadSong(
  event: Electron.IpcMainEvent,
  { url, md5, name, artist, charter }: Props,
) {
  try {
    const lastOpenedPath = appState.store.get('lastOpenedPath') as
      | string
      | undefined;

    if (!lastOpenedPath) {
      event.reply('download-song', {
        success: false,
        md5,
        error: 'No folder selected',
      });

      return;
    }

    const outputDir = path.join(
      lastOpenedPath,
      songFolderName({ name, artist, charter }),
    );
    const songs = (appState.store.get('songs') as StorageSchema['songs']) ?? {};

    if (songs[md5] || fs.existsSync(outputDir)) {
      event.reply('download-song', {
        success: false,
        md5,
        alreadyExists: true,
      });

      return;
    }

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Download failed: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);
    const files = await readSng(uint8);

    writeSongFiles(outputDir, files);
    writeSongIdFile(outputDir, md5);

    const songData = buildSongFromDir(outputDir, { id: md5 });

    if (!songData) {
      throw new Error('Failed to parse downloaded song');
    }

    appState.store.set(`songs.${md5}`, songData);
    event.reply('download-song', {
      success: true,
      md5,
      song: toPlayersSong(songData),
    });
  } catch (err) {
    event.reply('download-song', {
      success: false,
      md5,
      error: String(err),
    });
  }
}
