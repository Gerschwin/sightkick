import { ReactNode } from 'react';
import { Divider, Switch } from 'antd';
import { Tooltip } from '../../components/Tooltip';
import { MAX_BPM, MIN_BPM, SpeedBuilder } from '../../hooks/useExerciseSpeed';
import { NumberField } from '../../components/NumberField';
import { SpeedBuilderControls } from '../../components/SpeedBuilder';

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
  /** More controls, for the same row. */
  children?: ReactNode;
  /** What goes at the end of the row. */
  end?: ReactNode;
}

export function SpeedControls({
  bpm,
  onBpmChange,
  bestBpm,
  builder,
  onBuilderChange,
  targetBpm,
  onTargetBpmChange,
  isPlaying,
  round,
  hasDrumSounds,
  onDrumSoundsChange,
  children,
  end,
}: Props) {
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

      {children}

      <Divider vertical />

      <SpeedBuilderControls
        unit="BPM"
        speed={bpm}
        maxSpeed={MAX_BPM}
        builder={builder}
        onBuilderChange={onBuilderChange}
        target={targetBpm}
        onTargetChange={onTargetBpmChange}
        isPlaying={isPlaying}
        round={round}
      />

      {end}
    </div>
  );
}
