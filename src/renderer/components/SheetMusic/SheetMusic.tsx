import {
  MouseEvent,
  ReactNode,
  RefObject,
  createRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { cn } from '../../cn';
import { Measure, RenderData } from '../../../chart-parser/types';
import { Engine } from '../../services/engine';
import { Song } from '../../../types';
import { Reference } from './Reference';
import {
  GameMode,
  isScrollingLayout,
  PlayheadPosition,
  PracticeRange,
  SheetLayout,
} from '../../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRepeat, faXmark } from '@fortawesome/free-solid-svg-icons';
import { GridLabels } from './GridLabels';
import { PLAYHEAD_LEFT, STILL_GRID_MARGIN, STILL_MARGIN } from './constants';
import { IconButton } from '../IconButton';
import { getScrollParent } from '../../services/engine/helpers';

export interface SheetMusicProps {
  engine: Engine | undefined;
  layout?: SheetLayout;
  /** Keeps a scrolling layout where it is, and moves the playhead instead. */
  isStill?: boolean;
  /** Lies on more of the sheet, and so needs little room of its own. */
  isOnBed?: boolean;
  /** Says so beneath the grid, where the hands are only suggested. */
  areHandsGuessed?: boolean;
  playheadPosition?: PlayheadPosition;
  songData: Pick<Song, 'name'> & Partial<Pick<Song, 'artist' | 'charter'>>;
  renderData: RenderData[];
  vexflowContainerRef: RefObject<HTMLDivElement | null>;
  isDev: boolean;
  gameMode?: GameMode;
  practiceRange?: PracticeRange;
  focusIndex?: number;
  isLooping?: boolean;
  /** Without it the bars that loop can't be changed. */
  onPracticeRangeChange?: (range?: PracticeRange) => void;
  /** Shown with the bars that were chosen. */
  rangeAction?: ReactNode;
  onSelectMeasure: (measure: Measure, event: MouseEvent) => void;
  enableColors: boolean;
  showReference: boolean;
  zoom: number;
  /** Drawn with the notes, and moves with them. */
  overlay?: ReactNode;
}

export function SheetMusic({
  engine,
  layout = 'Page',
  isStill = false,
  isOnBed = false,
  areHandsGuessed,
  playheadPosition = 'Left',
  songData,
  renderData,
  vexflowContainerRef,
  isDev,
  gameMode,
  practiceRange,
  focusIndex,
  isLooping,
  onPracticeRangeChange,
  rangeAction,
  onSelectMeasure,
  showReference,
  enableColors,
  zoom,
  overlay,
}: SheetMusicProps) {
  const isScrolling = isScrollingLayout(layout);
  const isGrid = layout === 'Grid';
  const playheadLeft = `${PLAYHEAD_LEFT[playheadPosition] * 100}%`;
  const cursorRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const highlightsRef = useMemo(
    () => renderData.map(() => createRef<HTMLDivElement>()),
    [renderData],
  );
  const measures = useMemo(
    () => renderData.map(({ measure }) => measure),
    [renderData],
  );
  const isSelectable = gameMode === 'practice';
  const dragAnchorRef = useRef<number | undefined>(undefined);
  const handleMeasureMouseDown = useCallback(
    (index: number) => {
      if (!isSelectable || !isLooping) {
        return;
      }

      dragAnchorRef.current = index;
      onPracticeRangeChange?.({ start: index, end: index });
    },
    [isSelectable, onPracticeRangeChange, isLooping],
  );
  const handleMeasureMouseEnter = useCallback(
    (index: number) => {
      const anchor = dragAnchorRef.current;

      if (anchor === undefined) {
        return;
      }

      onPracticeRangeChange?.({
        start: Math.min(anchor, index),
        end: Math.max(anchor, index),
      });
    },
    [onPracticeRangeChange],
  );

  useEffect(() => {
    const endDrag = () => {
      dragAnchorRef.current = undefined;
    };

    window.addEventListener('mouseup', endDrag);

    return () => window.removeEventListener('mouseup', endDrag);
  }, []);

  useEffect(() => {
    engine?.setRendererRefs({
      cursorEl: cursorRef.current ?? undefined,
      highlightEls: highlightsRef.map((ref) => ref.current ?? undefined),
      trackEl: trackRef.current ?? undefined,
    });
  }, [engine, renderData, highlightsRef]);

  useEffect(() => {
    if (focusIndex === undefined) {
      return;
    }

    if (isScrolling) {
      engine?.showMeasure(focusIndex);

      return;
    }

    const el = highlightsRef[focusIndex]?.current;
    const container = getScrollParent(el ?? undefined);

    if (!el || !container) {
      return;
    }

    const elRect = el.getBoundingClientRect();
    const parentRect = container.getBoundingClientRect();
    const margin = parentRect.height * 0.25;
    const outOfView =
      elRect.top < parentRect.top + margin ||
      elRect.bottom > parentRect.bottom - margin;

    if (outOfView) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusIndex, highlightsRef, isScrolling, engine]);

  const measureHighlights = useMemo(() => {
    const isSelected = (index: number) =>
      isLooping &&
      practiceRange !== undefined &&
      index >= practiceRange.start &&
      index <= practiceRange.end;
    const isSameRow = (a: number, b: number) =>
      renderData[a] !== undefined &&
      renderData[b] !== undefined &&
      renderData[a].yOffset === renderData[b].yOffset;

    return renderData.map(({ measure, stave, yOffset }, index) => {
      const selected = isSelected(index);
      const focused =
        index === focusIndex &&
        (isLooping ? practiceRange === undefined : true);
      const mergeLeft =
        selected && isSelected(index - 1) && isSameRow(index, index - 1);
      const mergeRight =
        selected && isSelected(index + 1) && isSameRow(index, index + 1);

      return (
        <div
          key={index}
          ref={highlightsRef[index]}
          data-testid="measure-overlay"
          data-measure-index={index}
          data-focused={focused ? 'true' : undefined}
          data-selected={selected ? 'true' : undefined}
          style={{
            top: yOffset + stave.getY(),
            left: stave.getX() - 5,
            width: stave.getWidth() + 10,
            height: stave.getHeight() + 30,
          }}
          className={cn(
            'absolute z-[-3] rounded-[11px] border-0 bg-transparent',
            {
              'bg-accent-soft-bg-solid border-2! border-accent-bright!':
                selected,
              'border-l-0! rounded-l-none': mergeLeft,
              'border-r-0! rounded-r-none': mergeRight,
              'bg-accent-medium-bg shadow-accent-soft border border-accent-soft-border z-[-1]!':
                focused,
            },
            (isDev || gameMode === 'practice') &&
              'cursor-pointer hover:bg-accent-medium-bg hover:shadow-accent-soft hover:border hover:border-accent-soft-border hover:z-[-1]',
          )}
          onMouseDown={() => handleMeasureMouseDown(index)}
          onMouseEnter={() => handleMeasureMouseEnter(index)}
          onClick={(event) => {
            if (
              (gameMode !== 'practice' && isDev) ||
              (gameMode === 'practice' && !isLooping)
            ) {
              onSelectMeasure(measure, event);
            }
          }}
        />
      );
    });
  }, [
    isLooping,
    renderData,
    highlightsRef,
    isDev,
    onSelectMeasure,
    gameMode,
    practiceRange,
    focusIndex,
    handleMeasureMouseDown,
    handleMeasureMouseEnter,
  ]);
  const cursor = (
    <div
      ref={cursorRef}
      data-testid="playhead-cursor"
      className="absolute top-0 z-1 pointer-events-none shadow-accent-button will-change-transform"
      style={{
        display: 'none',
        left: isScrolling && !isStill ? playheadLeft : 0,
      }}
    >
      <div
        className="absolute w-3 h-3 bg-accent-bright left-1/2 rounded-[3px]"
        style={{ transform: 'translateX(-50%) rotate(45deg)' }}
      />
      <div className="absolute w-1 bg-accent-bright h-full rounded-[3px] left-1/2 -translate-x-1/2" />
    </div>
  );

  return (
    <div className={isScrolling ? 'w-full' : 'min-w-max'} style={{ zoom }}>
      {gameMode === 'practice' &&
        isLooping &&
        practiceRange &&
        onPracticeRangeChange && (
          <div className="fixed top-35 ml-10 bg-bg rounded-md z-100 px-4 py-3 flex items-center gap-2">
            <div className="text-accent bg-accent-soft-bg p-2 border border-accent-soft-border rounded-md w-10 h-10 flex items-center justify-center">
              <FontAwesomeIcon icon={faRepeat} />
            </div>
            <div>
              <div className="text-[16px] font-semibold">Looping Section</div>
              <div className="text-xs text-text-muted">
                Measure{' '}
                {practiceRange.start === practiceRange.end
                  ? practiceRange.start + 1
                  : `${practiceRange.start + 1} - ${practiceRange.end + 1}`}
              </div>
            </div>
            {rangeAction}
            <IconButton
              icon={faXmark}
              data-testid="clear-loop"
              onClick={() => onPracticeRangeChange(undefined)}
            />
          </div>
        )}
      {isScrolling ? (
        <div
          key="scrolling"
          data-testid="scrolling-sheet"
          className={cn(
            'sheet-scrolling w-full rounded-[11px]',
            // A tempo can reach above, onto the rest of the sheet.
            isOnBed ? 'overflow-x-clip' : 'overflow-clip',
            isGrid && 'sheet-grid bg-surface py-4',
            !isGrid && ['bg-paper', isOnBed ? 'pt-10 pb-4' : 'pt-20 pb-10'],
          )}
          onWheel={({ deltaX, deltaY }) =>
            engine?.pan(
              (Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY) / zoom,
            )
          }
        >
          <div
            className={cn('relative z-0', isStill && 'w-max mx-auto')}
            style={
              isStill
                ? {
                    paddingLeft: isGrid ? STILL_GRID_MARGIN : STILL_MARGIN,
                    paddingRight: STILL_MARGIN,
                  }
                : undefined
            }
          >
            <div
              ref={isStill ? undefined : trackRef}
              data-testid="scrolling-track"
              className={cn(
                'relative w-max',
                !isStill && 'will-change-transform',
              )}
              style={{ left: isStill ? 0 : playheadLeft }}
            >
              <div
                ref={vexflowContainerRef}
                className="pointer-events-none **:pointer-events-none"
              />
              {measureHighlights}
              {overlay}
              {isStill && cursor}
            </div>
            {!isStill && cursor}
            {isGrid && (
              <GridLabels renderData={renderData} enableColors={enableColors} />
            )}
          </div>
          {isGrid && areHandsGuessed && (
            <div className="pt-3 text-center font-ui text-xs text-text-faint">
              Suggested hands: this chart doesn&apos;t say which is used
            </div>
          )}
        </div>
      ) : (
        <div
          key="page"
          className="flex flex-col items-center min-w-max bg-paper rounded-[11px] p-10"
        >
          <h1 className="my-0 mx-auto text-4xl text-ink font-semibold">
            {songData.name}
          </h1>
          {songData.artist !== undefined && (
            <div className="ml-auto text-[15px] italic font-bold flex flex-col items-end text-ink">
              <div>Music by {songData.artist}</div>
              <div>Arranged by {songData.charter}</div>
            </div>
          )}
          <div className="min-w-max relative z-0">
            <div
              ref={vexflowContainerRef}
              className="sheet-rows min-w-max pointer-events-none **:pointer-events-none"
            />
            {measureHighlights}
            {overlay}
            {cursor}
          </div>
        </div>
      )}

      {!isScrolling && enableColors && showReference && (
        <Reference
          className="fixed bottom-10 left-1/2 -translate-x-1/2"
          measures={measures}
        />
      )}
    </div>
  );
}
