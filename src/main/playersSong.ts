import { Song, SongData } from '../types';
import { appState } from './AppState';
import { songKey } from './profiles';
import { toSong } from './util';

/** A song as it is for whoever is playing, with their heart and scores. */
export function toPlayersSong(stored: SongData): Song {
  const known = toSong(stored);
  const song = { ...known, key: songKey(known) };

  // Nobody has been chosen before the first profile is made.
  return appState.profiles?.isOpen ? appState.profiles.personalise(song) : song;
}
