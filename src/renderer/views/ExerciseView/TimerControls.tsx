import { Divider, Switch } from 'antd';
import { Tooltip } from '../../components/Tooltip';
import { MAX_TIMER_MINUTES, TimerSettings } from '../../hooks/usePracticeTimer';
import { NumberField } from '../../components/NumberField';

interface Props {
  settings: TimerSettings;
  onChange: (settings: TimerSettings) => void;
  secondsLeft: number;
}

function timeLeft(seconds: number): string {
  return seconds === 0
    ? "Time's up"
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(
        2,
        '0',
      )} left`;
}

export function TimerControls({ settings, onChange, secondsLeft }: Props) {
  return (
    <>
      <Divider vertical />
      <div className="flex items-center gap-2">
        <Tooltip title="Stops when you have played for this long. Time spent paused doesn't count.">
          <div>Timer</div>
        </Tooltip>
        <Switch
          aria-label="Timer"
          data-testid="timer-toggle"
          checked={settings.isOn}
          onChange={(isOn) => onChange({ ...settings, isOn })}
        />
        {settings.isOn && (
          <>
            <NumberField
              name="Minutes to practise for"
              testId="timer-minutes"
              min={1}
              max={MAX_TIMER_MINUTES}
              value={settings.minutes}
              onChange={(minutes) => onChange({ ...settings, minutes })}
            />
            <div>min</div>
            <div
              data-testid="timer-left"
              className="w-20 text-text-body font-semibold tabular-nums"
            >
              {timeLeft(secondsLeft)}
            </div>
          </>
        )}
      </div>
    </>
  );
}
