import { Fragment, RefObject } from 'react';
import { range } from 'es-toolkit';
import { Button, Select } from 'antd';
import {
  countLabel,
  DIVISIONS,
  EXERCISE_DRUMS,
  ExerciseBar,
  ExerciseDrum,
  handAt,
  markAt,
  MARKS,
  slotsOf,
} from '../../../exercises';
import { cn } from '../../cn';
import { KIT_ELEMENTS } from '../../constants';
import { InputElement } from '../../../types';

export interface Cell {
  drum: ExerciseDrum;
  slot: number;
}

interface Props {
  bar: ExerciseBar;
  index: number;
  canRemove: boolean;
  canRepeat: boolean;
  playheadRef: RefObject<HTMLDivElement | null>;
  onClick: (cell: Cell) => void;
  /** Just before the menu opens. */
  onMenu: (cell: Cell) => void;
  onSwapHand: (slot: number) => void;
  onDivisionChange: (slots: number) => void;
  onRepeat: () => void;
  onClear: () => void;
  onRemove: () => void;
}

const LABEL_WIDTH = 76;
const LETTERS: Record<string, string> = { f: 'f', F: 'f', d: 'd', D: 'd' };

export const nameOfDrum = (drum: ExerciseDrum) =>
  KIT_ELEMENTS.get(drum as InputElement)?.displayName ?? drum;

function Mark({ drum, mark }: { drum: ExerciseDrum; mark: string }) {
  return (
    <span
      className={cn(
        'absolute inset-0.5 flex items-center justify-center text-white text-[11px] font-bold',
        ['hihat', 'ride', 'crash'].includes(drum) ? 'rounded-full' : 'rounded',
        'XFD'.includes(mark) && 'ring-2 ring-white',
        mark === 'g' && 'scale-65 opacity-60',
      )}
      style={{ background: `var(--color-${drum})` }}
    >
      {LETTERS[mark]}
    </span>
  );
}

/** One bar to click strokes into, with a row for each drum. */
export function BarGrid({
  bar,
  index,
  canRemove,
  canRepeat,
  playheadRef,
  onClick,
  onMenu,
  onSwapHand,
  onDivisionChange,
  onRepeat,
  onClear,
  onRemove,
}: Props) {
  const slots = slotsOf(bar);
  const perBeat = slots / 4;
  const place = (slot: number) =>
    `${Math.floor(slot / perBeat) + 1}${
      slot % perBeat
        ? ` ${countLabel(slots, slot) || `+${slot % perBeat}`}`
        : ''
    }`;

  return (
    <section
      aria-label={`Bar ${index + 1}`}
      data-testid={`bar-${index}`}
      className="rounded-[11px] bg-surface border border-divider p-3 font-ui min-w-0"
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="text-text-body font-semibold grow">Bar {index + 1}</div>
        <Select
          size="small"
          aria-label={`How bar ${index + 1} is split`}
          data-testid={`division-${index}`}
          value={slots}
          onChange={onDivisionChange}
          options={DIVISIONS.map(({ slots: value, name }) => ({
            value,
            label: name,
          }))}
          className="w-36"
        />
        <Button
          size="small"
          disabled={!canRepeat}
          data-testid={`repeat-${index}`}
          onClick={onRepeat}
        >
          Repeat
        </Button>
        <Button size="small" data-testid={`clear-${index}`} onClick={onClear}>
          Clear
        </Button>
        <Button
          size="small"
          disabled={!canRemove}
          data-testid={`remove-${index}`}
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>

      <div className="relative">
        <div
          className="grid"
          style={{
            gridTemplateColumns: `${LABEL_WIDTH}px repeat(${slots}, minmax(0, 1fr))`,
          }}
        >
          <div />
          {range(slots).map((slot) => (
            <div
              key={slot}
              className={cn(
                'h-5 text-center text-[11px] overflow-hidden',
                slot % perBeat === 0
                  ? 'text-text-body font-bold'
                  : 'text-text-faint',
              )}
            >
              {slots > 16 && labelTooWide(slots, slot)
                ? '·'
                : countLabel(slots, slot)}
            </div>
          ))}

          {EXERCISE_DRUMS.map((drum) => (
            <Fragment key={drum}>
              <div
                className="h-7 flex items-center text-[13px]"
                style={{ color: `var(--color-${drum})` }}
              >
                {nameOfDrum(drum)}
              </div>
              {range(slots).map((slot) => {
                const mark = markAt(bar, drum, slot);
                const name = MARKS.find((item) => item.mark === mark)?.name;

                return (
                  <button
                    key={slot}
                    type="button"
                    data-testid={`cell-${index}-${drum}-${slot}`}
                    aria-label={`${nameOfDrum(drum)}, ${place(slot)}: ${
                      name ?? 'nothing'
                    }`}
                    onClick={() => onClick({ drum, slot })}
                    onContextMenu={() => onMenu({ drum, slot })}
                    className={cn(
                      'relative h-7 p-0 cursor-pointer border border-bg rounded-sm hover:bg-white/25',
                      Math.floor(slot / perBeat) % 2 === 0
                        ? 'bg-white/10'
                        : 'bg-white/5',
                    )}
                  >
                    {mark !== '-' && <Mark drum={drum} mark={mark} />}
                  </button>
                );
              })}
            </Fragment>
          ))}

          <div className="h-7 flex items-center text-[13px] text-text-muted">
            Hands
          </div>
          {range(slots).map((slot) => {
            const hand = handAt(bar, slot);

            return hand && hand.letter !== 'both' ? (
              <button
                key={slot}
                type="button"
                data-testid={`hand-${index}-${slot}`}
                aria-label={`Hand on ${place(slot)}: ${
                  hand.letter === 'R' ? 'right' : 'left'
                }`}
                onClick={() => onSwapHand(slot)}
                className={cn(
                  'h-7 p-0 bg-transparent border-0 cursor-pointer text-[13px] font-bold hover:bg-white/15 rounded-sm',
                  hand.isGuess ? 'text-text-muted' : 'text-accent-bright',
                )}
              >
                {hand.letter}
              </button>
            ) : (
              <div
                key={slot}
                className="h-7 flex items-center justify-center text-[10px] text-text-faint"
              >
                {hand && 'LR'}
              </div>
            );
          })}
        </div>
        <div
          className="absolute inset-y-0 right-0 pointer-events-none"
          style={{ left: LABEL_WIDTH }}
        >
          <div
            ref={playheadRef}
            data-testid={`playhead-${index}`}
            className="absolute inset-y-0 w-0.75 -translate-x-1/2 bg-accent-bright rounded-[3px]"
            style={{ display: 'none' }}
          />
        </div>
      </div>
    </section>
  );
}

const labelTooWide = (slots: number, slot: number) =>
  countLabel(slots, slot).length > 1;
