import { InputMapping } from '../../../types';
import { EXTRA_ELEMENTS } from '../../../chart-parser/constants';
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
  /** The body behind a drum or bell that faces the drummer. */
  body?: { width: number; height: number };
  /** How far a cymbal leans, in degrees. */
  tilt?: number;
  /** The legs or stand that hold it up. */
  stand?: string;
  labelX?: number;
  labelY: number;
}

export const KIT_WIDTH = 540;

export const KIT_HEIGHT = 334;

/** Looking down from the drummer's stool, back to front. */
export const KIT_PIECES: KitPiece[] = [
  {
    id: 'kick',
    element: 'kick',
    label: 'Kick',
    x: 286,
    y: 226,
    rx: 66,
    ry: 46,
    body: { width: 80, height: 98 },
    labelX: 328,
    labelY: 250,
  },
  {
    id: 'tom1',
    element: 'tom1',
    label: 'Tom 1',
    x: 222,
    y: 104,
    rx: 38,
    ry: 31,
    depth: 28,
    stand: 'M264 140v20M254 140h20',
    labelY: 149,
  },
  {
    id: 'tom2',
    element: 'tom2',
    label: 'Tom 2',
    x: 306,
    y: 101,
    rx: 42,
    ry: 34,
    depth: 32,
    labelY: 152,
  },
  {
    id: 'cowbell',
    element: 'cowbell',
    label: 'Cowbell',
    x: 282,
    y: 196,
    rx: 21,
    ry: 11,
    body: { width: 24, height: 24 },
    labelY: 219,
  },
  {
    id: 'china',
    element: 'china',
    label: 'China',
    x: 501,
    y: 166,
    rx: 37,
    ry: 23,
    tilt: -8,
    stand: 'M500 190v100',
    labelY: 184,
  },
  {
    id: 'tom3',
    element: 'tom3',
    label: 'Tom 3',
    x: 428,
    y: 212,
    rx: 56,
    ry: 39,
    depth: 58,
    stand: 'M386 292l-6 26M470 292l6 26',
    labelY: 288,
  },
  {
    id: 'snare',
    element: 'snare',
    label: 'Snare',
    x: 200,
    y: 196,
    rx: 52,
    ry: 37,
    depth: 26,
    stand: 'M200 252v34l-22 18M200 286l20 20',
    labelY: 250,
  },
  {
    id: 'hihat',
    element: 'hihat',
    label: 'Hi-Hat',
    x: 76,
    y: 132,
    rx: 54,
    ry: 38,
    tilt: 3,
    stand: 'M78 170l14 98l-34 30M92 268l30 28',
    labelY: 161,
  },
  {
    id: 'crash',
    element: 'crash',
    label: 'Crash',
    x: 142,
    y: 50,
    rx: 62,
    ry: 40,
    tilt: 8,
    stand: 'M146 88l22 148l-22 30M168 236l20 24',
    labelY: 80,
  },
  {
    id: 'splash',
    element: 'splash',
    label: 'Splash',
    x: 236,
    y: 35,
    rx: 31,
    ry: 20,
    stand: 'M236 55v60',
    labelY: 51,
  },
  {
    id: 'tambourine',
    element: 'tambourine',
    label: 'Tambourine',
    x: 36,
    y: 218,
    rx: 31,
    ry: 20,
    depth: 9,
    labelY: 261,
  },
  {
    id: 'crash2',
    element: 'crash',
    label: 'Crash',
    x: 328,
    y: 39,
    rx: 56,
    ry: 34,
    tilt: -4,
    stand: 'M332 70l22 150',
    labelY: 64,
  },
  {
    id: 'ride',
    element: 'ride',
    label: 'Ride',
    x: 456,
    y: 92,
    rx: 68,
    ry: 45,
    tilt: -5,
    stand: 'M452 134l-12 66',
    labelY: 127,
  },
];

export const SECOND_CRASH_ID = 'crash2';

/** Part of the snare, like the pad it is hit on. */
export const RIM_ID = 'snarerim';

/** The hi-hat's, which can be played by itself. */
export const PEDAL_ID = 'hatfoot';

export const PIECE_BY_ID = new Map(
  KIT_PIECES.map((piece) => [piece.id, piece]),
);

/** The everyday piece that a pad belongs to, if any. */
function ownerOf(pad: string, mapping: InputMapping): string | undefined {
  return Object.entries(mapping).find(
    ([element, pads]) => !EXTRA_ELEMENTS.has(element) && pads?.includes(pad),
  )?.[0];
}

/** A stroke as it is played, if that is on another piece. */
function onStandIn(stroke: Stroke, mapping: InputMapping): Stroke {
  const owner = mapping[stroke.element as keyof InputMapping]
    ?.map((pad) => ownerOf(pad, mapping))
    .find((element) => element);

  if (!owner) {
    return stroke;
  }

  if (owner === RIM_ID) {
    return { ...stroke, element: 'snare', isCrossStick: true };
  }

  return owner === SECOND_CRASH_ID
    ? { ...stroke, element: 'crash', isSecondCrash: true }
    : { ...stroke, element: owner };
}

/**
 * The pieces that have a pad, as set up in the drum mapping. Without any, a kit
 * with one of each. Extra pieces are only there in songs that use them, and not
 * when a pad of another piece stands in.
 */
export function piecesWithPads(
  mapping: InputMapping,
  used: ReadonlySet<string> = new Set(),
): KitPiece[] {
  const hasPad = (id: string) => !!mapping[id as keyof InputMapping]?.length;
  const isSetUp =
    KIT_PIECES.some(({ id }) => !EXTRA_ELEMENTS.has(id) && hasPad(id)) ||
    hasPad(RIM_ID);

  return KIT_PIECES.filter(({ id }) => {
    if (EXTRA_ELEMENTS.has(id)) {
      const pads = mapping[id as keyof InputMapping] ?? [];

      return (
        used.has(id) && (!isSetUp || pads.some((pad) => !ownerOf(pad, mapping)))
      );
    }

    if (id === SECOND_CRASH_ID) {
      return hasPad('crash') && hasPad(id);
    }

    return (
      !isSetUp ||
      hasPad(id) ||
      (id === 'crash' && hasPad(SECOND_CRASH_ID)) ||
      (id === 'snare' && hasPad(RIM_ID))
    );
  });
}

export function pieceIdOf(stroke: Stroke): string {
  return stroke.isSecondCrash ? SECOND_CRASH_ID : stroke.element;
}

/** What there is to play on the pieces shown. One crash does for two. */
export function strokesOnPieces(
  strokes: Stroke[],
  pieces: KitPiece[],
  mapping: InputMapping = {},
): Stroke[] {
  const ids = new Set(pieces.map(({ id }) => id));

  // The pedal is part of the hi-hat.
  if (ids.has('hihat')) {
    ids.add(PEDAL_ID);
  }

  return strokes
    .map((stroke) =>
      EXTRA_ELEMENTS.has(stroke.element) && !ids.has(stroke.element)
        ? onStandIn(stroke, mapping)
        : stroke,
    )
    .map((stroke) =>
      stroke.isSecondCrash && !ids.has(SECOND_CRASH_ID)
        ? { ...stroke, isSecondCrash: false }
        : stroke,
    )
    .filter((stroke) => ids.has(pieceIdOf(stroke)));
}

/** Where the drummer's hands come from, so which way each stick points. */
export const HAND_HOME: Record<Hand, { x: number; y: number }> = {
  left: { x: 140, y: 350 },
  right: { x: 318, y: 350 },
};

/** Where both sticks wait when there is nothing to play. */
export const REST_PIECE_ID = 'snare';
