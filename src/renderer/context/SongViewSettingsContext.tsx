import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import {
  PlayheadPosition,
  PLAYHEAD_POSITIONS,
  PlayheadStyle,
  PLAYHEAD_STYLES,
  isScrollingLayout,
  SheetLayout,
  SHEET_LAYOUTS,
  StemDirection,
} from '../types';
import { usePersisted } from '../hooks/usePersisted';

interface SongViewSettingsValue {
  sheetLayout: SheetLayout;
  setSheetLayout: (l: SheetLayout) => void;
  playheadPosition: PlayheadPosition;
  setPlayheadPosition: (p: PlayheadPosition) => void;
  staffOffsetMs: number;
  setStaffOffsetMs: (ms: number) => void;
  playheadStyle: PlayheadStyle;
  setPlayheadStyle: (s: PlayheadStyle) => void;
  enableColors: boolean;
  setEnableColors: (v: boolean) => void;
  showBarNumbers: boolean;
  setShowBarNumbers: (v: boolean) => void;
  showTempo: boolean;
  setShowTempo: (v: boolean) => void;
  showCounts: boolean;
  setShowCounts: (v: boolean) => void;
  showTiming: boolean;
  setShowTiming: (v: boolean) => void;
  showHitStrength: boolean;
  setShowHitStrength: (v: boolean) => void;
  showLiveScore: boolean;
  setShowLiveScore: (v: boolean) => void;
  timingCalibrationMs: number;
  setTimingCalibrationMs: (ms: number) => void;
  showDrumKit: boolean;
  setShowDrumKit: (v: boolean) => void;
  showReference: boolean;
  setShowReference: (v: boolean) => void;
  countIn: boolean;
  setCountIn: (v: boolean) => void;
  /** The zoom of the current layout. Each layout keeps its own. */
  zoom: number;
  setZoom: (z: number) => void;
  stemDirection: StemDirection;
  setStemDirection: (d: StemDirection) => void;
  autoPlayPerform: boolean;
  setAutoPlayPerform: (v: boolean) => void;
}

const SongViewSettingsContext = createContext<SongViewSettingsValue | null>(
  null,
);

export function SongViewSettingsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [sheetLayout, setSheetLayout] = usePersisted<SheetLayout>(
    'settings.sheetLayout',
    SHEET_LAYOUTS[0],
  );
  const [playheadPosition, setPlayheadPosition] =
    usePersisted<PlayheadPosition>(
      'settings.playheadPosition',
      PLAYHEAD_POSITIONS[0],
    );
  const [staffOffsetMs, setStaffOffsetMs] = usePersisted(
    'settings.staffOffsetMs',
    0,
  );
  const [playheadStyle, setPlayheadStyle] = usePersisted<PlayheadStyle>(
    'settings.playheadStyle',
    PLAYHEAD_STYLES[0],
  );
  const [enableColors, setEnableColors] = usePersisted(
    'settings.enableColors',
    true,
  );
  const [showBarNumbers, setShowBarNumbers] = usePersisted(
    'settings.showBarNumbers',
    false,
  );
  const [showTempo, setShowTempo] = usePersisted('settings.showTempo', false);
  const [showCounts, setShowCounts] = usePersisted(
    'settings.showCounts',
    false,
  );
  const [showTiming, setShowTiming] = usePersisted('settings.showTiming', true);
  const [showHitStrength, setShowHitStrength] = usePersisted(
    'settings.showHitStrength',
    true,
  );
  const [showLiveScore, setShowLiveScore] = usePersisted(
    'settings.showLiveScore',
    true,
  );
  const [timingCalibrationMs, setTimingCalibrationMs] = usePersisted(
    'settings.timingCalibrationMs',
    0,
  );
  const [showDrumKit, setShowDrumKit] = usePersisted(
    'settings.showDrumKit',
    false,
  );
  const [showReference, setShowReference] = usePersisted(
    'settings.showReference',
    true,
  );
  const [countIn, setCountIn] = usePersisted('settings.countIn', true);
  const [pageZoom, setPageZoom] = usePersisted<number>('settings.zoom', 1);
  // Under a new name since the size it is relative to grew.
  const [scrollingZoom, setScrollingZoom] = usePersisted<number>(
    'settings.scrollingSize',
    1,
  );
  // The scrolling layouts share one, as both are sized to the window.
  // One is relative to the sheet's own size and the other to the window, so a
  // number that suits one layout is wrong for the other.
  const [zoom, setZoom] = isScrollingLayout(sheetLayout)
    ? [scrollingZoom, setScrollingZoom]
    : [pageZoom, setPageZoom];
  const [stemDirection, setStemDirection] = usePersisted<StemDirection>(
    'settings.stemDirection',
    -1,
  );
  const [autoPlayPerform, setAutoPlayPerform] = usePersisted(
    'settings.autoPlayPerform',
    false,
  );

  useEffect(() => {
    if (!PLAYHEAD_STYLES.includes(playheadStyle)) {
      setPlayheadStyle(PLAYHEAD_STYLES[0]);
    }
  }, [playheadStyle, setPlayheadStyle]);

  useEffect(() => {
    if (!SHEET_LAYOUTS.includes(sheetLayout)) {
      setSheetLayout(SHEET_LAYOUTS[0]);
    }
  }, [sheetLayout, setSheetLayout]);

  useEffect(() => {
    if (!PLAYHEAD_POSITIONS.includes(playheadPosition)) {
      setPlayheadPosition(PLAYHEAD_POSITIONS[0]);
    }
  }, [playheadPosition, setPlayheadPosition]);

  const value = useMemo(
    () => ({
      showDrumKit,
      setShowDrumKit,
      sheetLayout,
      setSheetLayout,
      staffOffsetMs,
      setStaffOffsetMs,
      playheadPosition,
      setPlayheadPosition,
      playheadStyle,
      setPlayheadStyle,
      enableColors,
      setEnableColors,
      showBarNumbers,
      setShowBarNumbers,
      showTempo,
      setShowTempo,
      showCounts,
      setShowCounts,
      showTiming,
      setShowTiming,
      showHitStrength,
      setShowHitStrength,
      showLiveScore,
      setShowLiveScore,
      timingCalibrationMs,
      setTimingCalibrationMs,
      showReference,
      setShowReference,
      countIn,
      setCountIn,
      zoom,
      setZoom,
      stemDirection,
      setStemDirection,
      autoPlayPerform,
      setAutoPlayPerform,
    }),
    [
      showDrumKit,
      setShowDrumKit,
      sheetLayout,
      setSheetLayout,
      staffOffsetMs,
      setStaffOffsetMs,
      playheadPosition,
      setPlayheadPosition,
      playheadStyle,
      setPlayheadStyle,
      enableColors,
      setEnableColors,
      showBarNumbers,
      setShowBarNumbers,
      showTempo,
      setShowTempo,
      showCounts,
      setShowCounts,
      showTiming,
      setShowTiming,
      showHitStrength,
      setShowHitStrength,
      showLiveScore,
      setShowLiveScore,
      timingCalibrationMs,
      setTimingCalibrationMs,
      showReference,
      setShowReference,
      countIn,
      setCountIn,
      zoom,
      setZoom,
      stemDirection,
      setStemDirection,
      autoPlayPerform,
      setAutoPlayPerform,
    ],
  );

  return (
    <SongViewSettingsContext.Provider value={value}>
      {children}
    </SongViewSettingsContext.Provider>
  );
}

export function useSongViewSettings(): SongViewSettingsValue {
  const ctx = useContext(SongViewSettingsContext);

  if (!ctx) {
    throw new Error(
      'useSongViewSettings must be used within SongViewSettingsProvider',
    );
  }

  return ctx;
}
