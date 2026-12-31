import { DIAL_HITS, MAX_RECENT_HITS } from './constants';
import { median, timingPoints } from './helpers';
import { RunHit, TimingResult, TimingSummary } from './types';

/**
 * Collects how early or late the drums are hit. Medians are used throughout so a
 * single stray hit does not swing the result.
 */
export class TimingFeedback {
  private recent: number[] = [];
  private run: RunHit[] = [];
  private calibrationMs = 0;
  private listeners = new Set<() => void>();
  private summary: TimingSummary = this.summarize();

  record(element: string, offsetMs: number, tick = 0): void {
    this.run.push({ tick, element, offsetMs });
    this.recent = [...this.recent, offsetMs].slice(-MAX_RECENT_HITS);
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
    if (this.recent.length === 0) {
      return;
    }

    this.recent = [];
    this.emit();
  }

  /**
   * Playback moved to `tick`: recent hits no longer describe what is being
   * played, but the run keeps everything before that point, so pausing and
   * carrying on does not lose it.
   */
  rewindTo(tick: number): void {
    this.run = this.run.filter((hit) => hit.tick < tick);
    this.clear();
  }

  getRunResult(): TimingResult | undefined {
    if (this.run.length === 0) {
      return undefined;
    }

    const byElement = new Map<string, number[]>();
    let points = 0;

    this.run.forEach(({ element, offsetMs }) => {
      const calibrated = offsetMs - this.calibrationMs;

      points += timingPoints(calibrated);

      const offsets = byElement.get(element);

      if (offsets) {
        offsets.push(calibrated);
      } else {
        byElement.set(element, [calibrated]);
      }
    });

    return {
      score: points / this.run.length,
      elements: [...byElement].map(([element, offsets]) => ({
        element,
        hits: offsets.length,
        offsetMs: median(offsets),
      })),
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  getSummary = (): TimingSummary => this.summary;

  private summarize(): TimingSummary {
    return {
      hits: this.recent.length,
      offsetMs: median(this.recent.slice(-DIAL_HITS)) - this.calibrationMs,
      rawOffsetMs: median(this.recent),
    };
  }

  private emit(): void {
    this.summary = this.summarize();
    this.listeners.forEach((listener) => listener());
  }
}
