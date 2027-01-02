import { IpcSaveLineUpPayload, StorageSchema } from '../../types';
import { appState } from '../AppState';
import { isLineUp, writeLineUp } from '../lineUp';

export function saveLineUp(
  event: Electron.IpcMainEvent,
  { id, lineUp }: IpcSaveLineUpPayload,
) {
  try {
    const song = (appState.store.get('songs') as StorageSchema['songs'])[id];

    if (!song || !isLineUp(lineUp)) {
      throw new Error(`Nothing to save for song "${id}"`);
    }

    writeLineUp(song.dir, lineUp);
    event.reply('save-line-up', {});
  } catch (error) {
    event.reply('save-line-up', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
