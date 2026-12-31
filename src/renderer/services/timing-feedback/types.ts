export interface ElementTiming {
  element: string;
  hits: number;
  /** Typical distance from the beat in real milliseconds; positive is late. */
  offsetMs: number;
}

/** How the latest hits sit against the beat, across the whole kit. */
export interface TimingSummary {
  hits: number;
  /** Typical distance from the beat in real milliseconds; positive is late. */
  offsetMs: number;
  /** The same over more hits, and before calibration. */
  rawOffsetMs: number;
}

export interface RunHit {
  tick: number;
  element: string;
  offsetMs: number;
}

/** Timing over a whole run of a song, rather than just recent hits. */
export interface TimingResult {
  /** Share of the available timing points earned by the notes hit, 0 to 1. */
  score: number;
  elements: ElementTiming[];
}
