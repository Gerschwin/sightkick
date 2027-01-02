import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App, Button, Divider, InputNumber, Layout, Spin, Switch } from 'antd';
import { Content } from 'antd/es/layout/layout';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Playback } from '../../components/Playback';
import { SettingsButton } from '../../components/SettingsButton';
import { FullScreenButton } from '../../components/FullScreenButton';
import { useFitZoom } from '../../hooks/useFitZoom';
import { PLAYHEAD_LEFT } from '../../components/SheetMusic/constants';
import { Reference } from '../../components/SheetMusic/Reference';
import { SheetMusic } from '../../components/SheetMusic';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft,
  faPause,
  faPlay,
} from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../context/AppContext';
import { useInput } from '../../context/InputContext';
import { useSongViewSettings } from '../../context/SongViewSettingsContext';
import { useNoteColors } from '../../context/NoteColorsContext';
import { ClickControls } from '../../components/ClickControls';
import { logPractice, useLogPractice } from '../../hooks/useLogPractice';
import { usePersisted } from '../../hooks/usePersisted';
import { useSongLoader } from '../../hooks/useSongLoader';
import { useEngine } from '../../hooks/useEngine';
import { useVolumeControls } from '../../hooks/useVolumeControls';
import { useMuteToggle } from '../../hooks/useMuteToggle';
import { ticksToSeconds } from '../../../chart-parser/timing';
import { calculateAccuracy } from '../../scoring';
import { usePracticeSession } from '../../hooks/usePracticeSession';
import { useSheetMusic } from '../../hooks/useSheetMusic';
import { useInputControls } from '../../hooks/useInputControls';
import { ScoreSummary } from '../../components/ScoreSummary';
import { DrumKit } from '../../components/DrumKit';
import { Companions, SheetBed } from '../../components/PracticeStage';
import { CountIn } from '../../components/CountIn';
import { IpcResult, isIpcError, LineUpPoint, ScoreData } from '../../../types';
import { buildSheetPdfHtml } from '../../services/pdf-export';
import { serializeMeasureToDsl } from '../../components/SheetMusic';
import { AudioVolume } from '../../components/AudioVolume';
import { GameMode, isScrollingLayout } from '../../types';
import { Engine } from '../../services/engine';
import { LiveScore } from '../../components/LiveScore';
import { TimingDial } from '../../components/TimingDial';
import { TimingResult } from '../../services/timing-feedback';
import { resolveModePolicy } from '../../modes';
import { HardPartDialog } from '../../components/HardPartDialog';
import { startExerciseRecord } from '../../hooks/useExerciseSpeed';
import { describeBars, useHardParts } from '../../hooks/useHardParts';
import { useSpaceToPlay } from '../../hooks/useSpaceToPlay';
import { LineUpBar, LineUpDialog } from '../../components/LineUp';
import { HardPartControls } from './HardPartControls';

// Loud enough to hear over the song, whatever it is set to.
const LINE_UP_CLICK_VOLUME = 70;

export function SongView() {
  const { difficulty: chosenDifficulty, isDev } = useApp();
  const { inputMapping, controlMapping, kitControlIds } = useInput();
  const {
    sheetLayout,
    playheadPosition,
    staffOffsetMs,
    playheadStyle,
    enableColors,
    showBarNumbers,
    showTempo,
    showCounts,
    showTiming,
    timingCalibrationMs,
    countIn,
    showDrumKit,
    showReference,
    zoom,
    stemDirection,
    autoPlayPerform,
    showLiveScore,
  } = useSongViewSettings();
  const { noteColors } = useNoteColors();
  const { notification, message } = App.useApp();
  const [scoreData, setScoreData] = useState<ScoreData>();
  const [timingResult, setTimingResult] = useState<TimingResult>();
  const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const exportPdfOffRef = useRef<(() => void) | undefined>(undefined);
  const autoPlayedEngineRef = useRef<Engine | undefined>(undefined);
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { parts, save: savePart, remove: removePart } = useHardParts();
  const part = parts.find((item) => item.id === searchParams.get('part'));
  const difficulty = part?.difficulty ?? chosenDifficulty;
  const [isAddingPart, setIsAddingPart] = useState(false);
  const gameMode = useMemo<GameMode | undefined>(() => {
    return (searchParams.get('gameMode') as GameMode) ?? undefined;
  }, [searchParams]);
  const isPart = part !== undefined;
  const policy = useMemo(() => {
    const own = resolveModePolicy(gameMode);

    // A hard part has its own speed, which is remembered.
    return isPart ? { ...own, speedControl: false } : own;
  }, [gameMode, isPart]);
  const navigate = useNavigate();
  const {
    fileData,
    format,
    songData,
    trackData,
    lineUp: savedLineUp,
  } = useSongLoader(id);
  const [newLineUp, setNewLineUp] = useState<LineUpPoint[]>();
  const lineUp = newLineUp ?? savedLineUp;
  const [lineUpStep, setLineUpStep] = useState<'tapping' | 'checking'>();
  const isScrolling = isScrollingLayout(sheetLayout);
  // Performing is a test of reading the staff, which the kit would give away,
  // and a page is for reading ahead, which takes the room a kit would.
  const hasDrumKit = showDrumKit && gameMode === 'practice' && isScrolling;
  const {
    chart,
    written,
    delaySeconds: linedUpDelay,
    parsedMidi,
    renderData,
    sticking,
    vexflowContainerRef,
    withPageLayout,
  } = useSheetMusic({
    fileData,
    format,
    fiveLaneDrums: songData?.fiveLaneDrums ?? false,
    proDrums: songData?.proDrums ?? false,
    songId: songData?.id,
    difficulty,
    showBarNumbers: isDev && showBarNumbers,
    enableColors,
    showTempo,
    stemDirection,
    showCounts,
    layout: sheetLayout,
    needsSticking: hasDrumKit,
    lineUp,
  });
  const measures = useMemo(
    () => renderData.map((rd) => rd.measure),
    [renderData],
  );
  const delaySeconds = linedUpDelay ?? songData?.delaySeconds ?? 0;
  const minDurationSeconds = useMemo(() => {
    const measureList = parsedMidi?.measures;
    const lastMeasure = chart && measureList?.[measureList.length - 1];

    if (!lastMeasure) {
      return 0;
    }

    return (
      ticksToSeconds(lastMeasure.endTick, chart.resolution, chart.tempos) +
      delaySeconds
    );
  }, [chart, parsedMidi, delaySeconds]);
  const {
    engine,
    isReady,
    hasFailed,
    duration,
    timeStore,
    isPlaying,
    isCounting,
    isEnded,
    countInBeat,
    countInBeatMs,
    playbackSpeed: heardSpeed,
    round: plays,
    play,
    playFromTick,
    pause,
    cancel,
    seekSeconds,
    setStemVolume,
    setMasterVolume: setEngineMasterVolume,
  } = useEngine({
    trackData,
    chart,
    measures,
    renderData,
    delaySeconds,
    minDurationSeconds,
    countInEnabled: countIn,
    finishAfterLastNote: policy.finishAfterLastNote,
    player: policy.player,
    playheadStyle: policy.playheadOverride ?? playheadStyle,
    mapping: inputMapping,
    onEnded: (score) => {
      if (!policy.scoring) {
        return;
      }

      setScoreData(score);
      setTimingResult(engine?.timing.getRunResult());
      setIsScoreModalOpen(true);

      const previousScore = songData?.scoreData?.[difficulty];
      const isHighScore =
        !previousScore ||
        calculateAccuracy(score) > calculateAccuracy(previousScore);
      const isAttempt = (score.hitNotes ?? 0) > 0;

      if (id && isAttempt) {
        logPractice({ kind: 'result', song: id, difficulty, score });
      }

      if (id && isHighScore && isAttempt) {
        window.electron.ipcRenderer.sendMessage('update-song', {
          id,
          scoreData: { [difficulty]: score },
        });
      }
    },
  });

  // The controls of a hard part keep a record of that.
  useLogPractice(
    isPlaying,
    id && !part ? { kind: 'song', song: id } : undefined,
  );

  const { volumeSliders } = useVolumeControls(
    trackData,
    setStemVolume,
    isReady,
  );
  const [clickVolume, setClickVolume] = usePersisted('settings.clickVolume', 0);
  const [clickTone, setClickTone] = usePersisted('settings.clickTone', 50);
  const [masterVolume, setMasterVolume] = usePersisted(
    'settings.masterVolume',
    100,
  );
  const {
    isMuted: isMasterMuted,
    toggleMute: handleMasterMute,
    handleChange: handleMasterChange,
  } = useMuteToggle(masterVolume, setMasterVolume, 100);
  const audioLoading = trackData.length > 0 && !isReady && !hasFailed;
  const isLoading = !songData || audioLoading;
  const onNextSong = () => {
    setIsScoreModalOpen(false);
    navigate('/');
  };
  const onRetry = () => {
    setIsScoreModalOpen(false);
    playFromTick(0);
  };
  const onExportPdf = useCallback(() => {
    if (!songData) {
      return;
    }

    let html: string | undefined;

    withPageLayout((vexflowContainer) => {
      html = buildSheetPdfHtml({
        name: songData.name,
        artist: songData.artist,
        charter: songData.charter,
        vexflowContainer,
        elementColors: noteColors,
      });
    });

    if (!html) {
      return;
    }

    const fileName = `${songData.name} - ${songData.artist}.pdf`.replace(
      /[/\\:*?"<>|]/g,
      '-',
    );

    setIsExporting(true);
    exportPdfOffRef.current?.();
    exportPdfOffRef.current = window.electron.ipcRenderer.once<{
      ok?: boolean;
      canceled?: boolean;
      filePath?: string;
      error?: string;
    }>('export-pdf', (result) => {
      exportPdfOffRef.current = undefined;
      setIsExporting(false);

      if (result.error) {
        notification.error({
          title: 'Export failed',
          description: result.error,
          placement: 'bottomRight',
        });

        return;
      }

      if (result.ok) {
        notification.success({
          title: 'PDF exported',
          description: result.filePath,
          placement: 'bottomRight',
        });
      }
    });
    window.electron.ipcRenderer.sendMessage('export-pdf', { html, fileName });
  }, [withPageLayout, songData, notification, noteColors]);
  const partStart = part?.start;
  const partEnd = part?.end;
  const partRange = useMemo(
    () =>
      partStart !== undefined &&
      partEnd !== undefined &&
      partEnd < renderData.length
        ? { start: partStart, end: partEnd }
        : undefined,
    [partStart, partEnd, renderData],
  );
  const isPartMissing = isPart && renderData.length > 0 && !partRange;
  const exit = () =>
    part
      ? navigate('/exercises', { state: { exerciseId: part.id } })
      : navigate('/');
  const {
    controlHandlers: practiceControlHandlers,
    focusIndex,
    practiceRange,
    playbackSpeed,
    setPlaybackSpeed,
    isLooping,
    setIsLooping,
    onPracticeRangeChange,
    clearSelection,
  } = usePracticeSession({
    engine,
    policy,
    chart,
    renderData,
    delaySeconds,
    isEnded,
    fixedRange: partRange,
    onExit: exit,
  });
  const isPartAdded = parts.some(
    (item) =>
      item.song === songData?.key &&
      item.difficulty === difficulty &&
      item.start === practiceRange?.start &&
      item.end === practiceRange.end,
  );
  const addPart = (name: string) => {
    if (!practiceRange || !songData?.key) {
      return;
    }

    const newId = crypto.randomUUID();

    startExerciseRecord(newId, { bpm: Math.round(playbackSpeed * 100) });
    savePart({
      id: newId,
      name,
      song: songData.key,
      difficulty,
      start: practiceRange.start,
      end: practiceRange.end,
    });
    setIsAddingPart(false);
    message.success('Added to My exercises, under Practice');
  };

  useInputControls(
    controlMapping,
    policy.scoring
      ? {
          confirm: () => {
            if (isReady && !isPlaying && !isEnded && !isCounting) {
              play();

              return;
            }

            if (isEnded && isScoreModalOpen) {
              onNextSong();
            }
          },
          pause: () => {
            if (isCounting) {
              cancel();

              return;
            }

            if (!isEnded && isPlaying) {
              pause();
            }
          },
          back: () => {
            if (isEnded && isScoreModalOpen) {
              onRetry();

              return;
            }

            cancel();
            pause();
            navigate('/');
          },
        }
      : practiceControlHandlers,
    !isLoading && !isAddingPart && lineUpStep !== 'tapping',
    isPlaying || isCounting ? kitControlIds : undefined,
  );

  // Opens at the bars to practise, rather than at the start of the song.
  const partTick = partRange && renderData[partRange.start].measure.startTick;
  const partSeconds =
    partTick !== undefined && chart
      ? ticksToSeconds(partTick, chart.resolution, chart.tempos) + delaySeconds
      : undefined;

  useEffect(() => {
    if (isReady && partSeconds !== undefined) {
      engine?.seekSeconds(partSeconds);
    }
  }, [engine, isReady, partSeconds]);

  const changeLineUp = (points: LineUpPoint[]) => {
    setNewLineUp(points);
    window.electron.ipcRenderer.sendMessage('save-line-up', {
      id,
      lineUp: points,
    });
  };

  useEffect(
    () =>
      window.electron.ipcRenderer.on<IpcResult<object>>(
        'save-line-up',
        (payload) => {
          if (isIpcError(payload)) {
            notification.error({
              title: "Couldn't save the timing",
              description:
                'It will be lost when you leave this song. Check that the song folder can be written to.',
              placement: 'bottomRight',
            });
          }
        },
      ),
    [notification],
  );

  const playButtonRef = useRef<HTMLButtonElement>(null);

  useSpaceToPlay(playButtonRef);

  useEffect(() => {
    window.electron.ipcRenderer.sendMessage('prevent-sleep');

    return () => {
      window.electron.ipcRenderer.sendMessage('resume-sleep');
    };
  }, []);

  useEffect(() => {
    engine?.timing.setCalibration(timingCalibrationMs);
  }, [engine, timingCalibrationMs]);

  useEffect(() => {
    engine?.setStaffOffset(staffOffsetMs);
  }, [engine, staffOffsetMs]);

  useEffect(() => () => exportPdfOffRef.current?.(), []);

  useEffect(() => {
    engine?.setClickSettings(
      Math.max(
        clickVolume,
        lineUpStep === 'checking' ? LINE_UP_CLICK_VOLUME : 0,
      ) / 100,
      clickTone / 100,
    );
  }, [engine, clickVolume, clickTone, lineUpStep]);

  useEffect(() => {
    if (isReady) {
      setEngineMasterVolume(masterVolume / 100);
    }
  }, [setEngineMasterVolume, masterVolume, isReady]);

  useEffect(() => {
    if (
      autoPlayedEngineRef.current === engine ||
      isLoading ||
      !chart ||
      !parsedMidi ||
      !engine ||
      !isReady
    ) {
      return;
    }

    autoPlayedEngineRef.current = engine;

    if (autoPlayPerform && gameMode !== 'practice') {
      play();
    }
  }, [
    autoPlayPerform,
    gameMode,
    isLoading,
    chart,
    parsedMidi,
    engine,
    isReady,
    play,
  ]);

  const {
    zoom: sheetZoom,
    maxSetting: maxZoom,
    viewportRef,
    contentRef,
    companionsRef,
  } = useFitZoom({
    isEnabled: isScrolling,
    zoom,
    renderData,
    playhead: PLAYHEAD_LEFT[playheadPosition],
  });
  // The kit and the grid name the drums themselves, in the same colours.
  const isReferenceShown =
    showReference && !hasDrumKit && sheetLayout !== 'Grid';
  const shownKit = hasDrumKit ? sticking : undefined;
  const showDial = engine && gameMode === 'practice' && showTiming;
  const companions = isScrolling && (shownKit || showDial) && (
    <Companions
      ref={companionsRef}
      zoom={sheetZoom}
      kit={
        shownKit && (
          <DrumKit
            engine={engine}
            sticking={shownKit}
            delaySeconds={delaySeconds}
            mapping={inputMapping}
          />
        )
      }
      dial={showDial && <TimingDial timing={engine.timing} />}
    />
  );

  return (
    <Layout className="h-full pointer-events-auto">
      <ScoreSummary
        isOpen={isScoreModalOpen}
        onNextSong={onNextSong}
        onRetry={onRetry}
        songData={songData}
        difficulty={difficulty}
        scoreData={scoreData}
        timing={showTiming ? timingResult : undefined}
        isTimingCalibrated={timingCalibrationMs !== 0}
      />
      <div
        // As tall as the header of the lists, whatever is in it, so that the
        // buttons on the right stay where they are.
        className="flex items-center h-18 shrink-0 px-4 gap-5"
        style={{ background: 'var(--gradient-header)' }}
      >
        <Button
          icon={<FontAwesomeIcon icon={faArrowLeft} />}
          data-testid="back-button"
          className="shrink-0"
          onClick={() => {
            cancel();
            pause();
            exit();
          }}
          size="large"
        />

        <Button
          type="primary"
          icon={
            <FontAwesomeIcon
              icon={isPlaying || isCounting ? faPause : faPlay}
            />
          }
          loading={audioLoading}
          disabled={hasFailed}
          data-testid="play-toggle"
          className="shrink-0"
          ref={playButtonRef}
          onClick={() => {
            if (isCounting) {
              cancel();

              return;
            }

            if (isPlaying) {
              pause();

              return;
            }

            play();
          }}
          shape="circle"
          size="large"
          style={{ width: 50, height: 50 }}
        />

        <div className="min-w-0 max-w-2/5">
          <div className="truncate text-text-body font-ui text-[18px]">
            {part?.name ?? songData?.name}
          </div>
          <div className="text-text-faint flex items-center gap-1 whitespace-nowrap">
            <div className="truncate">
              {part ? songData?.name : songData?.artist}
            </div>
            <div>·</div>
            <div className="capitalize">{difficulty}</div>
            {part && (
              <>
                <div>·</div>
                <div className="first-letter:uppercase">
                  {describeBars(part)}
                </div>
              </>
            )}
          </div>
        </div>

        <Playback
          timeStore={timeStore}
          disabled={!isReady}
          duration={duration}
          allowScrubbing={isDev || policy.allowScrubbing}
          onChange={(value) => {
            if (!isReady) {
              return;
            }

            seekSeconds((value / 100) * duration);
          }}
        />
        {engine && policy.scoring && showLiveScore && (
          <LiveScore score={engine.score} />
        )}
        {!part && (policy.speedControl || policy.looping) && (
          <div className="flex items-center gap-2">
            {policy.speedControl && (
              <div className="flex gap-2 items-center">
                <div className="text-text-faint">Speed:</div>

                <InputNumber
                  mode="spinner"
                  size="medium"
                  min={0.3}
                  max={2}
                  step={0.1}
                  value={playbackSpeed}
                  onChange={(newValue) => {
                    if (newValue === null) {
                      return;
                    }

                    setPlaybackSpeed(newValue);
                  }}
                  styles={{
                    input: {
                      width: '5ch',
                    },
                  }}
                />
              </div>
            )}

            {policy.speedControl && policy.looping && <Divider vertical />}

            {policy.looping && (
              <div className="flex gap-2 items-center">
                <div className="text-text-faint">Loop:</div>

                <Switch
                  size="medium"
                  data-testid="loop-toggle"
                  checked={isLooping}
                  onChange={(checked) => {
                    setIsLooping(checked);
                    clearSelection();
                  }}
                />
              </div>
            )}
          </div>
        )}
        <div className="flex items-center gap-2">
          {written &&
            trackData.length > 0 &&
            gameMode === 'practice' &&
            !part && (
              <Button
                data-testid="line-up"
                title="Make the sheet follow the recording"
                disabled={!isReady}
                onClick={() => {
                  cancel();
                  pause();
                  setLineUpStep(lineUp ? 'checking' : 'tapping');
                }}
              >
                Line up
              </Button>
            )}
          <FullScreenButton />
          <SettingsButton
            page="song-view"
            maxZoom={maxZoom}
            timing={gameMode === 'practice' ? engine?.timing : undefined}
            volumeSliders={volumeSliders}
            gameMode={gameMode}
            clickControls={
              <ClickControls
                volume={clickVolume}
                onVolumeChange={setClickVolume}
                tone={clickTone}
                onToneChange={setClickTone}
              />
            }
            masterVolumeControl={
              <AudioVolume
                name="Master"
                volume={masterVolume}
                onChange={handleMasterChange}
                canSolo={false}
                onMuteClick={handleMasterMute}
                isMuted={isMasterMuted}
              />
            }
            onExportPdf={onExportPdf}
            isExporting={isExporting}
          />
        </div>
      </div>

      {part && (
        <HardPartControls
          key={part.id}
          part={part}
          onChange={savePart}
          onRemove={() => {
            cancel();
            pause();
            navigate('/exercises');
            removePart(part.id);
          }}
          engine={engine}
          isReady={isReady}
          isActive={isPlaying || isCounting}
          isPlaying={isPlaying}
          playbackSpeed={heardSpeed}
          plays={plays}
        />
      )}
      {lineUpStep === 'checking' && lineUp && (
        <LineUpBar
          points={lineUp}
          onChange={changeLineUp}
          onTapAgain={() => {
            cancel();
            pause();
            setLineUpStep('tapping');
          }}
          onClose={() => setLineUpStep(undefined)}
        />
      )}
      {lineUpStep === 'tapping' && written && (
        <LineUpDialog
          written={written}
          measures={measures}
          trackData={trackData}
          volume={masterVolume / 100}
          calibrationMs={timingCalibrationMs}
          onClose={() => setLineUpStep(undefined)}
          onDone={(points) => {
            changeLineUp(points);
            setLineUpStep('checking');
          }}
        />
      )}
      {isPartMissing && (
        <div role="alert" className="px-4 py-2 text-text-body">
          This song&apos;s chart has changed and no longer has these bars. The
          whole song will play instead.
        </div>
      )}
      {isAddingPart && practiceRange && (
        <HardPartDialog
          title="Add to hard parts"
          okText="Add"
          initialName={`${songData?.name}, ${describeBars(practiceRange)}`}
          onClose={() => setIsAddingPart(false)}
          onSave={addPart}
        />
      )}

      <div className="relative grow flex min-h-0">
        <Content
          ref={viewportRef}
          className="grow p-6 m-0 overflow-auto flex flex-col items-center font-display text-ink"
        >
          {companions}
          <SheetBed
            ref={contentRef}
            zoom={sheetZoom}
            isScrolling={isScrolling}
            isGrid={sheetLayout === 'Grid'}
            isFilling={!!shownKit}
            isStaffCentred
            hasCompanions={!!companions}
          >
            {songData && chart && parsedMidi && (
              <SheetMusic
                engine={engine}
                layout={sheetLayout}
                isOnBed={!!shownKit}
                areHandsGuessed={!shownKit && sticking?.isGuess}
                playheadPosition={playheadPosition}
                isLooping={isLooping}
                renderData={renderData}
                practiceRange={practiceRange}
                focusIndex={focusIndex}
                onPracticeRangeChange={part ? undefined : onPracticeRangeChange}
                rangeAction={
                  songData.key && (
                    <Button
                      data-testid="add-hard-part"
                      disabled={isPartAdded}
                      onClick={() => setIsAddingPart(true)}
                    >
                      {isPartAdded ? 'In your hard parts' : 'Add to hard parts'}
                    </Button>
                  )
                }
                gameMode={gameMode}
                songData={songData}
                isDev={isDev}
                zoom={sheetZoom}
                enableColors={enableColors}
                showReference={isReferenceShown}
                vexflowContainerRef={vexflowContainerRef}
                onSelectMeasure={(measure, event) => {
                  if ((event.ctrlKey || event.metaKey) && chart) {
                    navigator.clipboard.writeText(
                      serializeMeasureToDsl(chart, measure),
                    );
                    message.success('Measure DSL copied');

                    return;
                  } else if (
                    (isDev || (policy.allowScrubbing && !isLooping)) &&
                    chart
                  ) {
                    playFromTick(measure.startTick);
                  }
                }}
              />
            )}
          </SheetBed>
        </Content>
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70 z-10 backdrop-blur-xs">
            <Spin size="large" />
          </div>
        )}
        {!isScrolling && showDial && (
          <TimingDial timing={engine.timing} isCompact />
        )}
        <CountIn count={countInBeat} beatMs={countInBeatMs} />
      </div>

      {isScrolling && enableColors && isReferenceShown && (
        <Reference className="shrink-0 self-center mb-6" measures={measures} />
      )}
    </Layout>
  );
}
