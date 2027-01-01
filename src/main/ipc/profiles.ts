import { dialog, ipcMain, IpcMainEvent, shell } from 'electron';
import { PracticeLogEntry, StorageSchema } from '../../types';
import { appState } from '../AppState';
import { songKey } from '../profiles';
import { toSong } from '../util';

const profiles = () => appState.profiles;
/** Does something and answers with who there is then, or what went wrong. */
const withListing =
  <T extends unknown[]>(action: (...args: T) => unknown) =>
  async (event: IpcMainEvent, ...args: T) => {
    try {
      await action(...args);
      event.reply('profiles', profiles().list());
    } catch (error) {
      event.reply('profiles', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

export const listProfiles = withListing(() => {});

export const createProfile = withListing(
  (name: string, existing?: Record<string, unknown>) => {
    profiles().create(name, existing);
  },
);

export const renameProfile = withListing((id: string, name: string) =>
  profiles().rename(id, name),
);

/** To the bin, so that it can still be had back. */
export const deleteProfile = withListing((id: string) =>
  shell.trashItem(profiles().release(id)),
);

export const chooseProfilesFolder = withListing(async () => {
  const title = 'Choose a folder that is kept in sync';
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory'],
    title,
    message: title,
  });

  if (!canceled) {
    profiles().moveTo(filePaths[0]);
  }
});

/** `isReachable` is whether what is in the synced folder can come along. */
export const keepProfilesHere = withListing((isReachable: boolean) =>
  isReachable ? profiles().moveTo(undefined) : profiles().useThisComputer(),
);

export function openProfile(event: IpcMainEvent, id: string) {
  try {
    event.reply('open-profile', profiles().open(id));
  } catch (error) {
    event.reply('open-profile', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

const findSong = (id: string) => {
  const stored = (appState.store.get('songs') as StorageSchema['songs'])?.[id];

  return stored ? toSong(stored) : undefined;
};

export function likeSong(_event: IpcMainEvent, id: string, isLiked: boolean) {
  const song = findSong(id);

  if (song && profiles().isOpen) {
    profiles().saveLiked(song, isLiked);
  } else {
    appState.store.set(`songs.${id}.liked`, isLiked);
  }
}

/** Songs come with their id, which means nothing on another computer. */
export function logPractice(_event: IpcMainEvent, entry: PracticeLogEntry) {
  if (entry.kind === 'exercise') {
    profiles().log(entry);

    return;
  }

  const song = findSong(entry.song);

  if (song) {
    profiles().log({ ...entry, song: songKey(song) });
  }
}

export function setupProfilesIpc() {
  ipcMain.on('list-profiles', listProfiles);
  ipcMain.on('create-profile', createProfile);
  ipcMain.on('rename-profile', renameProfile);
  ipcMain.on('delete-profile', deleteProfile);
  ipcMain.on('choose-profiles-folder', chooseProfilesFolder);
  ipcMain.on('keep-profiles-here', keepProfilesHere);
  ipcMain.on('open-profile', openProfile);
  ipcMain.on('save-profile-value', (_event, key: string, value: unknown) =>
    profiles().saveValue(key, value),
  );
  ipcMain.on('like-song', likeSong);
  ipcMain.on('log-practice', logPractice);
}
