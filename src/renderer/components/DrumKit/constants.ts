import { InputMapping } from '../../../types';
import { Hand, Stroke } from '../../../chart-parser/sticking';

export interface KitPiece {
  id: string;
  element: string;
  label: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** How deep the shell is. Cymbals have none. */
  depth?: number;
  labelY: number;
}

export const KIT_WIDTH = 520;

export const KIT_HEIGHT = 250;

/** Seen from the drummer's stool, back to front. */
export const KIT_PIECES: KitPiece[] = [
  {
    id: 'kick',
    element: 'kick',
    label: 'Kick',
    x: 258,
    y: 142,
    rx: 46,
    ry: 46,
    labelY: 166,
  },
  {
    id: 'tom1',
    element: 'tom1',
    label: 'Tom 1',
    x: 212,
    y: 80,
    rx: 40,
    ry: 19,
    depth: 26,
    labelY: 118,
  },
  {
    id: 'tom2',
    element: 'tom2',
    label: 'Tom 2',
    x: 304,
    y: 80,
    rx: 40,
    ry: 19,
    depth: 26,
    labelY: 118,
  },
  {
    id: 'snare',
    element: 'snare',
    label: 'Snare',
    x: 158,
    y: 150,
    rx: 50,
    ry: 22,
    depth: 24,
    labelY: 188,
  },
  {
    id: 'tom3',
    element: 'tom3',
    label: 'Tom 3',
    x: 374,
    y: 148,
    rx: 54,
    ry: 24,
    depth: 40,
    labelY: 196,
  },
  {
    id: 'hihat',
    element: 'hihat',
    label: 'Hi-Hat',
    x: 62,
    y: 116,
    rx: 48,
    ry: 14,
    labelY: 146,
  },
  {
    id: 'crash',
    element: 'crash',
    label: 'Crash',
    x: 112,
    y: 36,
    rx: 56,
    ry: 15,
    labelY: 67,
  },
  {
    id: 'crash2',
    element: 'crash',
    label: 'Crash',
    x: 302,
    y: 28,
    rx: 52,
    ry: 14,
    labelY: 56,
  },
  {
    id: 'ride',
    element: 'ride',
    label: 'Ride',
    x: 432,
    y: 58,
    rx: 62,
    ry: 17,
    labelY: 91,
  },
];

export const SECOND_CRASH_ID = 'crash2';

export const PIECE_BY_ID = new Map(
  KIT_PIECES.map((piece) => [piece.id, piece]),
);

/** The crash that a pad stands for, if there is only one to tell. */
export function crashIdOfPad(
  element: string,
  mapping: InputMapping,
  hasTwoCrashes: boolean,
): string | undefined {
  if (!hasTwoCrashes) {
    return 'crash';
  }

  if (element === SECOND_CRASH_ID) {
    return SECOND_CRASH_ID;
  }

  return mapping.crash2?.length ? 'crash' : undefined;
}

export function pieceIdOf(stroke: Stroke): string {
  return stroke.isSecondCrash ? SECOND_CRASH_ID : stroke.element;
}

/** Where each hand is held, which the butt of its stick points back to. */
export const HAND_HOME: Record<Hand, { x: number; y: number }> = {
  left: { x: 190, y: 262 },
  right: { x: 322, y: 262 },
};

/** Where each stick rests before its first stroke. */
export const REST_TIP: Record<Hand, { x: number; y: number }> = {
  left: { x: 170, y: 140 },
  right: { x: 345, y: 140 },
};
