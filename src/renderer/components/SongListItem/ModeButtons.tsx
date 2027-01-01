import { Button, Tooltip } from 'antd';
import { cn } from '../../cn';
import { GAME_MODES } from '../../modes';
import { GameMode } from '../../types';

const HINTS: Record<GameMode, string> = {
  practice: 'Loop, slow down and see your timing',
  perform: 'Play it through for a score',
};

interface Props {
  /** The one that opens with a click anywhere else on the song. */
  mode: GameMode;
  /** Shown without pointing at the song, for choosing from the kit. */
  isChoosing: boolean;
  onOpen: (mode: GameMode) => void;
}

/** The ways to open a song. Needs a `group` around it to be pointed at. */
export function ModeButtons({ mode, isChoosing, onOpen }: Props) {
  return (
    <div
      data-testid="mode-buttons"
      data-choosing={isChoosing ? 'true' : undefined}
      className={cn('shrink-0 gap-2', {
        flex: isChoosing,
        'hidden group-hover:flex': !isChoosing,
      })}
    >
      {GAME_MODES.map((name) => (
        <Tooltip key={name} title={HINTS[name]} mouseEnterDelay={0.5}>
          <Button
            data-testid={`game-mode-${name}`}
            type={name === mode ? 'primary' : 'default'}
            onClick={(event) => {
              event.stopPropagation();
              // The list stays behind the song, which has its own use for Space.
              event.currentTarget.blur();
              onOpen(name);
            }}
          >
            <span className="capitalize">{name}</span>
          </Button>
        </Tooltip>
      ))}
    </div>
  );
}
