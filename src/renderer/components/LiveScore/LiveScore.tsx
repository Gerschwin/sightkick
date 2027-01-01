import { useSyncExternalStore } from 'react';
import { calculateAccuracy, getStarRating } from '../../scoring';
import { LiveScore as LiveScoreStore } from '../../services/live-score';
import { Stars } from '../Stars';

interface Props {
  score: LiveScoreStore;
}

/** The stars earned so far, and how many of the notes that went by were hit. */
export function LiveScore({ score }: Props) {
  const { song, played } = useSyncExternalStore(
    score.subscribe,
    score.getSnapshot,
  );
  // Nothing hit yet is more likely listening, or a rest, than playing badly.
  const accuracy =
    played.hitNotes > 0
      ? `${Math.round(calculateAccuracy(played) * 100)}%`
      : '–';

  return (
    <div
      data-testid="live-score"
      title="Stars earned so far, and your accuracy"
      className="flex items-center gap-3 shrink-0"
    >
      <Stars
        rating={getStarRating(song)}
        perfect={song.totalNotes > 0 && calculateAccuracy(song) === 1}
        className="gap-1"
      />
      <div
        data-testid="live-accuracy"
        className="w-[5ch] text-[18px] text-text-body font-ui tabular-nums"
      >
        {accuracy}
      </div>
    </div>
  );
}
