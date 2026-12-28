import { useSyncExternalStore } from 'react';
import { Button } from 'antd';
import { KIT_ELEMENTS } from '../../constants';
import {
  MIN_HITS_TO_CALIBRATE,
  TimingFeedback,
} from '../../services/timing-feedback';
import { Tooltip } from '../Tooltip';
import { TimingMeter } from './TimingMeter';

interface TimingStripProps {
  timing: TimingFeedback;
  calibrationMs: number;
  onCalibrationChange: (ms: number) => void;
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

  return (
    <div
      data-testid="timing-strip"
      className="flex items-center gap-3 px-4 py-2 min-h-12 font-ui text-sm text-text-muted"
    >
      <div className="flex flex-col gap-1 text-xs text-text-faint whitespace-nowrap">
        <span>◂ early</span>
        <span>late ▸</span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 grow">
        {[...KIT_ELEMENTS.values()].map((drum) => (
          <TimingMeter
            key={drum.value}
            drum={drum}
            timing={elements.find(({ element }) => element === drum.value)}
          />
        ))}
      </div>

      {calibrationMs !== 0 && (
        <Tooltip
          title={`Remove the ${calibrationMs} ms calibration`}
          placement="bottom"
        >
          <Button
            size="small"
            data-testid="timing-clear-calibration"
            onClick={() => onCalibrationChange(0)}
          >
            Reset
          </Button>
        </Tooltip>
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
