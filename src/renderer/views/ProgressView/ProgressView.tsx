import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sumBy } from 'es-toolkit';
import { CompletedSong, IpcResult, isIpcError, Progress } from '../../../types';
import { ALL_DIFFICULTIES } from '../../../constants';
import { EXERCISES } from '../../../exercises';
import { cn } from '../../cn';
import { FullScreenButton } from '../../components/FullScreenButton';
import { ProfileButton } from '../../components/ProfileButton';
import { SectionTabs } from '../../components/SectionTabs';
import { SettingsButton } from '../../components/SettingsButton';
import { Stars } from '../../components/Stars';
import { useInput } from '../../context/InputContext';
import { useExerciseRecords } from '../../hooks/useExerciseSpeed';
import { useHardParts } from '../../hooks/useHardParts';
import { useInputControls } from '../../hooks/useInputControls';
import { useOwnExercises } from '../../hooks/useOwnExercises';
import { calculateAccuracy, getStarRating } from '../../scoring';
import { PracticeTimeChart } from './PracticeTimeChart';
import {
  daysInARow,
  ExerciseProgress,
  exerciseProgress,
  formatDuration,
  practiceDays,
} from './progress';
import { SpeedChart } from './SpeedChart';

const DAYS_SHOWN = 30;
const DAYS_IN_WEEK = 7;

function useProgress() {
  const [progress, setProgress] = useState<Progress>();
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const stop = window.electron.ipcRenderer.once<IpcResult<Progress>>(
      'load-progress',
      (payload) => {
        if (isIpcError(payload)) {
          setHasFailed(true);
        } else {
          setProgress(payload);
        }
      },
    );

    window.electron.ipcRenderer.sendMessage('load-progress');

    return stop;
  }, []);

  return { progress, hasFailed };
}

function Panel({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="m-0 text-text-body text-xl font-semibold">{title}</h2>
      {note && <p className="mt-1 mb-0 text-text-muted">{note}</p>}
      <div className="mt-4 rounded-[11px] bg-surface border border-divider p-5">
        {children}
      </div>
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div
      data-testid="progress-tile"
      className="rounded-[11px] bg-surface border border-divider p-4"
    >
      <div className="text-text-muted text-sm">{label}</div>
      <div className="text-text-body text-2xl font-semibold mt-1">{value}</div>
    </div>
  );
}

const Nothing = ({ children }: { children: ReactNode }) => (
  <div className="text-text-muted">{children}</div>
);

function Exercises({
  exercises,
}: {
  exercises: (ExerciseProgress & { bestBpm?: number })[];
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const selected =
    exercises.find(({ id }) => id === selectedId) ?? exercises[0];

  if (!selected) {
    return <Nothing>Practise an exercise and it will show up here.</Nothing>;
  }

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="max-h-72 overflow-auto flex flex-col gap-1 pr-1">
        {exercises.map(({ id, name, unit, seconds, bestBpm }) => (
          <button
            key={id}
            type="button"
            data-testid={`progress-${id}`}
            aria-pressed={id === selected.id}
            onClick={() => setSelectedId(id)}
            className={cn(
              'shrink-0 flex items-center gap-3 text-left rounded-md px-3 py-2 cursor-pointer font-ui border bg-transparent border-transparent hover:bg-white/5',
              id === selected.id &&
                'bg-accent-medium-bg border-accent-soft-border',
            )}
          >
            <span className="grow min-w-0">
              <span className="block truncate text-text-body text-[15px]">
                {name}
              </span>
              <span className="text-text-muted text-sm">
                {seconds > 0 ? formatDuration(seconds) : 'Before this was kept'}
              </span>
            </span>
            {bestBpm !== undefined && (
              <span className="shrink-0 text-right">
                <span className="block text-text-body font-semibold">
                  {unit === '%' ? `${bestBpm}%` : bestBpm}
                </span>
                <span className="text-text-muted text-xs">fastest</span>
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="min-w-0">
        <div className="text-text-body font-semibold">{selected.name}</div>
        <div className="text-text-muted text-sm mb-2">
          {selected.unit === '%'
            ? "Top speed on each day you practised it, as a percentage of the song's"
            : 'Top BPM on each day you practised it'}
        </div>
        {selected.points.length > 0 ? (
          <SpeedChart
            key={selected.id}
            name={selected.name}
            unit={selected.unit}
            points={selected.points}
          />
        ) : (
          <Nothing>Practise it again to start its chart.</Nothing>
        )}
        {selected.points.length === 1 && (
          <div className="text-text-muted text-sm">
            It becomes a line once you have practised on another day.
          </div>
        )}
      </div>
    </div>
  );
}

function Songs({ songs }: { songs: CompletedSong[] }) {
  if (songs.length === 0) {
    return (
      <Nothing>Play a song to the end in Perform and it goes in here.</Nothing>
    );
  }

  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="text-text-muted text-sm">
          <th className="font-normal pb-2">Song</th>
          {ALL_DIFFICULTIES.map((difficulty) => (
            <th key={difficulty} className="font-normal pb-2 w-28 capitalize">
              {difficulty}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {songs.map(({ key, name, artist, scores }) => (
          <tr
            key={key}
            data-testid="completed-song"
            className="border-t border-divider"
          >
            <td className="py-2.5 pr-4">
              <div className="text-text-body">{name}</div>
              <div className="text-text-muted text-sm">{artist}</div>
            </td>
            {ALL_DIFFICULTIES.map((difficulty) => {
              const score = scores[difficulty];

              return (
                <td key={difficulty} className="py-2.5 align-middle">
                  {score && (
                    <>
                      <div className="text-text-body">
                        {Math.round(calculateAccuracy(score) * 100)}%
                      </div>
                      <Stars
                        rating={getStarRating(score)}
                        perfect={calculateAccuracy(score) === 1}
                        size="xs"
                      />
                    </>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** How practice has gone, for whoever is playing. */
export function ProgressView() {
  const navigate = useNavigate();
  const { controlMapping } = useInput();
  const { progress, hasFailed } = useProgress();
  const [records] = useExerciseRecords();
  const { own } = useOwnExercises();
  const { parts } = useHardParts();
  const [now] = useState(() => new Date());
  const figures = useMemo(() => {
    if (!progress) {
      return undefined;
    }

    const { history, songs } = progress;
    const days = practiceDays(history, now, DAYS_SHOWN);
    const week = days.slice(-DAYS_IN_WEEK);
    const practised = exerciseProgress(history);
    const names = new Map(
      [...own, ...EXERCISES, ...parts].map(({ id, name }) => [id, name]),
    );
    const isPart = (id: string) => parts.some((part) => part.id === id);
    // Speeds were kept before the days were, so there may be more of them.
    const earlier = [...names].flatMap(([id, name]) =>
      records[id]?.bestBpm !== undefined &&
      !practised.some((item) => item.id === id)
        ? [
            {
              id,
              name,
              unit: isPart(id) ? ('%' as const) : ('BPM' as const),
              seconds: 0,
              points: [],
            },
          ]
        : [],
    );

    return {
      days,
      hasPracticeTime: days.some(
        (day) => day.exerciseSeconds + day.songSeconds > 0,
      ),
      weekSeconds: sumBy(week, (day) => day.exerciseSeconds + day.songSeconds),
      daysInARow: daysInARow(history, now),
      exercises: [...practised, ...earlier].map((item) => ({
        ...item,
        name: names.get(item.id) ?? item.name,
        bestBpm: records[item.id]?.bestBpm,
      })),
      songs: [...songs].sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [progress, now, own, parts, records]);

  useInputControls(controlMapping, { back: () => navigate('/') });

  return (
    <div className="h-screen flex flex-col bg-bg font-ui">
      <div
        className="border-b border-divider p-4 z-10 flex gap-2 items-center"
        style={{ background: 'var(--gradient-header)' }}
      >
        <SectionTabs section="progress" />
        <div className="grow" />
        <ProfileButton />
        <FullScreenButton />
        <SettingsButton page="song-list" />
      </div>

      <div className="grow overflow-auto">
        <div className="max-w-250 mx-auto p-6 flex flex-col gap-8">
          {hasFailed && (
            <div role="alert" className="text-text-body">
              Your progress couldn&apos;t be read. If it is kept in a synced
              folder, check that the folder can be reached.
            </div>
          )}
          {figures && (
            <>
              <div className="grid gap-3 grid-cols-4">
                <Tile
                  label="Practice in the last 7 days"
                  value={formatDuration(figures.weekSeconds)}
                />
                <Tile label="Days in a row" value={`${figures.daysInARow}`} />
                <Tile
                  label="Exercises practised"
                  value={`${
                    figures.exercises.filter(({ unit }) => unit === 'BPM')
                      .length
                  }`}
                />
                <Tile
                  label="Songs completed"
                  value={`${figures.songs.length}`}
                />
              </div>
              <Panel
                title="Practice time"
                note={`The last ${DAYS_SHOWN} days.`}
              >
                {figures.hasPracticeTime ? (
                  <PracticeTimeChart days={figures.days} />
                ) : (
                  <Nothing>Play something and today will fill up.</Nothing>
                )}
              </Panel>
              <Panel
                title="Exercises and hard parts"
                note="Pick one to see how its speed has changed."
              >
                <Exercises exercises={figures.exercises} />
              </Panel>
              <Panel
                title="Songs completed"
                note="Your best on each difficulty."
              >
                <Songs songs={figures.songs} />
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
