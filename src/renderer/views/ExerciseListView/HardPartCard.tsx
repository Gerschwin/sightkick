import { useEffect, useRef } from 'react';
import { cn } from '../../cn';
import { ExerciseRecord } from '../../hooks/useExerciseSpeed';
import { describeBars, HardPart } from '../../hooks/useHardParts';

interface Props {
  part: HardPart;
  record: ExerciseRecord | undefined;
  /** It came from a song on another computer, or one that has been deleted. */
  isSongMissing: boolean;
  isFocused: boolean;
  onOpen: () => void;
}

export function HardPartCard({
  part,
  record,
  isSongMissing,
  isFocused,
  onOpen,
}: Props) {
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
      data-testid={`hard-part-${part.id}`}
      data-focused={isFocused ? 'true' : undefined}
      disabled={isSongMissing}
      onClick={onOpen}
      className={cn(
        'min-w-0 flex flex-col gap-1 text-left rounded-[11px] p-4 bg-surface border border-divider font-ui',
        isSongMissing
          ? 'opacity-50'
          : 'cursor-pointer hover:bg-accent-medium-bg hover:border-accent-soft-border',
        isFocused && 'bg-accent-medium-bg border-accent-soft-border',
      )}
    >
      <span className="text-text-body text-[16px] font-semibold wrap-break-word">
        {part.name}
      </span>
      <span className="text-text-muted text-sm grow first-letter:uppercase">
        {isSongMissing
          ? "The song isn't on this computer"
          : `${part.difficulty} · ${describeBars(part)}`}
      </span>
      <span className="text-text-faint text-xs pt-1">
        {record?.bpm ?? 100}% speed
        {record?.bestBpm !== undefined && ` · Fastest: ${record.bestBpm}%`}
      </span>
    </button>
  );
}
