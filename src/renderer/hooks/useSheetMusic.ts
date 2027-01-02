import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { App } from 'antd';
import { Difficulty, parseChartFile } from 'scan-chart';
import { ChartParser } from '../../chart-parser/parser';
import { renderMusic } from '../../chart-parser/renderer';
import {
  Measure,
  ParsedChart,
  RenderData,
  WrittenMusic,
} from '../../chart-parser/types';
import {
  decodeXml,
  readMusicXml,
  timingChart,
} from '../../chart-parser/musicxml';
import { renderGrid } from '../../chart-parser/grid';
import {
  buildSticking,
  HandHint,
  readHandHints,
  readHatOpenings,
  Sticking,
} from '../../chart-parser/sticking';
import { applyLineUp } from '../../chart-parser/line-up';
import { ticksToSeconds } from '../../chart-parser/timing';
import { SHEET_MUSIC_COLORS } from '../constants';
import { LineUpPoint, SongFormat } from '../../types';
import { SheetLayout, StemDirection } from '../types';

export interface SheetMusicExtras {
  handHints: HandHint[];
  /** Text to write under the notes of a staff, by tick. */
  handLabels?: Map<number, string>;
  amend: (measures: Measure[]) => void;
}

interface UseSheetMusicParams {
  fileData: Buffer | Uint8Array | undefined;
  format: SongFormat;
  fiveLaneDrums: boolean;
  proDrums: boolean;
  songId: string | undefined;
  difficulty: Difficulty;
  showBarNumbers: boolean;
  enableColors: boolean;
  showTempo: boolean;
  stemDirection: StemDirection;
  showCounts: boolean;
  layout: SheetLayout;
  /** Works out the hands even where the layout doesn't show them. */
  needsSticking: boolean;
  /** What a chart file can't say, for music that comes with more. */
  extras?: SheetMusicExtras;
  /** How a score fits its recording. */
  lineUp?: LineUpPoint[];
  /** Draws only this many bars from the start. */
  barCount?: number;
  /** Leaves room for how hard each note was hit. */
  hasStrengthRow?: boolean;
}

interface UseSheetMusicResult {
  chart: ParsedChart | null;
  written: WrittenMusic | undefined;
  delaySeconds: number | undefined;
  parsedMidi: ChartParser | null;
  renderData: RenderData[];
  sticking: Sticking | undefined;
  vexflowContainerRef: RefObject<HTMLDivElement | null>;
  /** Hands over the sheet laid out as pages, whichever layout is showing. */
  withPageLayout: (read: (container: HTMLElement) => void) => void;
}

interface Music {
  chart: ParsedChart | null;
  /** The notes, where they are not in the chart. */
  written?: WrittenMusic;
  /** When the first bar starts, if it has been lined up with a recording. */
  delaySeconds?: number;
  isUnreadable?: boolean;
}

const NO_MUSIC: Music = { chart: null };

function readMusic(
  bytes: Uint8Array,
  format: SongFormat,
  proDrums: boolean,
  fiveLaneDrums: boolean,
  lineUp: LineUpPoint[] | undefined,
): Music {
  if (format !== 'musicxml') {
    return {
      chart: parseChartFile(bytes, format, {
        pro_drums: proDrums,
        five_lane_drums: fiveLaneDrums,
      }),
    };
  }

  try {
    const written = readMusicXml(decodeXml(bytes));
    const linedUp = lineUp && applyLineUp(written, lineUp);

    return {
      chart: parseChartFile(timingChart(linedUp?.music ?? written), 'chart'),
      written,
      delaySeconds: linedUp?.delaySeconds,
    };
  } catch {
    return { chart: null, isUnreadable: true };
  }
}

export function useSheetMusic({
  fileData,
  format,
  fiveLaneDrums,
  proDrums,
  songId,
  difficulty,
  showBarNumbers,
  enableColors,
  showTempo,
  stemDirection,
  showCounts,
  layout,
  needsSticking,
  extras,
  lineUp,
  barCount,
  hasStrengthRow = false,
}: UseSheetMusicParams): UseSheetMusicResult {
  const { notification } = App.useApp();
  const vexflowContainerRef = useRef<HTMLDivElement>(null);
  const [renderData, setRenderData] = useState<RenderData[]>([]);
  const { chart, written, delaySeconds, isUnreadable } = useMemo(
    () =>
      fileData
        ? readMusic(
            new Uint8Array(fileData),
            format,
            proDrums,
            fiveLaneDrums,
            lineUp,
          )
        : NO_MUSIC,
    [fileData, format, proDrums, fiveLaneDrums, lineUp],
  );
  const parsedMidi = useMemo(() => {
    if (!chart || !songId) {
      return null;
    }

    try {
      const parser = new ChartParser(
        chart,
        fiveLaneDrums,
        difficulty,
        // Anything that comes with extras was written for this, on a grid.
        extras !== undefined,
        written,
      );

      extras?.amend(parser.measures);

      return parser;
    } catch {
      return null;
    }
  }, [chart, written, songId, fiveLaneDrums, difficulty, extras]);
  const sticking = useMemo(
    () =>
      (needsSticking || layout === 'Grid') && chart && parsedMidi
        ? buildSticking(
            parsedMidi.measures,
            chart,
            extras?.handHints ??
              (fileData && format === 'mid'
                ? readHandHints(new Uint8Array(fileData))
                : []),
            fileData && format === 'mid' && !extras?.handHints
              ? readHatOpenings(new Uint8Array(fileData))
              : [],
          )
        : undefined,
    [needsSticking, layout, chart, parsedMidi, fileData, format, extras],
  );
  // Redrawing is slow, so a staff ignores the hands coming and going.
  const gridSticking = layout === 'Grid' ? sticking : undefined;

  useEffect(() => {
    if (isUnreadable || (chart && songId && !parsedMidi)) {
      notification.error({
        title: 'Chart parse failed',
        description:
          "This song's chart could not be parsed and cannot be displayed.",
        placement: 'bottomRight',
      });
    }
  }, [isUnreadable, chart, songId, parsedMidi, notification]);

  useEffect(() => {
    if (!vexflowContainerRef.current || !parsedMidi) {
      return;
    }

    const measures = parsedMidi.measures.slice(0, barCount);

    if (gridSticking && chart) {
      const hands = new Map(
        gridSticking.strokes.map(({ time, element, hand }) => [
          `${time} ${element}`,
          hand,
        ]),
      );

      setRenderData(
        renderGrid(vexflowContainerRef.current, measures, {
          enableColors,
          showCounts,
          hasStrengthRow,
          handAt: (tick, element) =>
            hands.get(
              `${ticksToSeconds(
                tick,
                chart.resolution,
                chart.tempos,
              )} ${element}`,
            ),
        }),
      );

      return;
    }

    setRenderData(
      renderMusic(
        vexflowContainerRef.current,
        { measures },
        SHEET_MUSIC_COLORS,
        showBarNumbers,
        enableColors,
        showTempo,
        stemDirection,
        showCounts,
        layout,
        extras?.handLabels,
        hasStrengthRow,
      ),
    );
  }, [
    chart,
    gridSticking,
    parsedMidi,
    showBarNumbers,
    enableColors,
    showTempo,
    stemDirection,
    showCounts,
    layout,
    extras,
    barCount,
    hasStrengthRow,
  ]);

  const withPageLayout = useCallback(
    (read: (container: HTMLElement) => void) => {
      if (!vexflowContainerRef.current || !parsedMidi) {
        return;
      }

      if (layout === 'Page') {
        read(vexflowContainerRef.current);

        return;
      }

      const container = document.createElement('div');

      // Text can only be measured in the document, so it is drawn out of sight.
      container.style.position = 'fixed';
      container.style.visibility = 'hidden';
      document.body.appendChild(container);

      try {
        renderMusic(
          container,
          parsedMidi,
          SHEET_MUSIC_COLORS,
          showBarNumbers,
          enableColors,
          showTempo,
          stemDirection,
          showCounts,
        );
        read(container);
      } finally {
        container.remove();
      }
    },
    [
      parsedMidi,
      showBarNumbers,
      enableColors,
      showTempo,
      stemDirection,
      showCounts,
      layout,
    ],
  );

  return {
    chart,
    written,
    delaySeconds,
    parsedMidi,
    renderData,
    sticking,
    vexflowContainerRef,
    withPageLayout,
  };
}
