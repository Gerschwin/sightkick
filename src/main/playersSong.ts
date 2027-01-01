import { Song, SongData } from '../types';
import { appState } from './AppState';
import { toSong } from './util';

/** A song as it is for whoever is playing, with their heart and scores. */
export function toPlayersSong(stored: SongData): Song {
  const song = toSong(stored);

  // Nobody has been chosen before the first profile is made.
  return appState.profiles?.isOpen ? appState.profiles.personalise(song) : song;
}
