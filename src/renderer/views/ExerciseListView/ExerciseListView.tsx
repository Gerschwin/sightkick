import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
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
import { SectionTabs } from '../../components/SectionTabs';
import { SettingsButton } from '../../components/SettingsButton';
import { useInput } from '../../context/InputContext';
import {
  ExerciseRecord,
  useExerciseRecords,
} from '../../hooks/useExerciseSpeed';
import { useInputControls } from '../../hooks/useInputControls';
import { useOwnExercises } from '../../hooks/useOwnExercises';

const INTROS: Record<ExerciseGroup, string> = {
  'My exercises': 'Ones you have made and not put in a section below.',
  Rudiments: 'The building blocks of sticking. All on the snare.',
  'Rudiments around the kit': 'The same sticking, moving between the drums.',
  Grooves: 'Beats to settle into, from simple to busy.',
  Fills: 'Three bars of groove and one of fill, so you practise both ways.',
};

interface ExerciseCardProps {
  exercise: Exercise;
  record: ExerciseRecord | undefined;
  isFocused: boolean;
  onOpen: () => void;
}

function ExerciseCard({
  exercise: { id, group, name, description, bpm, isOwn },
  record,
  isFocused,
  onOpen,
}: ExerciseCardProps) {
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isFocused) {
      ref.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isFocused]);

  return (
    <button
      ref={ref}
      type="button"
      data-testid={`exercise-${id}`}
      data-focused={isFocused ? 'true' : undefined}
      onClick={onOpen}
      className={cn(
        'flex flex-col gap-1 text-left rounded-[11px] p-4 cursor-pointer bg-surface border border-divider font-ui',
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
  );
}

export function ExerciseListView() {
  const navigate = useNavigate();
  const { own } = useOwnExercises();
  // In the order they are shown, which is the order the focus moves in.
  const exercises = useMemo(() => {
    const all = [...own.map(toExercise), ...EXERCISES];

    return EXERCISE_GROUPS.flatMap((group) =>
      all.filter((exercise) => exercise.group === group),
    );
  }, [own]);
  const { controlMapping } = useInput();
  const [records] = useExerciseRecords();
  const { state } = useLocation();
  const [focusedIndex, setFocusedIndex] = useState<number | undefined>(() => {
    const index = exercises.findIndex(({ id }) => id === state?.exerciseId);

    return index < 0 ? undefined : index;
  });
  const open = ({ id }: Exercise) => {
    const mine = own.find((item) => item.id === id);

    // There is nothing to practise in one that is still empty.
    navigate(`/exercises/${id}${mine && isEmpty(mine) ? '/edit' : ''}`);
  };
  const moveFocus = (delta: number) =>
    setFocusedIndex((index) =>
      index === undefined ? 0 : clamp(index + delta, 0, exercises.length - 1),
    );

  useInputControls(controlMapping, {
    up: () => moveFocus(-1),
    down: () => moveFocus(1),
    left: () => moveFocus(-1),
    right: () => moveFocus(1),
    confirm: () => {
      if (focusedIndex !== undefined) {
        open(exercises[focusedIndex]);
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
                {exercises.map(
                  (exercise, index) =>
                    exercise.group === group && (
                      <ExerciseCard
                        key={exercise.id}
                        exercise={exercise}
                        record={records[exercise.id]}
                        isFocused={index === focusedIndex}
                        onOpen={() => open(exercise)}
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
