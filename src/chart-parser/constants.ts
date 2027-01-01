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
};

/** As tall as a bar for how hard a note was hit can be. */
export const STRENGTH_BAR_HEIGHT = 32;

/** Room for those bars, between the notes and what is written under them. */
export const STRENGTH_ROW_HEIGHT = 40;
