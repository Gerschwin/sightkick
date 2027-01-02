import { Button, Divider, Switch } from 'antd';
import { Limb } from '../../../exercises';
import { NumberField } from '../../components/NumberField';
import { Tooltip } from '../../components/Tooltip';
import { useLimbs } from './useLimbs';

interface Props {
  limbs: ReturnType<typeof useLimbs>;
  isPlaying: boolean;
}

const NAMES: Record<Limb, string> = {
  rightHand: 'Right hand',
  leftHand: 'Left hand',
  kick: 'Kick',
};

function progress({
  limbs: {
    next,
    round,
    settings: { isAuto, rounds },
  },
  isPlaying,
}: Props): string | undefined {
  if (!next) {
    return 'All together';
  }

  if (!isAuto) {
    return undefined;
  }

  return isPlaying
    ? `Round ${Math.min(round, rounds - 1) + 1} of ${rounds}, then ${NAMES[
        next
      ].toLowerCase()}`
    : 'Press play to start';
}

/** Takes a groove apart, and puts it back together while it is played. */
export function LimbControls(props: Props) {
  const {
    all,
    isOn,
    setIsOn,
    limbs,
    toggle,
    settings: { isAuto, rounds },
    settings,
    setSettings,
  } = props.limbs;

  return (
    <>
      <Divider vertical />
      <div className="flex items-center gap-2">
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
            <div>Add the next</div>
            <Switch
              size="small"
              aria-label="Add the next limb by itself"
              data-testid="limbs-auto"
              checked={isAuto}
              onChange={(value) => setSettings({ ...settings, isAuto: value })}
            />
            {isAuto && (
              <>
                <div>after</div>
                <NumberField
                  name="Rounds before the next limb"
                  testId="limbs-rounds"
                  min={1}
                  max={16}
                  value={rounds}
                  onChange={(value) =>
                    setSettings({ ...settings, rounds: value })
                  }
                />
                <div>{rounds === 1 ? 'round' : 'rounds'}</div>
              </>
            )}
            <div data-testid="limbs-progress" className="text-sm">
              {progress(props)}
            </div>
          </>
        )}
      </div>
    </>
  );
}
