import { Stave, StaveNote } from 'vexflow';
import { parseChartFile } from 'scan-chart';

/** Whether the cymbals of a hi-hat are apart or together, where it matters. */
export type HatMark = 'open' | 'closed';

/** What is hit at one moment. */
export interface Onset {
  tick: number;
  keys: string[];
  accents?: string[];
  ghosts?: string[];
  graceNotes?: string[][];
  hatMark?: HatMark;
}

/** Music from a notation program, which is already where it should be. */
export interface WrittenMusic {
  resolution: number;
  /** In quarter notes a minute. */
  tempos: { tick: number; bpm: number }[];
  timeSignatures: { tick: number; numerator: number; denominator: number }[];
  onsets: Onset[];
  /** Where each bar starts, as it is played. */
  barTicks: number[];
  endTick: number;
}

export interface Note {
  notes: string[];
  duration: string;
  dots: number;
  isRest: boolean;
  tick: number;
  tupletId?: number;
  graceNotes?: string[][];
  accents?: string[];
  ghosts?: string[];
  hatMark?: HatMark;
}

export interface TempoMark {
  bpm: number;
  duration: string;
  dots: number;
}

export interface Measure {
  timeSig: [number, number];
  sigChange: boolean;
  hasClef: boolean;
  isCompound: boolean;
  startTick: number;
  endTick: number;
  notes: Note[];
  tuplets: TupletMeta[];
  tempo?: TempoMark;
}

export interface TupletMeta {
  id: number;
  numNotes: number;
  notesOccupied: number;
}

/** What following and marking a note needs to know of how it was drawn. */
export interface DrawnNote {
  getKeys: () => string[];
  /** In the order of the keys. */
  noteHeads: { getSVGElement: () => SVGElement | undefined }[];
  isRest: () => boolean;
  getAbsoluteX: () => number;
}

export interface DrawnStave {
  getX: () => number;
  getY: () => number;
  getWidth: () => number;
  getHeight: () => number;
}

export interface RenderData {
  stave: DrawnStave;
  measure: Measure;
  renderedNotes: RenderedNote[];
  yOffset: number;
  /** Missing when counts are switched off. */
  counts?: RenderedCount[];
  strip?: StripSection;
  /** Room for how hard each note was hit, if it was asked for. */
  strengthRow?: StrengthRow;
}

export interface StrengthRow {
  /** The middle of each of the measure's notes, in order. */
  xs: number[];
  /** Where the bars stand, from the top of the row of music. */
  bottom: number;
}

/** A measure drawn as a staff. */
export interface StaffRenderData extends RenderData {
  stave: Stave;
  renderedNotes: (RenderedNote & { note: StaveNote })[];
}

/** One measure of the scrolling layout, where the song is a single long row. */
export interface StripSection {
  element: HTMLElement;
  /** The point on the row that meets the playhead at each tick, in order. */
  anchors: StripAnchor[];
}

export interface StripAnchor {
  tick: number;
  x: number;
}

export type ParsedChart = ReturnType<typeof parseChartFile>;

export interface RenderedCount {
  tick: number;
  element: SVGElement;
}

export interface RenderedNote {
  tick: number;
  note: DrawnNote;
  accents?: string[];
  ghosts?: string[];
}
