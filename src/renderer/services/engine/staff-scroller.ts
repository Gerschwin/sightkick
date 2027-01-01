import { clamp } from 'es-toolkit';
import { ParsedChart, RenderData } from '../../../chart-parser/types';
import { ticksToSeconds } from '../../../chart-parser/timing';
import { DriftCorrector } from './drift-corrector';

interface Stop {
  time: number;
  x: number;
}

const CULL_STEP = 200;
const MAX_DRIFT_SECONDS = 0.1;

/**
 * How early to show things so that they meet the beat as it is heard: about two
 * frames for a picture to reach the screen, and half of the audio clock's 20 ms
 * step, which is how far behind it reads on average.
 */
export const DISPLAY_LEAD_SECONDS = 0.045;

// Keeps the animation alive after its last note, until playback stops. This is
// part of the animation because browsers won't run one with an `endDelay` apart
// from the app's own work.
const HOLD_SECONDS = 10 * 60;

function transformAt(x: number): string {
  return `translate3d(${-x}px, 0, 0)`;
}

/**
 * Slides the scrolling layout so that the current note stays at the playhead.
 * While playing, the movement is one animation of the whole song: the browser
 * runs it apart from the app's own work, so it stays even when that is busy.
 */
export class StaffScroller {
  private trackEl: HTMLElement | undefined;
  private renderData: RenderData[] = [];
  private stops: Stop[] = [];
  private animation: Animation | undefined;
  private corrector = new DriftCorrector();
  private rate = 0;
  private offset = 0;
  private time: number | undefined;
  private x = 0;
  private culledAt: number | undefined;

  get isActive(): boolean {
    return this.trackEl !== undefined && this.stops.length > 0;
  }

  /** Whether the music is on one row that stays put, with no track to move. */
  get isStill(): boolean {
    return this.trackEl === undefined && this.stops.length > 0;
  }

  /** How far ahead of the audio to draw, in song time. */
  get lead(): number {
    return this.stops.length > 0
      ? (DISPLAY_LEAD_SECONDS + this.offset) * this.rate
      : 0;
  }

  /** Shows everything this much earlier than usual, or later if negative. */
  setOffset(seconds: number): void {
    if (seconds === this.offset) {
      return;
    }

    this.offset = seconds;

    // Moves at once, so that the change can be judged by ear.
    if (this.animation && this.time !== undefined) {
      this.corrector.reset();
      this.animation.updatePlaybackRate(this.rate);
      this.jumpTo(this.animation, this.time + this.lead);
    }
  }

  setTrack(trackEl: HTMLElement | undefined): void {
    this.trackEl = trackEl;
    this.invalidate();
  }

  setMusic(chart: ParsedChart | undefined, renderData: RenderData[]): void {
    this.renderData = renderData;
    this.stops = chart
      ? renderData.flatMap(({ strip }) =>
          (strip?.anchors ?? []).map(({ tick, x }) => ({
            time: ticksToSeconds(tick, chart.resolution, chart.tempos),
            x,
          })),
        )
      : [];
    this.invalidate();
  }

  /** How fast song time passes, or 0 while it is stopped. */
  setRate(rate: number): void {
    if (rate === this.rate) {
      return;
    }

    this.rate = rate;
    this.corrector.reset();

    if (rate === 0) {
      this.stop();
    } else if (this.animation) {
      this.animation.updatePlaybackRate(rate);
    } else {
      this.start();
    }
  }

  follow(time: number): void {
    const hasMoved = time !== this.time;

    this.time = time;

    if (this.rate === 0) {
      if (hasMoved) {
        this.moveTo(this.xAt(time));
      }
    } else if (this.animation) {
      this.keepInStep(this.animation, time);
    } else {
      this.start();
    }
  }

  /** Looks around while stopped. The next change of position returns. */
  pan(distance: number): void {
    if (this.isActive && this.rate === 0) {
      this.moveTo(
        clamp(
          this.x + distance,
          this.stops[0].x,
          this.stops[this.stops.length - 1].x,
        ),
      );
    }
  }

  panToMeasure(index: number): void {
    const anchor = this.renderData[index]?.strip?.anchors[0];

    if (anchor) {
      this.pan(anchor.x - this.x);
    }
  }

  dispose(): void {
    this.rate = 0;
    this.animation?.cancel();
    this.animation = undefined;
  }

  private invalidate(): void {
    this.animation?.cancel();
    this.animation = undefined;
    this.corrector.reset();
    this.time = undefined;
    this.culledAt = undefined;
  }

  private start(): void {
    if (!this.trackEl || !this.isActive || this.time === undefined) {
      return;
    }

    const { stops } = this;
    const first = stops[0].time;
    const last = stops[stops.length - 1];
    const duration = last.time - first + HOLD_SECONDS;

    this.animation = this.trackEl.animate(
      [
        ...stops.map(({ time, x }) => ({
          offset: (time - first) / duration,
          transform: transformAt(x),
        })),
        { offset: 1, transform: transformAt(last.x) },
      ],
      { duration: duration * 1000, fill: 'both' },
    );
    this.animation.playbackRate = this.rate;
    this.jumpTo(this.animation, this.time + this.lead);
  }

  private stop(): void {
    if (!this.animation) {
      return;
    }

    this.moveTo(this.xAt(this.timeOf(this.animation)));
    this.animation.cancel();
    this.animation = undefined;
  }

  private keepInStep(animation: Animation, audioTime: number): void {
    const time = audioTime + this.lead;
    const shown = this.timeOf(animation);
    const drift = time - shown;

    // Playback itself has jumped, as at the end of a loop.
    if (Math.abs(drift) > MAX_DRIFT_SECONDS) {
      this.corrector.reset();
      animation.updatePlaybackRate(this.rate);
      this.jumpTo(animation, time);

      return;
    }

    const speed = this.corrector.update(drift / this.rate, performance.now());

    if (speed !== undefined) {
      animation.updatePlaybackRate(this.rate * speed);
    }

    this.x = this.xAt(shown);
    this.cull();
  }

  private timeOf(animation: Animation): number {
    return this.stops[0].time + Number(animation.currentTime ?? 0) / 1000;
  }

  private jumpTo(animation: Animation, time: number): void {
    // Before the first note this is negative, and the staff waits there.
    animation.currentTime = (time - this.stops[0].time) * 1000;
    this.x = this.xAt(time);
    this.cull();
  }

  xAt(time: number): number {
    const { stops } = this;

    if (stops.length === 0) {
      return 0;
    }

    let low = 0;
    let high = stops.length - 1;

    while (low < high) {
      const middle = Math.ceil((low + high) / 2);

      if (stops[middle].time <= time) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }

    const previous = stops[low];
    const next = stops[low + 1];

    if (!next || next.time <= previous.time) {
      return previous.x;
    }

    return (
      previous.x +
      clamp((time - previous.time) / (next.time - previous.time), 0, 1) *
        (next.x - previous.x)
    );
  }

  private moveTo(x: number): void {
    if (!this.trackEl || !this.isActive) {
      return;
    }

    this.x = x;
    this.trackEl.style.transform = transformAt(x);
    this.cull();
  }

  /** Keeps only the measures on or near the screen drawn. */
  private cull(): void {
    if (
      this.culledAt !== undefined &&
      Math.abs(this.x - this.culledAt) < CULL_STEP
    ) {
      return;
    }

    this.culledAt = this.x;

    // The playhead can be near one side, and the smallest zoom fits in twice as
    // much music.
    const reach = window.innerWidth * 2 + CULL_STEP;

    this.renderData.forEach(({ strip, stave }) => {
      if (!strip) {
        return;
      }

      const left = stave.getX();
      const isNear =
        left < this.x + reach && left + stave.getWidth() > this.x - reach;

      strip.element.style.display = isNear ? '' : 'none';
    });
  }
}
