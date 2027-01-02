import { range } from 'es-toolkit';
import { LOOPS_TO_MASTER } from '../../hooks/useMastery';
import themedark from '../../theme';
import { Tooltip } from '../Tooltip';

interface Props {
  lastAccuracy: number | undefined;
  streak: number;
  /** How many clean ones in a row are needed. */
  needed?: number;
  isDone: boolean;
  /** What has to be done, and how it is counted. */
  explanation: string;
}

/** How the last loop went, and how many clean ones there are in a row. */
export function MasteryMeter({
  lastAccuracy,
  streak,
  needed = LOOPS_TO_MASTER,
  isDone,
  explanation,
}: Props) {
  return (
    <Tooltip title={explanation}>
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
        {!isDone && (
          <>
            <span
              role="img"
              aria-label={`${streak} of ${needed} clean loops`}
              className="flex gap-1"
            >
              {range(needed).map((index) => (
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
  );
}
