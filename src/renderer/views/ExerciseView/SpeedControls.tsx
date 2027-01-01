import { Divider, InputNumber, Switch } from 'antd';
import { Tooltip } from '../../components/Tooltip';
import { MAX_BPM, MIN_BPM, SpeedBuilder } from '../../hooks/useExerciseSpeed';

interface NumberFieldProps {
  name: string;
  testId: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

function NumberField({
  name,
  testId,
  value,
  min,
  max,
  step,
  onChange,
}: NumberFieldProps) {
  return (
    <InputNumber
      mode="spinner"
      min={min}
      max={max}
      step={step}
      precision={0}
      aria-label={name}
      data-testid={testId}
      value={value}
      // Typing "120" shouldn't pass through 1 and 12 on the way.
      changeOnBlur
      onChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
      styles={{ input: { width: '7ch' } }}
    />
  );
}

interface Props {
  bpm: number;
  onBpmChange: (bpm: number) => void;
  bestBpm: number | undefined;
  builder: SpeedBuilder;
  onBuilderChange: (builder: SpeedBuilder) => void;
  targetBpm: number;
  onTargetBpmChange: (bpm: number) => void;
  isPlaying: boolean;
  round: number;
  hasDrumSounds: boolean;
  onDrumSoundsChange: (hasDrumSounds: boolean) => void;
}

function progress({
  bpm,
  builder: { stepBpm, rounds },
  targetBpm,
  isPlaying,
  round,
}: Props): string {
  if (bpm >= targetBpm) {
    return `At your target of ${targetBpm}`;
  }

  if (!isPlaying) {
    return 'Press play to start';
  }

  return `Round ${(round % rounds) + 1} of ${rounds}, then ${Math.min(
    targetBpm,
    bpm + stepBpm,
  )} BPM`;
}

export function SpeedControls(props: Props) {
  const {
    bpm,
    onBpmChange,
    bestBpm,
    builder,
    onBuilderChange,
    targetBpm,
    onTargetBpmChange,
    hasDrumSounds,
    onDrumSoundsChange,
  } = props;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 border-b border-divider text-text-faint">
      <div className="flex items-center gap-2">
        <div>BPM</div>
        <NumberField
          name="Beats per minute"
          testId="exercise-bpm"
          min={MIN_BPM}
          max={MAX_BPM}
          step={5}
          value={bpm}
          onChange={onBpmChange}
        />
        {bestBpm !== undefined && (
          <div data-testid="exercise-best" className="text-sm">
            Fastest: {bestBpm}
          </div>
        )}
      </div>

      <Divider vertical />

      <div className="flex items-center gap-2">
        <Tooltip title="Plays the exercise along with the click, so you can hear how it goes.">
          <div>Hear the drums</div>
        </Tooltip>
        <Switch
          aria-label="Hear the drums"
          data-testid="drum-sounds-toggle"
          checked={hasDrumSounds}
          onChange={onDrumSoundsChange}
        />
      </div>

      <Divider vertical />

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
              name="BPM to add each time"
              testId="speed-builder-step"
              min={1}
              max={20}
              value={builder.stepBpm}
              onChange={(stepBpm) => onBuilderChange({ ...builder, stepBpm })}
            />
            <div>BPM every</div>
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
              name="Target beats per minute"
              testId="speed-builder-target"
              min={MIN_BPM}
              max={MAX_BPM}
              step={5}
              value={targetBpm}
              onChange={onTargetBpmChange}
            />
            <div data-testid="speed-builder-progress" className="text-sm">
              {progress(props)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
