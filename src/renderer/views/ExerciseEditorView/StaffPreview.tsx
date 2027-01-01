import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  completeMeasures,
  Exercise,
  exerciseChart,
  exerciseHandHints,
  exerciseHandLabels,
  exerciseStrokes,
} from '../../../exercises';
import { useSongViewSettings } from '../../context/SongViewSettingsContext';
import { useSheetMusic } from '../../hooks/useSheetMusic';

const PADDING = 48;
const MIN_ZOOM = 0.4;

/** The bars as they will look on the staff. */
export function StaffPreview({ exercise }: { exercise: Exercise }) {
  const { enableColors, stemDirection } = useSongViewSettings();
  const paperRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const { fileData, extras } = useMemo(() => {
    const strokes = exerciseStrokes(exercise.bars);
    const handLabels = exerciseHandLabels(exercise.bars, strokes);

    return {
      fileData: exerciseChart(exercise, strokes),
      extras: {
        handHints: exerciseHandHints(strokes),
        handLabels: handLabels.size > 0 ? handLabels : undefined,
        amend: (measures: Parameters<typeof completeMeasures>[0]) =>
          completeMeasures(measures, strokes),
      },
    };
  }, [exercise]);
  const { renderData, vexflowContainerRef } = useSheetMusic({
    fileData,
    format: 'chart',
    fiveLaneDrums: false,
    proDrums: true,
    songId: exercise.id,
    difficulty: 'expert',
    showBarNumbers: false,
    enableColors,
    showTempo: false,
    stemDirection,
    showCounts: true,
    layout: 'Page',
    needsSticking: false,
    extras,
  });
  const sheetWidth = Math.max(
    1,
    ...renderData.map(({ stave }) => stave.getX() + stave.getWidth()),
  );

  useLayoutEffect(() => {
    const paper = paperRef.current;

    if (!paper) {
      return undefined;
    }

    const measure = () => setWidth(paper.clientWidth - PADDING);
    const observer = new ResizeObserver(measure);

    measure();
    observer.observe(paper);

    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={paperRef}
      data-testid="staff-preview"
      className="shrink-0 rounded-[11px] bg-paper text-ink font-display px-6 pt-8 pb-2 overflow-x-auto"
    >
      <div
        ref={vexflowContainerRef}
        className="w-max mx-auto"
        style={{
          zoom:
            width > 0 ? Math.min(1, Math.max(MIN_ZOOM, width / sheetWidth)) : 1,
        }}
      />
    </div>
  );
}
