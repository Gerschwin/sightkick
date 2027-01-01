import { useEffect, useState } from 'react';
import { range } from 'es-toolkit';
import { App, Button, Divider, Popconfirm } from 'antd';
import type { ButtonProps } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faPen,
  faRotateLeft,
  faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { HardPartDialog } from '../../components/HardPartDialog';
import { NumberField } from '../../components/NumberField';
import { SpeedBuilderControls } from '../../components/SpeedBuilder';
import { Tooltip } from '../../components/Tooltip';
import themedark from '../../theme';
import { useInput } from '../../context/InputContext';
import {
  MIN_BPM,
  Paced,
  playsPerRound,
  useExerciseSpeed,
  useFollowSpeed,
} from '../../hooks/useExerciseSpeed';
import { HardPart } from '../../hooks/useHardParts';
import { useInputControls } from '../../hooks/useInputControls';
import { useLogPractice } from '../../hooks/useLogPractice';
import { Engine } from '../../services/engine';
import { LOOPS_TO_MASTER, MASTERY_ACCURACY, useMastery } from './useMastery';

const FULL_SPEED = 100;
const MAX_SPEED = 200;
const SPEED_STEP = 5;

interface Props {
  part: HardPart;
  onChange: (part: HardPart) => void;
  onRemove: () => void;
  engine: Engine | undefined;
  isReady: boolean;
  isActive: boolean;
  isPlaying: boolean;
  playbackSpeed: number;
  plays: number;
}

/** The speed of a hard part, as a percentage, and what to do with the part. */
export function HardPartControls({
  part,
  onChange,
  onRemove,
  engine,
  isReady,
  isActive,
  isPlaying,
  playbackSpeed,
  plays,
}: Props) {
  const { controlMapping, kitControlIds } = useInput();
  const { message } = App.useApp();
  const [isRenaming, setIsRenaming] = useState(false);
  // The same each time, as the speed builder starts over with a new one.
  const [paced] = useState<Paced>(() => ({
    id: part.id,
    bpm: FULL_SPEED,
    targetBpm: FULL_SPEED,
    maxBpm: MAX_SPEED,
    bars: { length: part.end - part.start + 1 },
  }));
  const speed = useExerciseSpeed(paced);
  const { bpm, bpmRef, bestBpm, builder, setBuilder, targetBpm } = speed;
  const { lastAccuracy, streak, restart } = useMastery(engine, () => {
    if (part.isMastered) {
      return;
    }

    onChange({ ...part, isMastered: true });
    message.success(
      `Mastered! ${LOOPS_TO_MASTER} clean loops in a row at full speed`,
    );
  });
  const round = Math.floor(plays / playsPerRound(paced));
  const changeSpeed = useFollowSpeed({
    exercise: paced,
    speed,
    engine,
    isPlaying,
    playbackSpeed,
    round,
  });

  useEffect(() => {
    if (isReady) {
      engine?.setPlaybackSpeed(bpmRef.current / FULL_SPEED);
    }
  }, [engine, isReady, bpmRef]);

  useLogPractice(isPlaying, {
    kind: 'part',
    id: part.id,
    name: part.name,
    speed: bpm,
  });
  useInputControls(
    controlMapping,
    {
      faster: () => changeSpeed(bpm + SPEED_STEP),
      slower: () => changeSpeed(bpm - SPEED_STEP),
    },
    isReady,
    isActive ? kitControlIds : undefined,
  );

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 border-b border-divider text-text-faint">
      <div className="flex items-center gap-2">
        <div>Speed</div>
        <NumberField
          name="Percent of full speed"
          testId="part-speed"
          min={MIN_BPM}
          max={MAX_SPEED}
          step={SPEED_STEP}
          value={bpm}
          onChange={changeSpeed}
        />
        <div>%</div>
        {bestBpm !== undefined && (
          <div data-testid="part-best" className="text-sm">
            Fastest: {bestBpm}%
          </div>
        )}
      </div>

      <Divider vertical />

      <SpeedBuilderControls
        unit="%"
        speed={bpm}
        maxSpeed={MAX_SPEED}
        builder={builder}
        onBuilderChange={setBuilder}
        target={targetBpm}
        onTargetChange={(target) =>
          speed.updateRecord((record) => ({ ...record, targetBpm: target }))
        }
        isPlaying={isPlaying}
        round={round}
      />

      <div className="ml-auto flex items-center gap-2">
        <Tooltip
          title={`Play ${LOOPS_TO_MASTER} loops in a row at full speed, each with ${
            MASTERY_ACCURACY * 100
          }% or more, and it is marked as mastered. Extra hits count against you.`}
        >
          <div
            data-testid="mastery"
            className="flex items-center gap-2 mr-2 text-sm"
          >
            {lastAccuracy !== undefined && (
              <span>
                Last loop:{' '}
                <strong className="text-text-body">
                  {Math.round(lastAccuracy * 100)}%
                </strong>
              </span>
            )}
            {!part.isMastered && (
              <>
                <span
                  role="img"
                  aria-label={`${streak} of ${LOOPS_TO_MASTER} clean loops`}
                  className="flex gap-1"
                >
                  {range(LOOPS_TO_MASTER).map((index) => (
                    <span
                      key={index}
                      className="size-2.5 rounded-full border border-text-faint"
                      style={
                        index < streak
                          ? {
                              background: themedark.color.green,
                              borderColor: themedark.color.green,
                            }
                          : undefined
                      }
                    />
                  ))}
                </span>
                <span>Clean loops</span>
              </>
            )}
          </div>
        </Tooltip>
        <Button
          data-testid="mastered-toggle"
          type={part.isMastered ? 'default' : 'primary'}
          icon={
            <FontAwesomeIcon icon={part.isMastered ? faRotateLeft : faCheck} />
          }
          onClick={(event) => {
            // Otherwise a drum mapped to Space or Enter would press it again.
            event.currentTarget.blur();
            restart();
            onChange({ ...part, isMastered: !part.isMastered });
            message.success(
              part.isMastered
                ? 'Back with your hard parts'
                : 'Mastered! It has moved to your mastered parts',
            );
          }}
        >
          {part.isMastered ? 'Still needs work' : 'Mark as mastered'}
        </Button>
        <Button
          data-testid="rename-part"
          aria-label="Rename"
          title="Rename"
          icon={<FontAwesomeIcon icon={faPen} />}
          onClick={() => setIsRenaming(true)}
        />
        <Popconfirm
          title="Remove this from your hard parts?"
          description="The song itself stays as it is."
          okText="Remove"
          okButtonProps={
            { 'data-testid': 'confirm-remove-part' } as ButtonProps
          }
          placement="bottomRight"
          onConfirm={onRemove}
        >
          <Button
            data-testid="remove-part"
            aria-label="Remove"
            title="Remove"
            icon={<FontAwesomeIcon icon={faTrash} />}
          />
        </Popconfirm>
      </div>

      {isRenaming && (
        <HardPartDialog
          title="Rename"
          okText="Save"
          initialName={part.name}
          onClose={() => setIsRenaming(false)}
          onSave={(name) => {
            onChange({ ...part, name });
            setIsRenaming(false);
          }}
        />
      )}
    </div>
  );
}
