/** Only the latest hits move the dial, so that it follows you as you play. */
export const DIAL_HITS = 12;

/** Calibration looks further back, for a steadier average. */
export const MAX_RECENT_HITS = 32;

export const MIN_HITS_FOR_VERDICT = 4;

export const MIN_HITS_TO_CALIBRATE = 16;

export const ON_TIME_MS = 15;

/** How much a hit earns by its distance from the beat, closest first. */
export const TIMING_BANDS = [
  { withinMs: 30, points: 1 },
  { withinMs: 60, points: 0.6 },
  { withinMs: Infinity, points: 0.25 },
];
