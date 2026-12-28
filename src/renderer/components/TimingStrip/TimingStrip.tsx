import { useSyncExternalStore } from 'react';
import { Button } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { KIT_ELEMENTS } from '../../constants';
import { elementIcon } from '../../helpers';
import {
  ElementTiming,
  MIN_HITS_FOR_VERDICT,
  MIN_HITS_TO_CALIBRATE,
  ON_TIME_MS,
  TimingFeedback,
} from '../../services/timing-feedback';
import { Tooltip } from '../Tooltip';

interface TimingStripProps {
  timing: TimingFeedback;
  calibrationMs: number;
  onCalibrationChange: (ms: number) => void;
}

function verdictOf({ hits, offsetMs }: ElementTiming): string {
  if (hits < MIN_HITS_FOR_VERDICT) {
    return '…';
  }

  if (Math.abs(offsetMs) <= ON_TIME_MS) {
    return 'on time';
  }

  return `${Math.round(Math.abs(offsetMs))} ms ${
    offsetMs > 0 ? 'late' : 'early'
  }`;
}

export function TimingStrip({
  timing,
  calibrationMs,
  onCalibrationChange,
}: TimingStripProps) {
  const { elements, hits, rawOffsetMs } = useSyncExternalStore(
    timing.subscribe,
    timing.getSummary,
  );
  const drums = [...KIT_ELEMENTS.values()].flatMap((drum) => {
    const result = elements.find(({ element }) => element === drum.value);

    return result ? [{ drum, result }] : [];
  });

  return (
    <div
      data-testid="timing-strip"
      className="flex items-center gap-5 px-4 py-2 min-h-12 font-ui text-sm text-text-muted"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 grow">
        {drums.length === 0 &&
          'Play along to see if each drum is early or late.'}

        {drums.map(({ drum, result }) => (
          <div
            key={drum.value}
            data-testid={`timing-${drum.value}`}
            className="flex items-center gap-2 whitespace-nowrap"
          >
            <FontAwesomeIcon icon={elementIcon(drum.type)} color={drum.color} />
            <span>{drum.displayName}</span>
            <span className="text-text-body font-semibold">
              {verdictOf(result)}
            </span>
            {result.hits >= MIN_HITS_FOR_VERDICT && (
              <span className="text-text-faint">
                ±{Math.round(result.spreadMs)}
              </span>
            )}
          </div>
        ))}
      </div>

      {calibrationMs !== 0 && (
        <Button
          size="small"
          data-testid="timing-clear-calibration"
          onClick={() => onCalibrationChange(0)}
        >
          Clear calibration ({calibrationMs > 0 ? '+' : ''}
          {calibrationMs} ms)
        </Button>
      )}

      <Tooltip
        title="Kit and computer delay can make every hit read late. Play an easy beat as steadily as you can, then calibrate to treat your average as on time."
        placement="bottom"
      >
        <Button
          size="small"
          data-testid="timing-calibrate"
          disabled={hits < MIN_HITS_TO_CALIBRATE}
          onClick={() => onCalibrationChange(Math.round(rawOffsetMs))}
        >
          Calibrate
        </Button>
      </Tooltip>
    </div>
  );
}
