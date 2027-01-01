import { PlayheadPosition } from '../../types';
import { noteTypes } from 'scan-chart';
import { Lane } from './types';

export const TYPE_BY_LANE: Record<Lane, number> = {
  kick: noteTypes.kick,
  snare: noteTypes.redDrum,
  yellow: noteTypes.yellowDrum,
  blue: noteTypes.blueDrum,
  green: noteTypes.greenDrum,
};

export const LANE_BY_TYPE: Record<number, Lane> = {
  [noteTypes.kick]: 'kick',
  [noteTypes.redDrum]: 'snare',
  [noteTypes.yellowDrum]: 'yellow',
  [noteTypes.blueDrum]: 'blue',
  [noteTypes.greenDrum]: 'green',
};

export const CYMBAL_LANES = new Set<Lane>(['yellow', 'blue', 'green']);

/** Room beside the music on a row that stays put. */
export const STILL_MARGIN = 40;

/** The same on the grid, where the drums are named on the left. */
export const STILL_GRID_MARGIN = 110;

/** Where the playhead sits on the scrolling staff, as a share of its width. */
export const PLAYHEAD_LEFT: Record<PlayheadPosition, number> = {
  Left: 0.3,
  Middle: 0.5,
};
