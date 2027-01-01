import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar as faStarOutline } from '@fortawesome/free-regular-svg-icons';
import {
  faCheck,
  faLock,
  faPlus,
  faStar,
} from '@fortawesome/free-solid-svg-icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { clamp } from 'es-toolkit';
import { cn } from '../../cn';
import {
  Exercise,
  EXERCISE_GROUPS,
  ExerciseGroup,
  EXERCISES,
  isEmpty,
  lockedBehind,
  RUDIMENT_LEVELS,
  toExercise,
} from '../../../exercises';
import { FullScreenButton } from '../../components/FullScreenButton';
import { ProfileButton } from '../../components/ProfileButton';
import { SectionTabs } from '../../components/SectionTabs';
import { SettingsButton } from '../../components/SettingsButton';
import { useInput } from '../../context/InputContext';
import {
  ExerciseRecord,
  useExerciseRecords,
} from '../../hooks/useExerciseSpeed';
import { useFavouriteExercises } from '../../hooks/useFavouriteExercises';
import {
  HardPart,
  useHardParts,
  useSongsByKey,
} from '../../hooks/useHardParts';
import { useInputControls } from '../../hooks/useInputControls';
import { useOwnExercises } from '../../hooks/useOwnExercises';
import themedark from '../../theme';
import { HardPartCard } from './HardPartCard';

const INTROS: Record<ExerciseGroup, string> = {
  'My exercises':
    'Your favourites, and ones you have made. To add bars from a song, select them in its practice mode.',
  Rudiments:
    'The building blocks of sticking, in the order to learn them. Complete each one to unlock the next.',
  'Rudiments around the kit': 'The same sticking, moving between the drums.',
  Grooves: 'Beats to settle into, from simple to busy.',
  Fills: 'Three bars of groove and one of fill, so you practise both ways.',
};
const GRID = 'grid gap-3 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]';

interface ExerciseEntry {
  exercise: Exercise;
  listedIn: ExerciseGroup;
}

interface PartEntry {
  part: HardPart;
}

type Entry = ExerciseEntry | PartEntry;

const isPart = (entry: Entry): entry is PartEntry => 'part' in entry;
const isSame = (a: Entry, b: Entry | undefined) =>
  b !== undefined &&
  (isPart(a)
    ? isPart(b) && a.part.id === b.part.id
    : !isPart(b) &&
      a.exercise.id === b.exercise.id &&
      a.listedIn === b.listedIn);
const PART_LISTS = [
  {
    title: 'Hard parts',
    intro: 'Bars from your songs to work on.',
    isMastered: false,
  },
  {
    title: 'Mastered',
    intro: 'Hard parts you can play now. Open one to go over it again.',
    isMastered: true,
  },
];

interface ExerciseCardProps {
  exercise: Exercise;
  record: ExerciseRecord | undefined;
  /** The section this card is in, as favourites have one in two. */
  listedIn: ExerciseGroup;
  isFavourite: boolean;
  /** What has to be completed first, if anything. */
  lockedBy: Exercise | undefined;
  isFocused: boolean;
  onOpen: () => void;
  onToggleFavourite: () => void;
}

function ExerciseCard({
  exercise: { id, group, name, description, bpm, isOwn },
  record,
  listedIn,
  isFavourite,
  lockedBy,
  isFocused,
  onOpen,
  onToggleFavourite,
}: ExerciseCardProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const testId = listedIn === group ? id : `${id}-favourite`;
  // What is already there has nowhere else to be put.
  const canBeFavourite = group !== 'My exercises';
  const starLabel = isFavourite
    ? `Remove ${name} from favourites`
    : `Add ${name} to favourites`;

  useEffect(() => {
    if (isFocused) {
      ref.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isFocused]);

  return (
    <div className="relative flex">
      <button
        ref={ref}
        type="button"
        data-testid={`exercise-${testId}`}
        data-focused={isFocused ? 'true' : undefined}
        disabled={lockedBy !== undefined}
        onClick={onOpen}
        className={cn(
          'grow min-w-0 flex flex-col gap-1 text-left rounded-[11px] p-4 bg-surface border border-divider font-ui',
          lockedBy
            ? 'opacity-50'
            : 'cursor-pointer hover:bg-accent-medium-bg hover:border-accent-soft-border',
          isFocused && 'bg-accent-medium-bg border-accent-soft-border',
        )}
      >
        <span className="flex items-start gap-2">
          <span className="text-text-body text-[16px] font-semibold grow min-w-0 wrap-break-word">
            {name}
          </span>
          {isOwn && group !== 'My exercises' && (
            <span className="shrink-0 rounded px-1.5 py-0.5 text-xs text-accent-bright border border-accent-soft-border">
              Yours
            </span>
          )}
          {lockedBy && (
            <FontAwesomeIcon
              icon={faLock}
              className="mt-1 text-sm text-text-faint"
              title="Locked"
            />
          )}
          {record?.isCompleted && (
            <FontAwesomeIcon
              icon={faCheck}
              className="mt-1 text-sm"
              color={themedark.color.green}
              title="Completed"
            />
          )}
        </span>
        <span className="text-text-muted text-sm grow">{description}</span>
        <span className="text-text-faint text-xs pt-1">
          {lockedBy ? (
            `Complete ${lockedBy.name} first`
          ) : (
            <>
              {record?.bpm ?? bpm} BPM
              {record?.bestBpm !== undefined && ` · Fastest: ${record.bestBpm}`}
            </>
          )}
        </span>
      </button>
      {canBeFavourite && (
        <button
          type="button"
          data-testid={`star-${testId}`}
          aria-label={starLabel}
          aria-pressed={isFavourite}
          title={starLabel}
          onClick={(event) => {
            // Otherwise a drum mapped to Space or Enter would press it again.
            event.currentTarget.blur();
            onToggleFavourite();
          }}
          className={cn(
            'absolute bottom-2 right-2 size-8 p-0 flex items-center justify-center rounded-md cursor-pointer bg-transparent border-0 text-[15px] hover:bg-white/15 hover:text-accent-bright',
            isFavourite ? 'text-accent-bright' : 'text-text-faint',
          )}
        >
          <FontAwesomeIcon icon={isFavourite ? faStar : faStarOutline} />
        </button>
      )}
    </div>
  );
}

export function ExerciseListView() {
  const navigate = useNavigate();
  const { own } = useOwnExercises();
  // In the order they are shown, which is the order the focus moves in.
  const { favourites, toggle } = useFavouriteExercises();
  const { parts } = useHardParts();
  const songs = useSongsByKey(parts.length > 0);
  const entries = useMemo<Entry[]>(() => {
    const all = [...own.map(toExercise), ...EXERCISES];

    return EXERCISE_GROUPS.flatMap((group): Entry[] => [
      ...all
        .filter(
          (exercise) =>
            exercise.group === group ||
            (group === 'My exercises' && favourites.includes(exercise.id)),
        )
        .map((exercise) => ({ exercise, listedIn: group })),
      ...(group === 'My exercises'
        ? PART_LISTS.flatMap(({ isMastered }) =>
            parts
              .filter((part) => (part.isMastered ?? false) === isMastered)
              .map((part) => ({ part })),
          )
        : []),
    ]);
  }, [own, favourites, parts]);
  const { controlMapping } = useInput();
  const [records] = useExerciseRecords();
  const { state } = useLocation();
  // Kept as what it is on, since a star can add or remove something above it.
  const [focused, setFocused] = useState<Entry | undefined>(
    () =>
      entries.find((entry) =>
        isPart(entry)
          ? entry.part.id === state?.exerciseId
          : entry.exercise.id === state?.exerciseId &&
            entry.listedIn === (state?.listedIn ?? entry.exercise.group),
      ) ??
      entries.find(
        (entry) => !isPart(entry) && entry.exercise.id === state?.exerciseId,
      ),
  );
  const focusedIndex = entries.findIndex((entry) => isSame(entry, focused));
  const open = (entry: Entry) => {
    if (isPart(entry)) {
      const song = songs?.get(entry.part.song);

      if (song) {
        navigate(`/${song.id}?gameMode=practice&part=${entry.part.id}`);
      }

      return;
    }

    const {
      exercise: { id },
      listedIn,
    } = entry;
    const mine = own.find((item) => item.id === id);

    // There is nothing to practise in one that is still empty.
    navigate(`/exercises/${id}${mine && isEmpty(mine) ? '/edit' : ''}`, {
      state: { listedIn },
    });
  };
  const moveFocus = (delta: number) => {
    const stops = entries.filter(
      (entry) => isPart(entry) || !lockedBehind(entry.exercise.id, records),
    );
    const index = stops.findIndex((entry) => isSame(entry, focused));

    setFocused(
      stops[index < 0 ? 0 : clamp(index + delta, 0, stops.length - 1)],
    );
  };
  const showCards = (group: ExerciseGroup, level?: string) =>
    entries.map(
      (entry, index) =>
        !isPart(entry) &&
        entry.listedIn === group &&
        (group !== 'Rudiments' || entry.exercise.level === level) && (
          <ExerciseCard
            key={entry.exercise.id}
            exercise={entry.exercise}
            record={records[entry.exercise.id]}
            listedIn={group}
            isFavourite={favourites.includes(entry.exercise.id)}
            lockedBy={lockedBehind(entry.exercise.id, records)}
            isFocused={index === focusedIndex}
            onOpen={() => open(entry)}
            onToggleFavourite={() => toggle(entry.exercise.id)}
          />
        ),
    );

  useInputControls(controlMapping, {
    up: () => moveFocus(-1),
    down: () => moveFocus(1),
    left: () => moveFocus(-1),
    right: () => moveFocus(1),
    confirm: () => {
      if (focusedIndex >= 0) {
        open(entries[focusedIndex]);
      }
    },
    back: () => navigate('/'),
  });

  return (
    <div className="h-screen flex flex-col bg-bg">
      <div
        className="border-b border-divider p-4 z-10 flex gap-2 items-center"
        style={{ background: 'var(--gradient-header)' }}
      >
        <SectionTabs section="exercises" />
        <div className="grow" />
        <ProfileButton />
        <FullScreenButton />
        <SettingsButton page="song-list" />
      </div>

      <div className="grow overflow-auto">
        <div className="max-w-250 mx-auto p-6 flex flex-col gap-8">
          {EXERCISE_GROUPS.map((group) => (
            <section key={group}>
              <h2 className="m-0 text-text-body text-xl font-semibold">
                {group}
              </h2>
              <p className="mt-1 mb-4 text-text-muted">{INTROS[group]}</p>
              <div className={GRID}>
                {showCards(group)}
                {group === 'My exercises' && (
                  <button
                    type="button"
                    data-testid="new-exercise"
                    onClick={() => navigate('/exercises/new')}
                    className="flex items-center justify-center gap-2 min-h-26 rounded-[11px] p-4 cursor-pointer bg-transparent border border-dashed border-divider font-ui text-[16px] text-text-body hover:bg-accent-medium-bg hover:border-accent-soft-border"
                  >
                    <FontAwesomeIcon icon={faPlus} />
                    New exercise
                  </button>
                )}
              </div>
              {group === 'Rudiments' &&
                RUDIMENT_LEVELS.map(({ title, intro, rudiments }) => (
                  <div key={title} data-testid={`level-${title}`}>
                    <h3 className="mt-6 mb-0 text-text-body text-base font-semibold">
                      {title}
                      <span className="ml-2 text-sm font-normal text-text-faint">
                        {
                          rudiments.filter(({ id }) => records[id]?.isCompleted)
                            .length
                        }{' '}
                        of {rudiments.length} completed
                      </span>
                    </h3>
                    <p className="mt-1 mb-3 text-text-muted">{intro}</p>
                    <div className={GRID}>{showCards(group, title)}</div>
                  </div>
                ))}
              {group === 'My exercises' &&
                PART_LISTS.map(({ title, intro, isMastered }) => {
                  const listed = entries.flatMap((entry, index) =>
                    isPart(entry) &&
                    (entry.part.isMastered ?? false) === isMastered
                      ? [{ entry, index }]
                      : [],
                  );

                  return (
                    listed.length > 0 && (
                      <div key={title} data-testid={`parts-${title}`}>
                        <h3 className="mt-6 mb-0 text-text-body text-base font-semibold">
                          {title}
                        </h3>
                        <p className="mt-1 mb-3 text-text-muted">{intro}</p>
                        <div className={GRID}>
                          {listed.map(({ entry, index }) => (
                            <HardPartCard
                              key={entry.part.id}
                              part={entry.part}
                              record={records[entry.part.id]}
                              isSongMissing={
                                songs !== undefined &&
                                !songs.has(entry.part.song)
                              }
                              isFocused={index === focusedIndex}
                              onOpen={() => open(entry)}
                            />
                          ))}
                        </div>
                      </div>
                    )
                  );
                })}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
