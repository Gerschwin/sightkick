import { Button, Divider, Select, Switch } from 'antd';
import { Limb } from '../../../exercises';
import { MasteryMeter } from '../../components/MasteryMeter';
import { NumberField } from '../../components/NumberField';
import { Tooltip } from '../../components/Tooltip';
import {
  AddLimb,
  CLEAN_ACCURACY,
  CLEAN_ROUNDS,
  LimbSettings,
  useLimbs,
} from './useLimbs';

interface Props {
  limbs: ReturnType<typeof useLimbs>;
  isPlaying: boolean;
}

const NAMES: Record<Limb, string> = {
  rightHand: 'Right hand',
  leftHand: 'Left hand',
  kick: 'Kick',
};
const WAYS_TO_ADD: { value: AddLimb; label: string }[] = [
  { value: 'clean', label: 'when clean' },
  { value: 'rounds', label: 'after rounds' },
  { value: 'byHand', label: 'by hand' },
];

/** Every order that they can come in. */
function ordersOf(limbs: Limb[]): Limb[][] {
  return limbs.length < 2
    ? [limbs]
    : limbs.flatMap((first) =>
        ordersOf(limbs.filter((limb) => limb !== first)).map((rest) => [
          first,
          ...rest,
        ]),
      );
}

function progress({
  limbs: {
    next,
    round,
    isJoining,
    settings: { addNext, rounds },
  },
  isPlaying,
}: Props): string | undefined {
  if (!next) {
    return 'All together';
  }

  if (addNext === 'rounds') {
    return isPlaying
      ? `Round ${Math.min(round, rounds - 1) + 1} of ${rounds}, then ${NAMES[
          next
        ].toLowerCase()}`
      : 'Press play to start';
  }

  return isJoining ? `${NAMES[next]} joins next round` : undefined;
}

/** Takes a groove apart, and puts it back together while it is played. */
export function LimbControls(props: Props) {
  const {
    all,
    isOn,
    setIsOn,
    limbs,
    toggle,
    cleanRounds,
    lastAccuracy,
    settings: { addNext, rounds },
    setSettings,
    setOrder,
  } = props.limbs;
  const text = progress(props);

  return (
    <>
      <Divider vertical />
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip title="Start with one limb, and add the others until you play it all.">
          <div>One limb at a time</div>
        </Tooltip>
        <Switch
          aria-label="One limb at a time"
          data-testid="limbs-toggle"
          checked={isOn}
          onChange={setIsOn}
        />
        {isOn && (
          <>
            {all.map((limb) => {
              const isPlayed = limbs.includes(limb);

              return (
                <Button
                  key={limb}
                  size="small"
                  data-testid={`limb-${limb}`}
                  aria-pressed={isPlayed}
                  type={isPlayed ? 'primary' : 'default'}
                  onClick={(event) => {
                    // Or Space would press it again, rather than play.
                    event.currentTarget.blur();
                    toggle(limb);
                  }}
                >
                  {NAMES[limb]}
                </Button>
              );
            })}
            <Select
              size="small"
              aria-label="Order to add them in"
              data-testid="limbs-order"
              popupMatchSelectWidth={false}
              value={all.join()}
              options={ordersOf(all)
                .map((order) => ({
                  value: order.join(),
                  label: order.map((limb) => NAMES[limb]).join(', '),
                }))
                .sort((a, b) => a.label.localeCompare(b.label))}
              onChange={(value: string) => setOrder(value.split(',') as Limb[])}
            />
            <div>Add the next</div>
            <Select
              size="small"
              aria-label="When to add the next limb"
              data-testid="limbs-add-next"
              popupMatchSelectWidth={false}
              value={addNext}
              options={WAYS_TO_ADD}
              onChange={(value: LimbSettings['addNext']) =>
                setSettings({ addNext: value })
              }
            />
            {addNext === 'rounds' && (
              <NumberField
                name="Rounds before the next limb"
                testId="limbs-rounds"
                min={1}
                max={16}
                value={rounds}
                onChange={(value) => setSettings({ rounds: value })}
              />
            )}
            {addNext !== 'byHand' && (
              // Wide enough for any of it, so that nothing moves while playing.
              <div className="w-56">
                {text === undefined ? (
                  <MasteryMeter
                    lastAccuracy={lastAccuracy}
                    streak={cleanRounds}
                    needed={CLEAN_ROUNDS}
                    isDone={false}
                    explanation={`Play ${CLEAN_ROUNDS} rounds in a row with ${
                      CLEAN_ACCURACY * 100
                    }% or more, and the next limb joins after one more. Extra hits count against you. This needs your kit connected.`}
                  />
                ) : (
                  <div data-testid="limbs-progress" className="text-sm">
                    {text}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
