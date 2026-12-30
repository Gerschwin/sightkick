// Corrects quickly after a start or a change, then barely at all, so that the
// audio clock's jumps don't show.
const QUICK_CORRECTION = 0.2;
const SETTLED_CORRECTION = 0.01;
const SETTLING = 0.95;
const NOTICEABLE_DRIFT_SECONDS = 0.04;
const MAX_DRIFT_SECONDS = 0.1;

/**
 * The audio clock only moves when a buffer is filled, about every 20 ms, which
 * shows as judder on anything that scrolls. This runs on frame time instead and
 * is eased towards the audio clock, jumping only when playback does.
 */
export class SmoothClock {
  private time: number | undefined;
  private updatedAt = 0;
  private rate = 0;
  private correction = QUICK_CORRECTION;

  reset(): void {
    this.time = undefined;
  }

  update(audioTime: number, nowMs: number, rate: number): number {
    const elapsed = Math.max(0, nowMs - this.updatedAt) / 1000;
    const predicted =
      this.time === undefined ? audioTime : this.time + elapsed * rate;
    const drift = audioTime - predicted;

    this.correction =
      this.time === undefined ||
      rate !== this.rate ||
      Math.abs(drift) > NOTICEABLE_DRIFT_SECONDS
        ? QUICK_CORRECTION
        : Math.max(SETTLED_CORRECTION, this.correction * SETTLING);
    this.rate = rate;
    this.updatedAt = nowMs;
    this.time =
      Math.abs(drift) > MAX_DRIFT_SECONDS
        ? audioTime
        : predicted + drift * this.correction;

    return this.time;
  }
}
