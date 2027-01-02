import { ReactNode } from 'react';
import { Note } from '../../../chart-parser/types';

interface ExtraSymbol {
  label: string;
  color?: string;
  isIn: (note: Note) => boolean;
  /** Drawn in a box of 16 by 16. */
  shape: ReactNode;
}

const hasKey = (key: string) => (note: Note) => note.notes.includes(key);
const CROSS = <path d="M4 4l8 8M12 4l-8 8" />;
const TRIANGLE = <path d="M8 3l5 10H3z" fill="currentColor" />;

/** What only some music has, so is only in the key when it is needed. */
export const EXTRA_SYMBOLS: ExtraSymbol[] = [
  {
    label: 'Open hi-hat',
    isIn: ({ hatMark }) => hatMark === 'open',
    shape: <circle cx="8" cy="8" r="5" />,
  },
  {
    label: 'Closed hi-hat',
    isIn: ({ hatMark }) => hatMark === 'closed',
    shape: <path d="M8 3v10M3 8h10" />,
  },
  { label: 'Hi-hat foot (below)', isIn: hasKey('d/4/x2'), shape: CROSS },
  {
    label: 'Cross-stick',
    color: 'var(--color-snare)',
    isIn: hasKey('c/5/ci'),
    shape: (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <circle cx="8" cy="8" r="3" fill="currentColor" />
      </>
    ),
  },
  {
    label: 'Ride bell',
    color: 'var(--color-ride)',
    isIn: hasKey('f/5/d'),
    shape: <path d="M8 2l6 6l-6 6l-6-6z" fill="currentColor" />,
  },
  {
    label: 'Crash 2 (higher)',
    color: 'var(--color-crash)',
    isIn: hasKey('b/5/x2'),
    shape: CROSS,
  },
  { label: 'Splash (highest)', isIn: hasKey('c/6/x2'), shape: CROSS },
  {
    label: 'China',
    isIn: hasKey('c/6/cx'),
    shape: (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <path d="M5 5l6 6M11 5l-6 6" />
      </>
    ),
  },
  { label: 'Cowbell', isIn: hasKey('e/5/tu'), shape: TRIANGLE },
  { label: 'Tambourine (lower)', isIn: hasKey('b/4/tu'), shape: TRIANGLE },
];
