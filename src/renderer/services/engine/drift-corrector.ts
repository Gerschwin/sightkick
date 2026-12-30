const SAMPLES = 30;
const TOLERANCE_SECONDS = 0.004;
// The audio clock can slip by a few buffers at once. Making that up any faster
// shows as a lurch.
const CORRECTION_SECONDS = 2;

/**
 * Keeps an animation in step with the audio without visible jumps. The audio
 * clock only moves when a buffer is filled, about every 20 ms, so single
 * readings are averaged, and any real drift is made up by playing very slightly
 * faster or slower for a moment.
 */
export class DriftCorrector {
  private total = 0;
  private count = 0;
  private correctingUntil: number | undefined;

  reset(): void {
    this.total = 0;
    this.count = 0;
    this.correctingUntil = undefined;
  }

  /** The speed to change to, relative to normal, if it should change now. */
  update(driftSeconds: number, nowMs: number): number | undefined {
    if (this.correctingUntil !== undefined) {
      if (nowMs < this.correctingUntil) {
        return undefined;
      }

      this.reset();

      return 1;
    }

    this.total += driftSeconds;
    this.count += 1;

    if (this.count < SAMPLES) {
      return undefined;
    }

    const drift = this.total / this.count;

    this.reset();

    if (Math.abs(drift) < TOLERANCE_SECONDS) {
      return undefined;
    }

    this.correctingUntil = nowMs + CORRECTION_SECONDS * 1000;

    return 1 + drift / CORRECTION_SECONDS;
  }
}
