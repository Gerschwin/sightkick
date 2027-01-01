import { isEqual } from 'es-toolkit';
import { ScoreData } from '../../../types';

export interface ScoreSoFar {
  /** Out of the whole song, which is what the stars are for. */
  song: Required<ScoreData>;
  /** Out of the notes that have gone by. */
  played: Required<ScoreData>;
}

const NOTHING: Required<ScoreData> = {
  hitNotes: 0,
  totalNotes: 0,
  falseHits: 0,
};

/** How a song is going. Changes once a bar, as more often would distract. */
export class LiveScore {
  private score: ScoreSoFar = { song: NOTHING, played: NOTHING };
  private bar: number | undefined;
  private listeners = new Set<() => void>();

  /** The score is only worked out when it is another bar than before. */
  enterBar(bar: number, getScore: () => ScoreSoFar): void {
    if (bar !== this.bar) {
      this.bar = bar;
      this.set(getScore());
    }
  }

  /** It may have changed without getting to another bar. */
  refresh(): void {
    this.bar = undefined;
  }

  set(score: ScoreSoFar): void {
    if (!isEqual(score, this.score)) {
      this.score = score;
      this.listeners.forEach((listener) => listener());
    }
  }

  getSnapshot = (): ScoreSoFar => this.score;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };
}
