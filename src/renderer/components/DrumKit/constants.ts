import { Hand } from '../../../chart-parser/sticking';

export interface KitPiece {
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
    element: 'kick',
    label: 'Kick',
    x: 258,
    y: 142,
    rx: 46,
    ry: 46,
    labelY: 166,
  },
  {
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
    element: 'hihat',
    label: 'Hi-Hat',
    x: 62,
    y: 116,
    rx: 48,
    ry: 14,
    labelY: 146,
  },
  {
    element: 'crash',
    label: 'Crash',
    x: 112,
    y: 36,
    rx: 56,
    ry: 15,
    labelY: 67,
  },
  { element: 'ride', label: 'Ride', x: 432, y: 58, rx: 62, ry: 17, labelY: 91 },
];

export const PIECE_BY_ELEMENT = new Map(
  KIT_PIECES.map((piece) => [piece.element, piece]),
);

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
