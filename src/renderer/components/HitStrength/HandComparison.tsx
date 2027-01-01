import { useMemo, useSyncExternalStore } from 'react';
import { cn } from '../../cn';
import { ExerciseStroke } from '../../../exercises';
import { compareHands, HitStrength } from '../../services/hit-strength';

interface Props {
  strength: HitStrength;
  strokes: ExerciseStroke[];
  /** Beside the dial, or else under the page and clear of its key. */
  isBesideDial: boolean;
}

/** How even the hands were, to read once the playing stops. */
export function HandComparison({ strength, strokes, isBesideDial }: Props) {
  const version = useSyncExternalStore(strength.subscribe, strength.getVersion);
  const lines = useMemo(
    () => compareHands(strength.recentHits, strokes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [strength, strokes, version],
  );

  return lines.length > 0 ? (
    <div
      data-testid="hand-comparison"
      role="status"
      className={cn(
        isBesideDial ? 'top-6 left-6' : 'bottom-24 left-1/2 -translate-x-1/2',
        'absolute z-10 px-5 py-3 rounded-2xl bg-bg/90 border border-divider pointer-events-none font-ui text-center',
      )}
    >
      {lines.map((line) => (
        <div key={line} className="text-base font-semibold text-text-body">
          {line}
        </div>
      ))}
      <div className="text-xs text-text-muted">If you followed the letters</div>
    </div>
  ) : null;
}
