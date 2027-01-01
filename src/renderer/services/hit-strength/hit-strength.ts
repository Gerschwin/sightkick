export interface Hit {
  tick: number;
  element: string;
  /** From 1 to 127, as the kit sends it. */
  value: number;
  /** False for an accent that was too soft, or a ghost note too loud. */
  counts: boolean;
}

/** A hit on a note, or another on one that has been hit already. */
export interface Strike extends Hit {
  isExtra: boolean;
}

interface RoundHit extends Hit {
  round: number;
}

export interface ShownHit extends Hit {
  /** From the last time round, and not played yet this time. */
  isOld: boolean;
}

/** Enough to be fair to both hands, yet recent enough to show a change. */
const MAX_RECENT_HITS = 200;
const keyOf = (tick: number, element: string) => `${tick} ${element}`;

/** How hard each note was hit, the last time it was played. */
export class HitStrength {
  private hits = new Map<string, RoundHit>();
  private recent: RoundHit[] = [];
  private round = 0;
  private version = 0;
  private listeners = new Set<() => void>();

  record({ isExtra, ...hit }: Strike): void {
    const key = keyOf(hit.tick, hit.element);
    const last = this.hits.get(key);
    const previous = last?.round === this.round ? last : undefined;
    const next: RoundHit = { ...hit, round: this.round };

    // Of a flam's two strokes, the harder is the main one.
    if (isExtra && previous) {
      next.value = Math.max(previous.value, hit.value);
      next.counts = previous.counts;
    }

    this.hits.set(key, next);
    this.recent = [
      ...this.recent.filter((other) => other !== previous),
      next,
    ].slice(-MAX_RECENT_HITS);
    this.emit();
  }

  /** The loop came round: notes missed the last time no longer have a hit. */
  startRound(): void {
    for (const [key, { round }] of this.hits) {
      if (round < this.round) {
        this.hits.delete(key);
      }
    }

    this.round += 1;
    this.emit();
  }

  /** Playback moved, which only starts again if there was something to lose. */
  rewind(): void {
    if ([...this.hits.values()].some(({ round }) => round === this.round)) {
      this.startRound();
    }
  }

  clear(): void {
    this.hits.clear();
    this.recent = [];
    this.emit();
  }

  get(tick: number, element: string): ShownHit | undefined {
    const hit = this.hits.get(keyOf(tick, element));

    return hit && { ...hit, isOld: hit.round < this.round };
  }

  get recentHits(): readonly Hit[] {
    return this.recent;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Changes whenever anything here does. */
  getVersion = (): number => this.version;

  private emit(): void {
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }
}
