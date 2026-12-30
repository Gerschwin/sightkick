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
import { ParsedChart, RenderData } from '../../chart-parser/types';
import { SHEET_MUSIC_COLORS } from '../constants';
import { SheetLayout, StemDirection } from '../types';

interface UseSheetMusicParams {
  fileData: Buffer | undefined;
  format: 'mid' | 'chart';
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
}

interface UseSheetMusicResult {
  chart: ParsedChart | null;
  parsedMidi: ChartParser | null;
  renderData: RenderData[];
  vexflowContainerRef: RefObject<HTMLDivElement | null>;
  /** Hands over the sheet laid out as pages, whichever layout is showing. */
  withPageLayout: (read: (container: HTMLElement) => void) => void;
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
}: UseSheetMusicParams): UseSheetMusicResult {
  const { notification } = App.useApp();
  const vexflowContainerRef = useRef<HTMLDivElement>(null);
  const [renderData, setRenderData] = useState<RenderData[]>([]);
  const chart = useMemo(() => {
    if (!fileData) {
      return null;
    }

    return parseChartFile(new Uint8Array(fileData), format, {
      pro_drums: proDrums,
      five_lane_drums: fiveLaneDrums,
    });
  }, [fileData, format, proDrums, fiveLaneDrums]);
  const parsedMidi = useMemo(() => {
    if (!chart || !songId) {
      return null;
    }

    try {
      return new ChartParser(chart, fiveLaneDrums, difficulty);
    } catch {
      return null;
    }
  }, [chart, songId, fiveLaneDrums, difficulty]);

  useEffect(() => {
    if (chart && songId && !parsedMidi) {
      notification.error({
        title: 'Chart parse failed',
        description:
          "This song's chart could not be parsed and cannot be displayed.",
        placement: 'bottomRight',
      });
    }
  }, [chart, songId, parsedMidi, notification]);

  useEffect(() => {
    if (!vexflowContainerRef.current || !parsedMidi) {
      return;
    }

    setRenderData(
      renderMusic(
        vexflowContainerRef.current,
        parsedMidi,
        SHEET_MUSIC_COLORS,
        showBarNumbers,
        enableColors,
        showTempo,
        stemDirection,
        showCounts,
        layout,
      ),
    );
  }, [
    parsedMidi,
    showBarNumbers,
    enableColors,
    showTempo,
    stemDirection,
    showCounts,
    layout,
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
    parsedMidi,
    renderData,
    vexflowContainerRef,
    withPageLayout,
  };
}
