import { useSyncExternalStore } from 'react';
import { Button, InputNumber } from 'antd';
import { useSongViewSettings } from '../../context/SongViewSettingsContext';
import {
  MIN_HITS_TO_CALIBRATE,
  TimingFeedback,
} from '../../services/timing-feedback';
import { MAX_HIT_OFFSET_MS, MAX_STAFF_OFFSET_MS } from './constants';
import { SettingLabel } from './SettingLabel';
import { isScrollingLayout } from '../../types';

interface OffsetSettingProps {
  label: string;
  tooltip: string;
  name: string;
  testId: string;
  max: number;
  step: number;
  value: number;
  onChange: (ms: number) => void;
}

function OffsetSetting({
  label,
  tooltip,
  name,
  testId,
  max,
  step,
  value,
  onChange,
}: OffsetSettingProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <SettingLabel label={label} tooltip={tooltip} />
      <InputNumber
        mode="spinner"
        size="small"
        min={-max}
        max={max}
        step={step}
        data-testid={testId}
        aria-label={name}
        value={value}
        onChange={(newValue) => {
          if (newValue !== null) {
            onChange(newValue);
          }
        }}
        styles={{ input: { width: '6ch' } }}
      />
    </div>
  );
}

function CalibrateFromPlaying({
  timing,
  onCalibrate,
}: {
  timing: TimingFeedback;
  onCalibrate: (ms: number) => void;
}) {
  const { hits, rawOffsetMs } = useSyncExternalStore(
    timing.subscribe,
    timing.getSummary,
  );
  const missing = MIN_HITS_TO_CALIBRATE - hits;

  return (
    <Button
      data-testid="timing-calibrate"
      disabled={missing > 0}
      onClick={() => onCalibrate(Math.round(rawOffsetMs))}
    >
      {missing > 0
        ? `Play ${missing} more ${missing === 1 ? 'hit' : 'hits'} to calibrate`
        : 'Set hit timing from my playing'}
    </Button>
  );
}

interface Props {
  /** The hits to calibrate from, where there is a dial to show them on. */
  timing?: TimingFeedback;
}

/** Everything that lines the app up with the player's ears and kit. */
export function CalibrationSettings({ timing }: Props) {
  const {
    sheetLayout,
    staffOffsetMs,
    setStaffOffsetMs,
    showTiming,
    timingCalibrationMs,
    setTimingCalibrationMs,
  } = useSongViewSettings();
  const hasStaffTiming = isScrollingLayout(sheetLayout);

  if (!hasStaffTiming && !showTiming) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3" data-testid="calibration-settings">
      <SettingLabel
        label="Calibration"
        tooltip="Makes up for the delay in your speakers, screen and kit. Set these once, and again if you change your setup."
      />

      {hasStaffTiming && (
        <OffsetSetting
          label="Staff timing (ms)"
          tooltip="If notes reach the playhead after you hear them, go up. If they get there before, go down. It moves the music and drum kit, not how your hits are judged."
          name="Staff timing in milliseconds"
          testId="setting-staff-offset"
          max={MAX_STAFF_OFFSET_MS}
          step={10}
          value={staffOffsetMs}
          onChange={setStaffOffsetMs}
        />
      )}

      {showTiming && (
        <>
          <OffsetSetting
            label="Hit timing (ms)"
            tooltip="How late your hits arrive when you play on the beat. To measure it, play an easy beat in practice as steadily as you can, then use the button. 0 turns it off."
            name="Hit timing in milliseconds"
            testId="setting-hit-offset"
            max={MAX_HIT_OFFSET_MS}
            step={5}
            value={timingCalibrationMs}
            onChange={setTimingCalibrationMs}
          />
          {timing && (
            <CalibrateFromPlaying
              timing={timing}
              onCalibrate={setTimingCalibrationMs}
            />
          )}
        </>
      )}
    </div>
  );
}
