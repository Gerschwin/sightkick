import { IpcUpdateSongPayload, StorageSchema } from '../../types';
import { appState } from '../AppState';
import { toPlayersSong } from '../playersSong';
import { toSong } from '../util';

export function updateSong(
  event: Electron.IpcMainEvent,
  payload: IpcUpdateSongPayload,
) {
  try {
    const { id, ...update } = payload;
    const songs = appState.store.get('songs') as StorageSchema['songs'];
    const prev = songs[id];

    if (!prev) {
      throw new Error(`Song "${id}" not found`);
    }

    const { scoreData, ...rest } = update;
    const isForProfile = appState.profiles?.isOpen;
    const next = {
      ...prev,
      ...rest,
      scoreData: isForProfile
        ? prev.scoreData
        : { ...prev.scoreData, ...scoreData },
    };

    if (isForProfile && scoreData) {
      appState.profiles.saveScores(toSong(prev), scoreData);
    }

    appState.store.set(`songs.${id}`, next);
    event.reply('update-song', toPlayersSong(next));
  } catch (error) {
    event.reply('update-song', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
