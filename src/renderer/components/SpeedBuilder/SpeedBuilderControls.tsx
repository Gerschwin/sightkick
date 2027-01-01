import { Switch } from 'antd';
import { MIN_BPM, SpeedBuilder } from '../../hooks/useExerciseSpeed';
import { NumberField } from '../NumberField';
import { Tooltip } from '../Tooltip';

interface Props {
  /** Songs go by how much of their own speed they are played at. */
  unit: 'BPM' | '%';
  speed: number;
  maxSpeed: number;
  builder: SpeedBuilder;
  onBuilderChange: (builder: SpeedBuilder) => void;
  target: number;
  onTargetChange: (target: number) => void;
  isPlaying: boolean;
  round: number;
}

function progress({
  unit,
  speed,
  builder: { stepBpm, rounds },
  target,
  isPlaying,
  round,
}: Props): string {
  const isPercent = unit === '%';

  if (speed >= target) {
    return `At your target of ${target}${isPercent ? '%' : ''}`;
  }

  if (!isPlaying) {
    return 'Press play to start';
  }

  return `Round ${(round % rounds) + 1} of ${rounds}, then ${Math.min(
    target,
    speed + stepBpm,
  )}${isPercent ? '%' : ' BPM'}`;
}

/** Gets faster by itself, so there is no need to stop and change the speed. */
export function SpeedBuilderControls(props: Props) {
  const { unit, maxSpeed, builder, onBuilderChange, target, onTargetChange } =
    props;
  const spoken = unit === '%' ? 'Percent' : 'BPM';

  return (
    <div className="flex items-center gap-2">
      <Tooltip title="Gets faster by itself while you play, until it reaches your target.">
        <div>Speed builder</div>
      </Tooltip>
      <Switch
        aria-label="Speed builder"
        data-testid="speed-builder-toggle"
        checked={builder.isOn}
        onChange={(isOn) => onBuilderChange({ ...builder, isOn })}
      />
      {builder.isOn && (
        <>
          <div>+</div>
          <NumberField
            name={`${spoken} to add each time`}
            testId="speed-builder-step"
            min={1}
            max={20}
            value={builder.stepBpm}
            onChange={(stepBpm) => onBuilderChange({ ...builder, stepBpm })}
          />
          <div>{unit} every</div>
          <NumberField
            name="Rounds at each speed"
            testId="speed-builder-rounds"
            min={1}
            max={16}
            value={builder.rounds}
            onChange={(rounds) => onBuilderChange({ ...builder, rounds })}
          />
          <div>rounds to</div>
          <NumberField
            name={unit === '%' ? 'Target percent' : 'Target beats per minute'}
            testId="speed-builder-target"
            min={MIN_BPM}
            max={maxSpeed}
            step={5}
            value={target}
            onChange={onTargetChange}
          />
          {unit === '%' && <div>%</div>}
          <div data-testid="speed-builder-progress" className="text-sm">
            {progress(props)}
          </div>
        </>
      )}
    </div>
  );
}
