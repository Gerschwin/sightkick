import { clamp } from 'es-toolkit';
import { ParsedChart, RenderData } from '../../../chart-parser/types';
import { ticksToSeconds } from '../../../chart-parser/timing';
import { SmoothClock } from './smooth-clock';

interface Stop {
  time: number;
  x: number;
}

const CULL_STEP = 200;

/** Slides the scrolling layout so that the current note stays at the playhead. */
export class StaffScroller {
  private trackEl: HTMLElement | undefined;
  private renderData: RenderData[] = [];
  private stops: Stop[] = [];
  private clock = new SmoothClock();
  private rate = 0;
  private time: number | undefined;
  private x = 0;
  private culledAt: number | undefined;
  private frame: number | undefined;

  get isActive(): boolean {
    return this.trackEl !== undefined && this.stops.length > 0;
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
    if (rate > 0 && this.rate === 0) {
      this.clock.reset();
    }

    this.rate = rate;
    this.schedule();
  }

  follow(time: number): void {
    const hasMoved = time !== this.time;

    this.time = time;

    if (this.rate > 0) {
      this.schedule();
    } else if (hasMoved) {
      this.moveTo(this.xAt(time));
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

    if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame);
      this.frame = undefined;
    }
  }

  private invalidate(): void {
    this.time = undefined;
    this.culledAt = undefined;
    this.clock.reset();
  }

  private schedule(): void {
    if (this.frame !== undefined || this.rate === 0 || !this.isActive) {
      return;
    }

    this.frame = requestAnimationFrame((now) => {
      this.frame = undefined;

      if (this.rate > 0 && this.time !== undefined) {
        this.moveTo(this.xAt(this.clock.update(this.time, now, this.rate)));
      }

      this.schedule();
    });
  }

  private xAt(time: number): number {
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
    this.trackEl.style.transform = `translate3d(${-x}px, 0, 0)`;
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
