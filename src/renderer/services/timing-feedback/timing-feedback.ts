import { MAX_HITS_PER_ELEMENT } from './constants';
import { median } from './helpers';
import { TimingSummary } from './types';

/**
 * Collects how early or late each drum is hit. Medians are used throughout so a
 * single stray hit does not swing the result.
 */
export class TimingFeedback {
  private offsets = new Map<string, number[]>();
  private calibrationMs = 0;
  private listeners = new Set<() => void>();
  private summary: TimingSummary = this.summarize();

  record(element: string, offsetMs: number): void {
    const previous = this.offsets.get(element) ?? [];

    this.offsets.set(
      element,
      [...previous, offsetMs].slice(-MAX_HITS_PER_ELEMENT),
    );
    this.emit();
  }

  setCalibration(calibrationMs: number): void {
    if (calibrationMs === this.calibrationMs) {
      return;
    }

    this.calibrationMs = calibrationMs;
    this.emit();
  }

  clear(): void {
    if (this.offsets.size === 0) {
      return;
    }

    this.offsets.clear();
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  getSummary = (): TimingSummary => this.summary;

  private summarize(): TimingSummary {
    const all = [...this.offsets.values()].flat();

    return {
      elements: [...this.offsets].map(([element, offsets]) => {
        const typical = median(offsets);

        return {
          element,
          hits: offsets.length,
          offsetMs: typical - this.calibrationMs,
          lastOffsetMs: offsets[offsets.length - 1] - this.calibrationMs,
          spreadMs: median(offsets.map((offset) => Math.abs(offset - typical))),
        };
      }),
      hits: all.length,
      rawOffsetMs: median(all),
    };
  }

  private emit(): void {
    this.summary = this.summarize();
    this.listeners.forEach((listener) => listener());
  }
}
