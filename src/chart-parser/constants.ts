export const KEY_TO_ELEMENT: Record<string, string> = {
  'e/4': 'kick',
  'f/4': 'kick',
  'c/5': 'snare',
  'g/5/x2': 'hihat',
  'f/5/x2': 'ride',
  'a/5/x2': 'crash',
  'e/5': 'tom1',
  'd/5': 'tom2',
  'a/4': 'tom3',
  // Only in music from a notation program, and played on the same pad as above.
  'c/5/ci': 'snare',
  'f/5/d': 'ride',
  'b/5/x2': 'crash',
  'c/6/x2': 'splash',
  'c/6/cx': 'china',
  'e/5/tu': 'cowbell',
  'b/4/tu': 'tambourine',
  'd/4/x2': 'hatfoot',
};

/** The snare's rim, struck with the stick lying across the drum. */
export const CROSS_STICK_KEY = 'c/5/ci';

/** What few kits have, so it only counts once a pad is chosen for it. */
export const EXTRA_ELEMENTS = new Set([
  'splash',
  'china',
  'cowbell',
  'tambourine',
  'hatfoot',
]);

/** Played with a foot, so it takes neither hand. */
export const FOOT_ELEMENTS = new Set(['kick', 'hatfoot']);

/** As tall as a bar for how hard a note was hit can be. */
export const STRENGTH_BAR_HEIGHT = 32;

/** Room for those bars, between the notes and what is written under them. */
export const STRENGTH_ROW_HEIGHT = 40;
