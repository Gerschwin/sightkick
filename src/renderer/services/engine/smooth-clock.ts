import { clamp } from 'es-toolkit';

// About one step of the audio clock.
const MAX_ERROR_SECONDS = 0.03;
// Slow enough for the clock's steps to even out.
const CORRECTION_SECONDS = 0.3;

/**
 * Song time for drawing. The audio clock moves in steps longer than a picture
 * on the screen, so what follows it directly stops and starts.
 */
export class SmoothClock {
  private time: number | undefined;
  private updatedAt = 0;

  reset(): void {
    this.time = undefined;
  }

  /** `loopSeconds` is how far the time goes back when a loop comes round. */
  update(
    clockTime: number,
    rate: number,
    now: number,
    loopSeconds = 0,
  ): number {
    const passed = (now - this.updatedAt) / 1000;
    const maxError = MAX_ERROR_SECONDS * rate;

    this.updatedAt = now;

    if (this.time === undefined) {
      this.time = clockTime;

      return clockTime;
    }

    let next = this.time + passed * rate;

    if (loopSeconds > 0 && next - clockTime > loopSeconds / 2) {
      next -= loopSeconds;
    }

    next += (clockTime - next) * Math.min(1, passed / CORRECTION_SECONDS);
    this.time = clamp(next, clockTime - maxError, clockTime + maxError);

    return this.time;
  }
}
