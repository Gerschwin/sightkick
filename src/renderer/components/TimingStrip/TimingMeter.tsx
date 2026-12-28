import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { cn } from '../../cn';
import { elementIcon } from '../../helpers';
import { MappingElement } from '../../types';
import themedark from '../../theme';
import {
  ElementTiming,
  METER_RANGE_MS,
  MIN_HITS_FOR_VERDICT,
  ON_TIME_MS,
} from '../../services/timing-feedback';

interface TimingMeterProps {
  drum: MappingElement;
  timing: ElementTiming | undefined;
}

/** Where an offset falls across the meter: 0 is earliest, 100 is latest. */
function meterPercent(offsetMs: number): number {
  const clamped = Math.max(-METER_RANGE_MS, Math.min(METER_RANGE_MS, offsetMs));

  return 50 + (clamped / METER_RANGE_MS) * 50;
}

function verdictOf(offsetMs: number): string {
  if (Math.abs(offsetMs) <= ON_TIME_MS) {
    return 'on time';
  }

  return `${Math.round(Math.abs(offsetMs))} ${offsetMs > 0 ? 'late' : 'early'}`;
}

/**
 * How far a drum sits from the beat. The dot is the typical hit and the thin
 * line the latest one; the shaded middle counts as on time.
 */
export function TimingMeter({ drum, timing }: TimingMeterProps) {
  const settled = timing !== undefined && timing.hits >= MIN_HITS_FOR_VERDICT;
  const onTime = settled && Math.abs(timing.offsetMs) <= ON_TIME_MS;

  return (
    <div
      data-testid={`timing-${drum.value}`}
      className={cn('w-27 flex flex-col gap-1.5', { 'opacity-50': !timing })}
    >
      <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
        <FontAwesomeIcon icon={elementIcon(drum.type)} color={drum.color} />
        <span>{drum.displayName}</span>
        {settled && (
          <span className="ml-auto text-text-body">
            {verdictOf(timing.offsetMs)}
          </span>
        )}
      </div>

      <div className="relative h-2 rounded-full bg-white/10">
        <div
          className="absolute inset-y-0 bg-white/15"
          style={{
            left: `${meterPercent(-ON_TIME_MS)}%`,
            right: `${100 - meterPercent(ON_TIME_MS)}%`,
          }}
        />
        <div className="absolute -inset-y-0.5 left-1/2 w-px -translate-x-1/2 bg-text-faint" />
        {timing && (
          <div
            data-testid={`timing-last-${drum.value}`}
            className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 bg-text-body/60"
            style={{ left: `${meterPercent(timing.lastOffsetMs)}%` }}
          />
        )}
        {settled && (
          <div
            data-testid={`timing-marker-${drum.value}`}
            className="absolute top-1/2 w-3.5 h-3.5 rounded-full -translate-x-1/2 -translate-y-1/2 transition-[left] duration-200"
            style={{
              left: `${meterPercent(timing.offsetMs)}%`,
              backgroundColor: onTime
                ? themedark.color.green
                : themedark.color.accentBright,
            }}
          />
        )}
      </div>
    </div>
  );
}
