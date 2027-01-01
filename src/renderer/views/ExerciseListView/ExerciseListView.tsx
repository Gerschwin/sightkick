import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar as faStarOutline } from '@fortawesome/free-regular-svg-icons';
import { faPlus, faStar } from '@fortawesome/free-solid-svg-icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { clamp } from 'es-toolkit';
import { cn } from '../../cn';
import {
  Exercise,
  EXERCISE_GROUPS,
  ExerciseGroup,
  EXERCISES,
  isEmpty,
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
import { useInputControls } from '../../hooks/useInputControls';
import { useOwnExercises } from '../../hooks/useOwnExercises';

const INTROS: Record<ExerciseGroup, string> = {
  'My exercises': 'Your favourites, and ones you have made.',
  Rudiments: 'The building blocks of sticking. All on the snare.',
  'Rudiments around the kit': 'The same sticking, moving between the drums.',
  Grooves: 'Beats to settle into, from simple to busy.',
  Fills: 'Three bars of groove and one of fill, so you practise both ways.',
};

interface Entry {
  exercise: Exercise;
  listedIn: ExerciseGroup;
}

interface ExerciseCardProps {
  exercise: Exercise;
  record: ExerciseRecord | undefined;
  /** The section this card is in, as favourites have one in two. */
  listedIn: ExerciseGroup;
  isFavourite: boolean;
  isFocused: boolean;
  onOpen: () => void;
  onToggleFavourite: () => void;
}

function ExerciseCard({
  exercise: { id, group, name, description, bpm, isOwn },
  record,
  listedIn,
  isFavourite,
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
        onClick={onOpen}
        className={cn(
          'grow min-w-0 flex flex-col gap-1 text-left rounded-[11px] p-4 cursor-pointer bg-surface border border-divider font-ui',
          'hover:bg-accent-medium-bg hover:border-accent-soft-border',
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
        </span>
        <span className="text-text-muted text-sm grow">{description}</span>
        <span className="text-text-faint text-xs pt-1">
          {record?.bpm ?? bpm} BPM
          {record?.bestBpm !== undefined && ` · Fastest: ${record.bestBpm}`}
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
  const entries = useMemo(() => {
    const all = [...own.map(toExercise), ...EXERCISES];

    return EXERCISE_GROUPS.flatMap((group) =>
      all
        .filter(
          (exercise) =>
            exercise.group === group ||
            (group === 'My exercises' && favourites.includes(exercise.id)),
        )
        .map((exercise) => ({ exercise, listedIn: group })),
    );
  }, [own, favourites]);
  const { controlMapping } = useInput();
  const [records] = useExerciseRecords();
  const { state } = useLocation();
  // Kept as what it is on, since a star can add or remove something above it.
  const [focused, setFocused] = useState<Entry | undefined>(
    () =>
      entries.find(
        ({ exercise, listedIn }) =>
          exercise.id === state?.exerciseId &&
          listedIn === (state?.listedIn ?? exercise.group),
      ) ?? entries.find(({ exercise }) => exercise.id === state?.exerciseId),
  );
  const focusedIndex = entries.findIndex(
    ({ exercise, listedIn }) =>
      exercise.id === focused?.exercise.id && listedIn === focused.listedIn,
  );
  const open = ({ exercise: { id }, listedIn }: Entry) => {
    const mine = own.find((item) => item.id === id);

    // There is nothing to practise in one that is still empty.
    navigate(`/exercises/${id}${mine && isEmpty(mine) ? '/edit' : ''}`, {
      state: { listedIn },
    });
  };
  const moveFocus = (delta: number) =>
    setFocused(
      entries[
        focusedIndex < 0
          ? 0
          : clamp(focusedIndex + delta, 0, entries.length - 1)
      ],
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
              <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
                {entries.map(
                  (entry, index) =>
                    entry.listedIn === group && (
                      <ExerciseCard
                        key={entry.exercise.id}
                        exercise={entry.exercise}
                        record={records[entry.exercise.id]}
                        listedIn={group}
                        isFavourite={favourites.includes(entry.exercise.id)}
                        isFocused={index === focusedIndex}
                        onOpen={() => open(entry)}
                        onToggleFavourite={() => toggle(entry.exercise.id)}
                      />
                    ),
                )}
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
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
