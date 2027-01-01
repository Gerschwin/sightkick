import { PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { minBy } from 'es-toolkit';
import themedark from '../../theme';
import { bpmTicks, ExerciseProgress, SpeedPoint, withUnit } from './progress';

const HEIGHT = 220;
const MARGIN = { top: 16, right: 52, bottom: 28, left: 44 };
const DOT_RADIUS = 4;
const TOOLTIP_WIDTH = 110;
const dateOf = (date: Date) =>
  date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** How fast one exercise was played, day by day. */
export function SpeedChart({
  name,
  unit,
  points,
}: {
  name: string;
  unit: ExerciseProgress['unit'];
  points: SpeedPoint[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<SpeedPoint>();
  const ticks = bpmTicks(points.map(({ bpm }) => bpm));
  const first = points[0];
  const last = points[points.length - 1];
  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const span = last.date.getTime() - first.date.getTime();
  const x = ({ date }: SpeedPoint) =>
    MARGIN.left +
    (span === 0
      ? plotWidth / 2
      : ((date.getTime() - first.date.getTime()) / span) * plotWidth);
  const y = (bpm: number) =>
    MARGIN.top +
    (1 - (bpm - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * plotHeight;
  const hover = (event: PointerEvent<SVGSVGElement>) => {
    const pointer =
      event.clientX - event.currentTarget.getBoundingClientRect().left;

    setHovered(minBy(points, (point) => Math.abs(x(point) - pointer)));
  };

  useLayoutEffect(() => {
    const element = ref.current;

    if (!element) {
      return undefined;
    }

    const measure = () => setWidth(element.clientWidth);
    const observer = new ResizeObserver(measure);

    measure();
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative min-w-0">
      <svg
        width="100%"
        height={HEIGHT}
        role="img"
        aria-label={`${name}: ${points
          .map((point) => `${dateOf(point.date)} ${withUnit(point.bpm, unit)}`)
          .join(', ')}`}
        onPointerMove={hover}
        onPointerLeave={() => setHovered(undefined)}
        className="block text-xs"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + plotWidth}
              y1={y(tick)}
              y2={y(tick)}
              stroke="rgba(255,255,255,0.1)"
            />
            <text
              x={MARGIN.left - 10}
              y={y(tick)}
              dominantBaseline="central"
              textAnchor="end"
              fill={themedark.color.textMuted}
            >
              {tick}
            </text>
          </g>
        ))}
        {(span === 0 ? [first] : [first, last]).map((point) => (
          <text
            key={point.date.getTime()}
            x={x(point)}
            y={HEIGHT - 6}
            textAnchor="middle"
            fill={themedark.color.textMuted}
          >
            {dateOf(point.date)}
          </text>
        ))}
        {hovered && (
          <line
            x1={x(hovered)}
            x2={x(hovered)}
            y1={MARGIN.top}
            y2={MARGIN.top + plotHeight}
            stroke="rgba(255,255,255,0.3)"
          />
        )}
        <polyline
          points={points
            .map((point) => `${x(point)},${y(point.bpm)}`)
            .join(' ')}
          fill="none"
          stroke={themedark.color.accent}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((point) => (
          <circle
            key={point.date.getTime()}
            data-testid="speed-point"
            cx={x(point)}
            cy={y(point.bpm)}
            r={DOT_RADIUS}
            fill={themedark.color.accent}
            stroke={themedark.color.surface}
            strokeWidth={2}
            paintOrder="stroke"
          />
        ))}
        <text
          x={x(last) + 10}
          y={y(last.bpm)}
          dominantBaseline="central"
          fill={themedark.color.textBody}
          fontSize={14}
          fontWeight={600}
        >
          {last.bpm}
        </text>
      </svg>
      {hovered && (
        <div
          className="absolute top-0 pointer-events-none rounded-md bg-surface-raised border border-divider px-2.5 py-1.5 text-sm text-text-muted whitespace-nowrap"
          style={{
            left: Math.min(x(hovered) + 10, width - TOOLTIP_WIDTH),
          }}
        >
          <strong className="text-text-body">
            {withUnit(hovered.bpm, unit)}
          </strong>
          <div>{dateOf(hovered.date)}</div>
        </div>
      )}
    </div>
  );
}
