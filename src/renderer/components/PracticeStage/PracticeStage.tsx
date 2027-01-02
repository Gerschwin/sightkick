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
const CORNER = 11;
// Of the window. The same in every layout, so that the kit stays put.
const SHEET_HEIGHT = '51%';
// From the top of the music to the middle of its staff, at a zoom of 1. Tempos,
// counts and so on only add room after it, so they leave the staff in place.
const STAFF_MIDDLE = 106;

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
        kit ? 'my-auto' : 'mt-auto',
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

interface SheetBedProps {
  /** Goes on what holds the music, and only that. */
  ref: Ref<HTMLDivElement>;
  children: ReactNode;
  zoom: number;
  isScrolling: boolean;
  isGrid: boolean;
  /** Takes a steady share of the window, for when the kit has the rest. */
  isFilling: boolean;
  /** Goes by the staff to find the middle, not by all there is around it. */
  isStaffCentred?: boolean;
  /** Something sits above, which the sheet is to stay next to. */
  hasCompanions: boolean;
}

/** What a scrolling sheet lies on, which can be taller than the music. */
export function SheetBed({
  ref,
  children,
  zoom,
  isScrolling,
  isGrid,
  isFilling,
  isStaffCentred = false,
  hasCompanions,
}: SheetBedProps) {
  const fills = isScrolling && isFilling;
  const goesByStaff = isStaffCentred && !isGrid;

  // The same elements whatever the layout, as the music is drawn into them.
  return (
    <div
      data-testid="sheet-bed"
      className={cn(
        !isScrolling && 'contents',
        isScrolling && 'w-full',
        isScrolling && !fills && 'shrink-0',
        fills && [
          'flex flex-col',
          isGrid ? 'bg-surface' : 'bg-paper',
          !goesByStaff && 'justify-center',
        ],
        isScrolling && !fills && (hasCompanions ? 'mb-auto' : 'my-auto'),
      )}
      style={
        fills
          ? { borderRadius: CORNER * zoom, flexBasis: SHEET_HEIGHT }
          : undefined
      }
    >
      {fills && goesByStaff && (
        <div style={{ flexBasis: `calc(50% - ${STAFF_MIDDLE * zoom}px)` }} />
      )}
      <div ref={ref} className={isScrolling ? 'w-full shrink-0' : 'contents'}>
        {children}
      </div>
    </div>
  );
}
