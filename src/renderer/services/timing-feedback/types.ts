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
