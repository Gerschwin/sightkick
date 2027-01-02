import { MouseEvent } from 'react';
import { Button } from 'antd';
import { LineUpPoint } from '../../../types';

const STEP_SECONDS = 0.01;

interface Props {
  points: LineUpPoint[];
  onChange: (points: LineUpPoint[]) => void;
  onTapAgain: () => void;
  onClose: () => void;
}

/** For putting right by ear what was tapped, with the click over the song. */
export function LineUpBar({ points, onChange, onTapAgain, onClose }: Props) {
  const move = (event: MouseEvent<HTMLElement>, seconds: number) => {
    // Or Space would press it again, rather than play the song.
    event.currentTarget.blur();
    onChange(
      points.map((point) => ({ ...point, seconds: point.seconds + seconds })),
    );
  };

  return (
    <div
      data-testid="line-up-bar"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 border-b border-divider text-text-faint"
    >
      <div>
        Play the song: the click should be right on the beat. If it isn&apos;t,
        move it.
      </div>
      <Button
        data-testid="line-up-earlier"
        onClick={(event) => move(event, -STEP_SECONDS)}
      >
        Click earlier
      </Button>
      <Button
        data-testid="line-up-later"
        onClick={(event) => move(event, STEP_SECONDS)}
      >
        Click later
      </Button>
      <div className="ml-auto flex items-center gap-2">
        <Button onClick={onTapAgain}>Tap again</Button>
        <Button type="primary" data-testid="line-up-done" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
