import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { InputElement } from '../types';

export interface AudioFile {
  name: string;
  src: string;
  elements: HTMLAudioElement[];
  volume: number;
}

export const PLAYHEAD_STYLES = ['Cursor', 'Measure'] as const;

export type PlayheadStyle = (typeof PLAYHEAD_STYLES)[number];

export const SHEET_LAYOUTS = ['Page', 'Scrolling', 'Grid'] as const;

export type SheetLayout = (typeof SHEET_LAYOUTS)[number];

/** Whether the music slides past a playhead that stays put. */
export const isScrollingLayout = (layout: SheetLayout): boolean =>
  layout !== 'Page';

export const PLAYHEAD_POSITIONS = ['Left', 'Middle'] as const;

/** Where the playhead stands in the scrolling layout. */
export type PlayheadPosition = (typeof PLAYHEAD_POSITIONS)[number];

export type StemDirection = 1 | -1;

export type ControlCategory = 'shared' | 'library' | 'game';

export type MappingElement = {
  value: InputElement;
  color: string;
  displayName: string;
  hint?: string;
  category?: ControlCategory;
  type: 'cymbal' | 'drum' | 'control';
  icon: IconDefinition;
};

export type LibraryMode = 'local' | 'online';

export interface OnlineSong {
  source: 'online';
  id: string;
  downloadUrl: string;
  albumCover?: string;
  name: string;
  artist: string;
  charter: string;
  drumDifficulty: number;
}

export type GameMode = 'perform' | 'practice';

export type PracticeRange = { start: number; end: number };
