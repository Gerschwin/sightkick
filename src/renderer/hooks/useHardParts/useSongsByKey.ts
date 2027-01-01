import { useEffect, useState } from 'react';
import {
  IpcLoadSongListResponse,
  IpcResult,
  isIpcError,
  Song,
} from '../../../types';

/** The songs on this computer, or undefined until that is known. */
export function useSongsByKey(isNeeded: boolean) {
  const [songs, setSongs] = useState<Map<string, Song>>();

  useEffect(() => {
    if (!isNeeded) {
      return undefined;
    }

    const stop = window.electron.ipcRenderer.once<
      IpcResult<IpcLoadSongListResponse>
    >('load-song-list', (payload) =>
      setSongs(
        new Map(
          isIpcError(payload)
            ? []
            : payload.songs.map((song) => [song.key ?? song.id, song]),
        ),
      ),
    );

    window.electron.ipcRenderer.sendMessage('load-song-list');

    return stop;
  }, [isNeeded]);

  return songs;
}
