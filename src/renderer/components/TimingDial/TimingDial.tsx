import { useSyncExternalStore } from 'react';
import { Button } from 'antd';
import { clamp } from 'es-toolkit';
import {
  isOnTime,
  MIN_HITS_FOR_VERDICT,
  MIN_HITS_TO_CALIBRATE,
  ON_TIME_MS,
  TimingFeedback,
} from '../../services/timing-feedback';
import themedark from '../../theme';
import { Tooltip } from '../Tooltip';

interface TimingDialProps {
  timing: TimingFeedback;
  calibrationMs: number;
  onCalibrationChange: (ms: number) => void;
}

/** Offset at either end of the dial; anything beyond sits at the end. */
const RANGE_MS = 60;
const MAX_ANGLE = 75;
const CENTER = { x: 100, y: 98 };
const RADIUS = 78;

/** Degrees from 12 o'clock. Rushing leans right, and dragging left. */
function angleOf(offsetMs: number): number {
  return (clamp(-offsetMs, -RANGE_MS, RANGE_MS) / RANGE_MS) * MAX_ANGLE;
}

function arc(fromAngle: number, toAngle: number): string {
  const point = (angle: number) => {
    const radians = (angle * Math.PI) / 180;

    return `${(CENTER.x + RADIUS * Math.sin(radians)).toFixed(2)} ${(
      CENTER.y -
      RADIUS * Math.cos(radians)
    ).toFixed(2)}`;
  };

  return `M${point(fromAngle)}A${RADIUS} ${RADIUS} 0 0 1 ${point(toAngle)}`;
}

function verdict(offsetMs: number): string {
  if (isOnTime(offsetMs)) {
    return 'On time';
  }

  return `${offsetMs > 0 ? 'Dragging' : 'Rushing'} ${Math.round(
    Math.abs(offsetMs),
  )} ms`;
}

/** How the player sits against the beat overall, over their latest hits. */
export function TimingDial({
  timing,
  calibrationMs,
  onCalibrationChange,
}: TimingDialProps) {
  const { hits, offsetMs, rawOffsetMs } = useSyncExternalStore(
    timing.subscribe,
    timing.getSummary,
  );
  const settled = hits >= MIN_HITS_FOR_VERDICT;
  const onTime = settled && isOnTime(offsetMs);
  const onTimeAngle = angleOf(-ON_TIME_MS);
  const color = onTime ? themedark.color.green : themedark.color.accentBright;

  return (
    <div
      data-testid="timing-dial"
      className="shrink-0 w-50 flex flex-col items-center gap-1 font-ui text-text-muted"
    >
      <svg viewBox="0 0 200 122" width={200} height={122} aria-hidden>
        <g fill="none" strokeWidth={10}>
          <path
            d={arc(-MAX_ANGLE, MAX_ANGLE)}
            stroke="white"
            strokeOpacity={0.12}
          />
          <path
            d={arc(-onTimeAngle, onTimeAngle)}
            stroke={themedark.color.green}
            strokeOpacity={onTime ? 1 : 0.5}
          />
        </g>
        <g
          data-testid="timing-needle"
          className="transition-transform duration-300 ease-out"
          style={{
            transform: `rotate(${settled ? angleOf(offsetMs) : 0}deg)`,
            transformOrigin: `${CENTER.x}px ${CENTER.y}px`,
          }}
          opacity={settled ? 1 : 0.3}
          fill={settled ? color : 'white'}
        >
          <path
            d={`M${CENTER.x - 3.5} ${CENTER.y}L${CENTER.x} ${
              CENTER.y - RADIUS + 9
            }L${CENTER.x + 3.5} ${CENTER.y}z`}
          />
          <circle cx={CENTER.x} cy={CENTER.y} r={6} />
        </g>
        <g fill="currentColor" fontSize={11}>
          <text x={2} y={119}>
            Dragging
          </text>
          <text x={198} y={119} textAnchor="end">
            Rushing
          </text>
        </g>
      </svg>

      <div
        data-testid="timing-verdict"
        className="text-base font-semibold text-text-body"
      >
        {settled ? verdict(offsetMs) : 'Play along'}
      </div>

      <div className="flex gap-2">
        <Tooltip
          title="Kit and computer delay can make every hit read as dragging. Play an easy beat as steadily as you can, then calibrate to treat your average as on time."
          placement="bottom"
        >
          <Button
            size="small"
            data-testid="timing-calibrate"
            disabled={hits < MIN_HITS_TO_CALIBRATE}
            onClick={() => onCalibrationChange(Math.round(rawOffsetMs))}
          >
            Calibrate
          </Button>
        </Tooltip>
        {calibrationMs !== 0 && (
          <Tooltip
            title={`Remove the ${calibrationMs} ms calibration`}
            placement="bottom"
          >
            <Button
              size="small"
              data-testid="timing-clear-calibration"
              onClick={() => onCalibrationChange(0)}
            >
              Reset
            </Button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
