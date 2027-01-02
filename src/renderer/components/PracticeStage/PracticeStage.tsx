import { ReactNode, Ref } from 'react';
import { clamp } from 'es-toolkit';
import { cn } from '../../cn';

interface CompanionsProps {
  ref: Ref<HTMLDivElement>;
  zoom: number;
  kit?: ReactNode;
  dial?: ReactNode;
}

// Compared with the music, which is what gets read and so comes first.
const MIN_SCALE = 0.6;
const MAX_SCALE = 0.9;
// How far the fill reaches up behind the sheet, to cover its round corners.
const OVERLAP = 20;

/** What sits above a scrolling sheet: the kit in the middle, the dial beside. */
export function Companions({ ref, zoom, kit, dial }: CompanionsProps) {
  // A steady size, as far as the music leaves room for it.
  const scale = clamp(1 / zoom, MIN_SCALE, MAX_SCALE);

  return (
    <div
      ref={ref}
      data-testid="companions"
      className={cn(
        'shrink-0 w-fit mx-auto py-2 items-center',
        // Equal sides keep the kit in the middle, whatever is next to it.
        kit ? 'grid grid-cols-[1fr_auto_1fr] gap-8' : 'flex',
      )}
      style={{ zoom }}
    >
      {kit && (
        <div className="col-start-2" style={{ zoom: scale }}>
          {kit}
        </div>
      )}
      {dial && <div style={{ zoom: scale }}>{dial}</div>}
    </div>
  );
}

/** More of the sheet, from the end of the music to the bottom of the window. */
export function SheetFill({ zoom, isGrid }: { zoom: number; isGrid: boolean }) {
  return (
    <div
      data-testid="sheet-fill"
      className={cn(
        'w-full grow rounded-b-[11px]',
        isGrid ? 'bg-surface' : 'bg-paper',
      )}
      style={{ zoom, marginTop: -OVERLAP, paddingTop: OVERLAP }}
    />
  );
}
