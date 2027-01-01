import { memo, useSyncExternalStore } from 'react';
import { RenderData } from '../../../chart-parser/types';
import { STRENGTH_BAR_HEIGHT } from '../../../chart-parser/constants';
import {
  ACCENT_VALUE_THRESHOLD,
  GHOST_VALUE_THRESHOLD,
} from '../../services/engine/constants';
import { elementOf, keyPrefix } from '../../services/engine/helpers';
import { HitStrength } from '../../services/hit-strength';

interface Props {
  strength: HitStrength;
  renderData: RenderData[];
  enableColors: boolean;
  /** Bars past this only show what comes round next. */
  loopTicks: number;
}

interface BarProps {
  element: string;
  left: number;
  top: number;
  width: number;
  /** Where the line is: accents have to reach it, and ghosts stay under. */
  limit?: number;
  isGhost: boolean;
  value?: number;
  counts: boolean;
  isOld: boolean;
  color: string;
}

const MAX_VALUE = 127;
const SINGLE_WIDTH = 8;
const SHARED_WIDTH = 5;
const GAP = 1;
const heightOf = (value: number) =>
  (Math.min(value, MAX_VALUE) / MAX_VALUE) * STRENGTH_BAR_HEIGHT;
const Bar = memo(function StrengthBar({
  element,
  left,
  top,
  width,
  limit,
  isGhost,
  value,
  counts,
  isOld,
  color,
}: BarProps) {
  return (
    <div
      data-testid="strength-bar"
      data-element={element}
      data-value={value}
      data-missed={value !== undefined && !counts ? 'true' : undefined}
      data-old={isOld ? 'true' : undefined}
      className="absolute"
      style={{ left, top, width, height: STRENGTH_BAR_HEIGHT, color }}
    >
      <div className="absolute inset-0 rounded-xs bg-current opacity-10" />
      {value !== undefined && (
        <div
          className="absolute bottom-0 inset-x-0 rounded-xs"
          style={{
            height: heightOf(value),
            opacity: isOld ? 0.35 : 1,
            // Hollow if it was too soft for an accent, or too hard for a ghost.
            background: counts ? 'currentColor' : undefined,
            border: counts ? undefined : '1.5px solid currentColor',
          }}
        />
      )}
      {limit !== undefined && (
        <div
          className={`absolute -inset-x-1 opacity-70 ${
            isGhost ? 'border-dotted' : ''
          }`}
          style={{
            bottom: heightOf(limit),
            borderTopWidth: 1.5,
            borderColor: 'var(--strength-limit)',
          }}
        />
      )}
    </div>
  );
});

/** A bar under each note that is as tall as it was hit hard. */
export function HitStrengthBars({
  strength,
  renderData,
  enableColors,
  loopTicks,
}: Props) {
  useSyncExternalStore(strength.subscribe, strength.getVersion);

  return (
    <div
      data-testid="hit-strength"
      className="hit-strength pointer-events-none"
    >
      {renderData.flatMap(({ strengthRow, measure, yOffset }) =>
        strengthRow
          ? measure.notes.flatMap((note, index) => {
              const elementsIn = (keys: string[] = []) =>
                new Set(keys.map((key) => elementOf(keyPrefix(key))));
              const accents = elementsIn(note.accents);
              const ghosts = elementsIn(note.ghosts);
              const elements = note.isRest
                ? []
                : [...elementsIn(note.notes)].flatMap((name) => name ?? []);
              const width = elements.length > 1 ? SHARED_WIDTH : SINGLE_WIDTH;
              const total = elements.length * (width + GAP) - GAP;

              return elements.map((element, place) => {
                const isGhost = ghosts.has(element);
                const hit = strength.get(note.tick % loopTicks, element);

                return (
                  <Bar
                    key={`${note.tick} ${element}`}
                    element={element}
                    left={
                      strengthRow.xs[index] - total / 2 + place * (width + GAP)
                    }
                    top={yOffset + strengthRow.bottom - STRENGTH_BAR_HEIGHT}
                    width={width}
                    limit={
                      (accents.has(element) && ACCENT_VALUE_THRESHOLD) ||
                      (isGhost && GHOST_VALUE_THRESHOLD) ||
                      undefined
                    }
                    isGhost={isGhost}
                    value={hit?.value}
                    counts={hit?.counts ?? true}
                    isOld={hit?.isOld ?? false}
                    color={
                      enableColors
                        ? `var(--color-${element})`
                        : 'var(--strength-plain)'
                    }
                  />
                );
              });
            })
          : [],
      )}
    </div>
  );
}
