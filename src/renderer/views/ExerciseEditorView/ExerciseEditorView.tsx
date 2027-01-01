import {
  createRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { range } from 'es-toolkit';
import { App, Button, Dropdown, Input, Popconfirm, Select, Switch } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft,
  faPlus,
  faRotateLeft,
  faStop,
  faPlay,
  faTrash,
} from '@fortawesome/free-solid-svg-icons';
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import {
  beatsOf,
  changeBeats,
  copyExercise,
  emptyBar,
  EXERCISE_GROUPS,
  ExerciseBar,
  findExercise,
  GROOVE_BARS,
  isEmpty,
  markAt,
  marksFor,
  MAX_BARS,
  newExercise,
  nextMark,
  OwnExercise,
  setMark,
  swapHandAt,
  toExercise,
} from '../../../exercises';
import { FullScreenButton } from '../../components/FullScreenButton';
import { SettingsButton } from '../../components/SettingsButton';
import { NumberField } from '../../components/NumberField';
import {
  MAX_BPM,
  MIN_BPM,
  useExerciseRecords,
} from '../../hooks/useExerciseSpeed';
import { useOwnExercises } from '../../hooks/useOwnExercises';
import { BarGrid, Cell, nameOfDrum } from './BarGrid';
import { StaffPreview } from './StaffPreview';
import { usePreview } from './usePreview';

type Music = Pick<OwnExercise, 'bars' | 'hasGroove'>;

const MAX_UNDO = 100;

export function ExerciseEditorView() {
  const { exerciseId } = useParams();
  const { state } = useLocation();
  const { own, save, remove } = useOwnExercises();
  // Nothing is saved until it is changed, so looking leaves nothing behind.
  const [initial] = useState(() => {
    const original = findExercise(state?.copyOf);

    return exerciseId
      ? own.find(({ id }) => id === exerciseId)
      : original
      ? copyExercise(original)
      : newExercise();
  });

  return initial ? (
    <Editor
      initial={initial}
      isCopy={state?.copyOf !== undefined}
      isSaved={own.some(({ id }) => id === initial.id)}
      onSave={save}
      onDelete={remove}
    />
  ) : (
    <Navigate to="/exercises" replace />
  );
}

interface EditorProps {
  initial: OwnExercise;
  isCopy: boolean;
  isSaved: boolean;
  onSave: (exercise: OwnExercise) => void;
  onDelete: (id: string) => void;
}

function Editor({ initial, isCopy, isSaved, onSave, onDelete }: EditorProps) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [, setRecords] = useExerciseRecords();
  const [draft, setDraft] = useState(initial);
  const [past, setPast] = useState<Music[]>([]);
  const [menu, setMenu] = useState<Cell & { bar: number }>();
  // The menu opens in the same click, before the next render.
  const menuRef = useRef<Cell & { bar: number }>(undefined);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const aimMenu = (cell: (Cell & { bar: number }) | undefined) => {
    menuRef.current = cell;
    setMenu(cell);
  };
  const { bars, hasGroove } = draft;
  const written = useMemo(() => toExercise(draft), [draft]);
  // The groove is always the same, so only what is being written is shown.
  const shown = useMemo(
    () => ({
      ...written,
      bars: written.bars.slice(hasGroove ? GROOVE_BARS.length : 0),
    }),
    [written, hasGroove],
  );
  const playheadRefs = useMemo(
    () => range(MAX_BARS).map(() => createRef<HTMLDivElement>()),
    [],
  );
  const barsBefore = hasGroove ? GROOVE_BARS.length : 0;
  const showPosition = useCallback(
    (position: number | undefined) => {
      playheadRefs.forEach(({ current }, index) => {
        if (!current) {
          return;
        }

        const progress =
          position === undefined ? -1 : position - barsBefore - index;
        const isHere = progress >= 0 && progress < 1;

        current.style.display = isHere ? '' : 'none';

        if (isHere) {
          current.style.left = `${progress * 100}%`;
        }
      });
    },
    [playheadRefs, barsBefore],
  );
  const { isPlaying, toggle } = usePreview(
    written.bars,
    draft.bpm,
    showPosition,
  );
  const update = (next: OwnExercise) => {
    setDraft(next);
    onSave(next);
  };
  const updateMusic = (next: Partial<Music>) => {
    setPast((previous) => [...previous, { bars, hasGroove }].slice(-MAX_UNDO));
    update({ ...draft, ...next });
  };
  const changeBar = (index: number, bar: ExerciseBar) =>
    updateMusic({ bars: bars.map((item, i) => (i === index ? bar : item)) });
  const mark = (index: number, { drum, slot }: Cell, next: string) => {
    const bar = setMark(bars[index], drum, slot, next);

    if (bar) {
      changeBar(index, bar);
    } else {
      void message.info({
        key: 'hands',
        content: 'That would take three hands. A flam or drag uses both.',
      });
    }
  };
  const undo = () => {
    const last = past[past.length - 1];

    if (last) {
      setPast(past.slice(0, -1));
      update({ ...draft, ...last });
    }
  };
  const exit = () =>
    navigate('/exercises', { state: { exerciseId: draft.id } });
  const menuMark =
    menu && bars[menu.bar] && markAt(bars[menu.bar], menu.drum, menu.slot);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === 'z' &&
        (event.ctrlKey || event.metaKey) &&
        !(event.target instanceof HTMLInputElement)
      ) {
        event.preventDefault();
        undo();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="h-screen flex flex-col bg-bg">
      <div
        className="border-b border-divider p-4 flex flex-wrap gap-3 items-center"
        style={{ background: 'var(--gradient-header)' }}
      >
        <Button
          size="large"
          icon={<FontAwesomeIcon icon={faArrowLeft} />}
          aria-label="Back to practice"
          data-testid="back-button"
          onClick={exit}
        />
        <Button
          type="primary"
          size="large"
          shape="circle"
          icon={<FontAwesomeIcon icon={isPlaying ? faStop : faPlay} />}
          aria-label={isPlaying ? 'Stop' : 'Listen'}
          data-testid="listen-toggle"
          onClick={toggle}
          // Without making the header taller than that of the lists.
          style={{ width: 50, height: 50, marginBlock: -5 }}
        />
        <Input
          size="large"
          aria-label="Name"
          data-testid="exercise-name"
          maxLength={60}
          value={draft.name}
          onChange={({ target }) => update({ ...draft, name: target.value })}
          onBlur={() => {
            if (!draft.name.trim()) {
              update({ ...draft, name: initial.name });
            }
          }}
          className="max-w-90"
        />
        <div className="text-text-faint">BPM</div>
        <NumberField
          name="Beats per minute"
          testId="editor-bpm"
          min={MIN_BPM}
          max={MAX_BPM}
          step={5}
          value={draft.bpm}
          onChange={(bpm) => {
            update({ ...draft, bpm });
            // Or practice would go on starting at the speed chosen there.
            setRecords((records) => ({
              ...records,
              [draft.id]: { ...records[draft.id], bpm: undefined },
            }));
          }}
        />
        <div className="grow text-text-faint text-sm" data-testid="save-state">
          {isSaved
            ? 'Saved'
            : isCopy
            ? 'Change something to save your copy'
            : 'Saved once you add something'}
        </div>
        <Button
          size="large"
          icon={<FontAwesomeIcon icon={faRotateLeft} />}
          data-testid="undo"
          disabled={past.length === 0}
          onClick={undo}
        >
          Undo
        </Button>
        {isSaved && (
          <Popconfirm
            title="Delete this exercise?"
            description="This can't be undone."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => {
              onDelete(draft.id);
              navigate('/exercises');
            }}
          >
            <Button
              size="large"
              icon={<FontAwesomeIcon icon={faTrash} />}
              aria-label="Delete"
              data-testid="delete-exercise"
            />
          </Popconfirm>
        )}
        <Button
          size="large"
          type="primary"
          data-testid="practise"
          disabled={!isSaved || isEmpty(draft)}
          onClick={() => navigate(`/exercises/${draft.id}`)}
        >
          Practice
        </Button>
        <div className="flex items-center gap-2">
          <FullScreenButton />
          <SettingsButton page="song-list" />
        </div>
      </div>

      <div className="grow overflow-auto p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-text-muted">
          <div>
            Click a box for a hit, again for an accent, and again for a ghost
            note. Right-click for flams and drags.
          </div>
          <div className="grow" />
          <div className="flex items-center gap-2">
            Section
            <Select
              aria-label="Section"
              data-testid="exercise-group"
              value={written.group}
              onChange={(group) => update({ ...draft, group })}
              options={EXERCISE_GROUPS.map((group) => ({
                value: group,
                label: group,
              }))}
              className="w-52"
            />
          </div>
          <label className="flex items-center gap-2">
            Three bars of groove first
            <Switch
              aria-label="Three bars of groove first"
              data-testid="groove-toggle"
              checked={hasGroove}
              onChange={(checked) => updateMusic({ hasGroove: checked })}
            />
          </label>
          <Button
            icon={<FontAwesomeIcon icon={faPlus} />}
            data-testid="add-bar"
            disabled={bars.length >= MAX_BARS}
            onClick={() =>
              updateMusic({
                bars: [...bars, emptyBar(beatsOf(bars[bars.length - 1]))],
              })
            }
          >
            Add a bar
          </Button>
        </div>

        <Dropdown
          trigger={['contextMenu']}
          open={isMenuOpen}
          onOpenChange={(open) =>
            setIsMenuOpen(open && menuRef.current !== undefined)
          }
          menu={{
            selectedKeys: menuMark ? [menuMark] : [],
            items: menu && [
              ...marksFor(menu.drum).map((item) => ({
                key: item.mark,
                label: item.name,
              })),
              { type: 'divider' as const },
              { key: '-', label: `No ${nameOfDrum(menu.drum).toLowerCase()}` },
            ],
            onClick: ({ key }) => {
              setIsMenuOpen(false);

              if (menu) {
                mark(menu.bar, menu, key);
              }
            },
          }}
        >
          <div
            onContextMenuCapture={() => aimMenu(undefined)}
            className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,600px),1fr))]"
          >
            {bars.map((bar, index) => (
              <BarGrid
                key={index}
                bar={bar}
                index={index}
                canRemove={bars.length > 1}
                canRepeat={bars.length < MAX_BARS}
                playheadRef={playheadRefs[index]}
                onClick={(cell) =>
                  mark(
                    index,
                    cell,
                    nextMark(cell.drum, markAt(bar, cell.drum, cell.slot)),
                  )
                }
                onMenu={(cell) => aimMenu({ ...cell, bar: index })}
                onSwapHand={(slot) => changeBar(index, swapHandAt(bar, slot))}
                onBeatsChange={(beats) =>
                  changeBar(index, changeBeats(bar, beats))
                }
                onRepeat={() =>
                  updateMusic({
                    bars: [
                      ...bars.slice(0, index + 1),
                      bar,
                      ...bars.slice(index + 1),
                    ],
                  })
                }
                onClear={() => changeBar(index, emptyBar(beatsOf(bar)))}
                onRemove={() =>
                  updateMusic({ bars: bars.filter((_, i) => i !== index) })
                }
              />
            ))}
          </div>
        </Dropdown>

        <StaffPreview exercise={shown} />
      </div>
    </div>
  );
}
