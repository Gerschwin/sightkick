/** Only recent hits count, so the readout follows you as you improve. */
export const MAX_HITS_PER_ELEMENT = 32;

export const MIN_HITS_FOR_VERDICT = 4;

export const MIN_HITS_TO_CALIBRATE = 16;

export const ON_TIME_MS = 15;

/** Offset at either end of a timing meter; anything beyond sits at the end. */
export const METER_RANGE_MS = 60;

/** How much a hit earns by its distance from the beat, closest first. */
export const TIMING_BANDS = [
  { withinMs: 30, points: 1 },
  { withinMs: 60, points: 0.6 },
  { withinMs: Infinity, points: 0.25 },
];
