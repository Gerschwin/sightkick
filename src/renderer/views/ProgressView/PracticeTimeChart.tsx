import themedark from '../../theme';
import { Tooltip } from '../../components/Tooltip';
import { formatDuration, minuteTicks, PracticeDay } from './progress';

// These two are told apart with any kind of colour vision.
const SERIES = [
  {
    name: 'Exercises',
    color: themedark.color.accent,
    secondsOf: (day: PracticeDay) => day.exerciseSeconds,
  },
  {
    name: 'Songs',
    color: '#3987e5',
    secondsOf: (day: PracticeDay) => day.songSeconds,
  },
];
const LABEL_EVERY = 7;
const dateOf = (date: Date) =>
  date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
const totalOf = (day: PracticeDay) => day.exerciseSeconds + day.songSeconds;

/** A column for each day, split into exercises and songs. */
export function PracticeTimeChart({ days }: { days: PracticeDay[] }) {
  const ticks = minuteTicks(Math.max(...days.map(totalOf)) / 60);
  const maxSeconds = ticks[ticks.length - 1] * 60;

  return (
    <div>
      <div className="flex gap-5 mb-4 text-sm text-text-muted">
        {SERIES.map(({ name, color }) => (
          <div key={name} className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-xs"
              style={{ background: color }}
            />
            {name}
          </div>
        ))}
      </div>
      <div className="relative h-44 ml-14" aria-hidden>
        {ticks.map((tick) => (
          <div
            key={tick}
            className="absolute inset-x-0 border-t border-white/10"
            style={{ bottom: `${(tick / ticks[ticks.length - 1]) * 100}%` }}
          >
            <span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-text-muted whitespace-nowrap">
              {formatDuration(tick * 60)}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {days.map((day) => (
            <Tooltip
              key={day.date.getTime()}
              title={
                <>
                  <div>{dateOf(day.date)}</div>
                  {totalOf(day) === 0 ? (
                    <div>No practice</div>
                  ) : (
                    SERIES.map(({ name, color, secondsOf }) => (
                      <div key={name} className="flex items-center gap-2">
                        <span
                          className="w-3 h-0.5"
                          style={{ background: color }}
                        />
                        <strong>{formatDuration(secondsOf(day))}</strong>
                        {name}
                      </div>
                    ))
                  )}
                </>
              }
            >
              <div
                data-testid="practice-day"
                className="grow basis-0 h-full px-0.5 flex flex-col-reverse items-center gap-0.5 hover:bg-white/5"
              >
                {SERIES.filter(({ secondsOf }) => secondsOf(day) > 0).map(
                  ({ name, color, secondsOf }, index, shown) => (
                    <div
                      key={name}
                      className={
                        index === shown.length - 1
                          ? 'w-full max-w-6 rounded-t min-h-0.5'
                          : 'w-full max-w-6 min-h-0.5'
                      }
                      style={{
                        background: color,
                        height: `${(secondsOf(day) / maxSeconds) * 100}%`,
                      }}
                    />
                  ),
                )}
              </div>
            </Tooltip>
          ))}
        </div>
      </div>
      <div className="flex ml-14 mt-2 h-4 text-xs text-text-muted" aria-hidden>
        {days.map(({ date }, index) => (
          <div key={date.getTime()} className="grow basis-0 relative">
            {(days.length - 1 - index) % LABEL_EVERY === 0 && (
              <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                {index === days.length - 1
                  ? 'Today'
                  : date.toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                    })}
              </span>
            )}
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>Practice time each day</caption>
        <tbody>
          {days
            .filter((day) => totalOf(day) > 0)
            .map((day) => (
              <tr key={day.date.getTime()}>
                <th scope="row">{dateOf(day.date)}</th>
                {SERIES.map(({ name, secondsOf }) => (
                  <td key={name}>{`${name}: ${formatDuration(
                    secondsOf(day),
                  )}`}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
