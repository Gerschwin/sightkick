export interface ElementTiming {
  element: string;
  hits: number;
  /** Typical distance from the beat in real milliseconds; positive is late. */
  offsetMs: number;
  /** The latest hit on its own, on the same scale. */
  lastOffsetMs: number;
  /** Typical distance of a hit from `offsetMs`; lower is steadier. */
  spreadMs: number;
}

export interface TimingSummary {
  elements: ElementTiming[];
  hits: number;
  /** Typical offset across every drum, before calibration. */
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
  elements: Pick<ElementTiming, 'element' | 'hits' | 'offsetMs'>[];
}
