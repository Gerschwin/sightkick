import { StaveNote } from 'vexflow';
import { getMeasureCounts } from './counts';
import { Measure } from './types';

export interface StripMeasure {
  measure: Measure;
  /** Formatted, so that the space each note needs is known. */
  staveNotes: StaveNote[];
  /** Room taken by the clef, time signature and so on. */
  headerWidth: number;
}

export interface StripPlacement {
  x: number;
  width: number;
  xAt: (tick: number) => number;
}

// Tighter spacing scrolls slower, which looks smoother, and shows more ahead.
const MIN_QUARTER_WIDTH = 100;
const MAX_SONG_QUARTER_WIDTH = 200;
// Bars busier than this share of the song are widened on their own, so that one
// fill doesn't stretch everything.
const TYPICAL_BUSYNESS = 0.9;
// Small enough for a bar of sixteenths to fit the narrowest spacing.
const BARLINE_GAP = 15;
const NOTE_GAP = 4;
const SIDE_ACCENT_WIDTH = 14;
const COUNT_CHARACTER_WIDTH = 7.5;

export function quarterTicks({ startTick, endTick, timeSig }: Measure): number {
  return (endTick - startTick) / ((timeSig[0] * 4) / timeSig[1]);
}

/** How far a note reaches to each side of the middle of its head. */
function noteReach({ measure, staveNotes }: StripMeasure, index: number) {
  const staveNote = staveNotes[index];
  const { accents, notes } = measure.notes[index];
  const { totalLeftPx, totalRightPx } = staveNote
    .checkTickContext()
    .getMetrics();
  const half = staveNote.getGlyphProps().getWidth() / 2;
  const hasSideAccent =
    !!accents?.length && !notes.every((key) => accents.includes(key));

  return {
    left: half + totalLeftPx,
    right: half + totalRightPx + (hasSideAccent ? SIDE_ACCENT_WIDTH : 0),
  };
}

function barlineGap(strip: StripMeasure | undefined): number {
  return strip?.staveNotes.length
    ? Math.max(BARLINE_GAP, noteReach(strip, 0).left + NOTE_GAP)
    : BARLINE_GAP;
}

/** The narrowest quarter note that keeps everything in a measure apart. */
function requiredQuarterWidth(
  strip: StripMeasure,
  next: StripMeasure | undefined,
  showCounts: boolean,
): number {
  const { measure } = strip;
  const { notes, endTick } = measure;
  const quarter = quarterTicks(measure);
  const widths = notes.map((note, index) => {
    const isLast = index === notes.length - 1;
    const ticks = (isLast ? endTick : notes[index + 1].tick) - note.tick;
    const following = isLast
      ? barlineGap(next)
      : noteReach(strip, index + 1).left;
    const space = noteReach(strip, index).right + NOTE_GAP + following;

    return ticks > 0 ? (space * quarter) / ticks : 0;
  });

  if (showCounts) {
    getMeasureCounts(measure).forEach(({ tick, label }, index, counts) => {
      const following = counts[index + 1];

      if (following && following.tick > tick) {
        const space =
          ((label.length + following.label.length) / 2) *
            COUNT_CHARACTER_WIDTH +
          NOTE_GAP;

        widths.push((space * quarter) / (following.tick - tick));
      }
    });
  }

  return Math.max(0, ...widths);
}

/**
 * Lays measures end to end with notes spaced by time rather than by symbol, so
 * that the row scrolls at a steady speed. Only bars too busy for the shared
 * spacing, and those that open with a new time signature, take extra room.
 */
export function planStrip(
  measures: StripMeasure[],
  showCounts: boolean,
): StripPlacement[] {
  const required = measures.map((strip, index) =>
    requiredQuarterWidth(strip, measures[index + 1], showCounts),
  );
  const typical =
    [...required].sort((a, b) => a - b)[
      Math.floor((required.length - 1) * TYPICAL_BUSYNESS)
    ] ?? 0;
  const songQuarterWidth = Math.min(
    MAX_SONG_QUARTER_WIDTH,
    Math.max(MIN_QUARTER_WIDTH, typical),
  );
  let x = 0;

  return measures.map((strip, index) => {
    const { measure, headerWidth } = strip;
    const { startTick, endTick, hasClef, sigChange } = measure;
    const tickWidth =
      Math.max(songQuarterWidth, required[index]) / quarterTicks(measure);
    const header = hasClef || sigChange ? headerWidth : 0;
    const start = x;
    const origin = start + header + barlineGap(strip);
    // The next measure's opening gap counts towards this one's last beat.
    const end =
      origin +
      (endTick - startTick) * tickWidth -
      barlineGap(measures[index + 1]);

    x = end;

    return {
      x: start,
      width: end - start,
      xAt: (tick) => origin + (tick - startTick) * tickWidth,
    };
  });
}
