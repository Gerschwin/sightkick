const CORRECTION = 0.05;
const MAX_DRIFT_SECONDS = 0.1;

/**
 * The audio clock only moves when a buffer is filled, about every 20 ms, which
 * shows as judder on anything that scrolls. This runs on frame time instead and
 * is eased towards the audio clock, jumping only when playback does.
 */
export class SmoothClock {
  private time: number | undefined;
  private updatedAt = 0;

  reset(): void {
    this.time = undefined;
  }

  update(audioTime: number, nowMs: number, rate: number): number {
    const elapsed = Math.max(0, nowMs - this.updatedAt) / 1000;
    const predicted =
      this.time === undefined ? audioTime : this.time + elapsed * rate;
    const drift = audioTime - predicted;

    this.updatedAt = nowMs;
    this.time =
      Math.abs(drift) > MAX_DRIFT_SECONDS
        ? audioTime
        : predicted + drift * CORRECTION;

    return this.time;
  }
}
