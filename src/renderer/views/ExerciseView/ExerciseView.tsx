import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Button, Layout } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar as faStarOutline } from '@fortawesome/free-regular-svg-icons';
import {
  faArrowLeft,
  faCopy,
  faPause,
  faPlay,
  faStar,
} from '@fortawesome/free-solid-svg-icons';
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { Hand } from '../../../chart-parser/sticking';
import {
  BAR_TICKS,
  Exercise,
  findExercise,
  lockedBehind,
  movesAroundKit,
  swapHands,
  toExercise,
} from '../../../exercises';
import { AudioVolume } from '../../components/AudioVolume';
import { ClickControls } from '../../components/ClickControls';
import { CountIn } from '../../components/CountIn';
import { DrumKit } from '../../components/DrumKit';
import { Companions, SheetBed } from '../../components/PracticeStage';
import { FullScreenButton } from '../../components/FullScreenButton';
import { HandComparison, HitStrengthBars } from '../../components/HitStrength';
import { SettingsButton } from '../../components/SettingsButton';
import { SheetMusic } from '../../components/SheetMusic';
import {
  PLAYHEAD_LEFT,
  STILL_GRID_MARGIN,
  STILL_MARGIN,
} from '../../components/SheetMusic/constants';
import { Tooltip } from '../../components/Tooltip';
import { TimingDial } from '../../components/TimingDial';
import { useInput } from '../../context/InputContext';
import { useSongViewSettings } from '../../context/SongViewSettingsContext';
import { useEngine } from '../../hooks/useEngine';
import {
  playsPerRound,
  useExerciseRecords,
  useExerciseSpeed,
  useFollowSpeed,
} from '../../hooks/useExerciseSpeed';
import { useFavouriteExercises } from '../../hooks/useFavouriteExercises';
import { useFitZoom } from '../../hooks/useFitZoom';
import { useInputControls } from '../../hooks/useInputControls';
import { useLogPractice } from '../../hooks/useLogPractice';
import { useMuteToggle } from '../../hooks/useMuteToggle';
import { useOwnExercises } from '../../hooks/useOwnExercises';
import { usePersisted } from '../../hooks/usePersisted';
import { usePracticeSession } from '../../hooks/usePracticeSession';
import { usePracticeTimer } from '../../hooks/usePracticeTimer';
import { useSheetMusic } from '../../hooks/useSheetMusic';
import { useSpaceToPlay } from '../../hooks/useSpaceToPlay';
import { MODE_POLICIES } from '../../modes';
import { TrackConfig } from '../../services/audio-player';
import { DRUM_SOUNDS_TRACK } from '../../services/exercise-player';
import { isScrollingLayout, PracticeRange } from '../../types';
import { LimbControls } from './LimbControls';
import { RudimentProgress } from './RudimentProgress';
import { SpeedControls } from './SpeedControls';
import { StartingHand } from './StartingHand';
import { TimerControls } from './TimerControls';
import { useExerciseMusic } from './useExerciseMusic';
import { useLimbs } from './useLimbs';

// The player makes its own sound, but the engine waits for something to play.
const TRACKS: TrackConfig[] = [{ name: DRUM_SOUNDS_TRACK, urls: [] }];
// Exercises have a speed in beats per minute instead.
const POLICY = { ...MODE_POLICIES.practice, speedControl: false };
const BPM_STEP = 5;
// As many as fit across the window without having to scroll.
const STILL_BARS = 2;
const ignore = () => {};

export function ExerciseView() {
  const { exerciseId } = useParams();
  const { own } = useOwnExercises();
  const exercise = useMemo(() => {
    const mine = own.find(({ id }) => id === exerciseId);

    return mine ? toExercise(mine) : findExercise(exerciseId);
  }, [own, exerciseId]);

  return exercise ? (
    <UnlockedExercise key={exercise.id} exercise={exercise} />
  ) : (
    <Navigate to="/exercises" replace />
  );
}

/** Looks afresh for each one, as the one before may have just unlocked it. */
function UnlockedExercise({ exercise }: { exercise: Exercise }) {
  const [records] = useExerciseRecords();

  return lockedBehind(exercise.id, records) ? (
    <Navigate to="/exercises" replace />
  ) : (
    <ExercisePractice exercise={exercise} />
  );
}

function ExercisePractice({ exercise }: { exercise: Exercise }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { favourites, toggle: toggleFavourite } = useFavouriteExercises();
  const isFavourite = favourites.includes(exercise.id);
  const starLabel = isFavourite
    ? 'Remove from favourites'
    : 'Add to favourites';
  const { inputMapping, controlMapping, kitControlIds } = useInput();
  const {
    sheetLayout,
    playheadPosition,
    staffOffsetMs,
    playheadStyle,
    enableColors,
    showCounts,
    showTiming,
    showHitStrength,
    timingCalibrationMs,
    countIn,
    showDrumKit,
    showReference,
    zoom,
    stemDirection,
  } = useSongViewSettings();
  const isScrolling = isScrollingLayout(sheetLayout);
  const { isOwn = false } = exercise;
  // The player can list their own anywhere, so what they are is in the notes.
  const isRudiment = isOwn
    ? !movesAroundKit(exercise)
    : exercise.group === 'Rudiments';
  // A rudiment is the same over and over, so there is nothing to scroll to.
  const isStill =
    isScrolling &&
    (isOwn
      ? exercise.bars.length <= STILL_BARS
      : exercise.group.startsWith('Rudiments'));
  // A page is for reading ahead, which takes the room a kit would. On a single
  // drum the kit says nothing that the letters under the notes don't.
  const hasDrumKit = showDrumKit && isScrolling && movesAroundKit(exercise);
  const [startingHand, setStartingHand] = usePersisted<Hand>(
    'exercises.startingHand',
    'right',
  );
  const written = useMemo(
    () =>
      isRudiment && startingHand === 'left' ? swapHands(exercise) : exercise,
    [exercise, isRudiment, startingHand],
  );
  const barCount = exercise.bars.length;
  const speed = useExerciseSpeed(exercise);
  const { bpmRef } = speed;
  const initialSpeed = useCallback(
    () => bpmRef.current / exercise.bpm,
    [bpmRef, exercise],
  );
  const limbs = useLimbs(exercise);
  const { fileData, extras, strokes, createPlayer } = useExerciseMusic(
    exercise,
    written,
    isScrolling,
    initialSpeed,
    limbs,
  );
  const { chart, parsedMidi, renderData, sticking, vexflowContainerRef } =
    useSheetMusic({
      fileData,
      format: 'chart',
      fiveLaneDrums: false,
      proDrums: true,
      songId: exercise.id,
      difficulty: 'expert',
      showBarNumbers: false,
      enableColors,
      // The chart has one tempo, whatever speed it is played at.
      showTempo: false,
      stemDirection,
      showCounts,
      layout: sheetLayout,
      needsSticking: hasDrumKit,
      extras,
      barCount: isStill ? barCount : undefined,
      hasStrengthRow: showHitStrength,
    });
  const measures = useMemo(
    () => renderData.map(({ measure }) => measure),
    [renderData],
  );
  const {
    engine,
    isReady,
    isPlaying,
    isCounting,
    isEnded,
    countInBeat,
    countInBeatMs,
    playbackSpeed,
    round: plays,
    play,
    pause,
    cancel,
    setStemVolume,
    setMasterVolume: setEngineMasterVolume,
  } = useEngine({
    trackData: TRACKS,
    chart,
    measures,
    renderData,
    delaySeconds: 0,
    minDurationSeconds: 0,
    countInEnabled: countIn,
    finishAfterLastNote: false,
    player: POLICY.player,
    createPlayer,
    hasSteadyHitWindow: true,
    playheadStyle: POLICY.playheadOverride ?? playheadStyle,
    mapping: inputMapping,
    onEnded: ignore,
  });
  const { onLoop } = limbs;

  useEffect(() => engine?.onLoop(onLoop), [engine, onLoop]);

  const round = Math.floor(plays / playsPerRound(exercise));
  const timer = usePracticeTimer(isPlaying, pause);

  useLogPractice(isPlaying, {
    kind: 'exercise',
    id: exercise.id,
    name: exercise.name,
    bpm: speed.bpm,
  });

  const changeBpm = useFollowSpeed({
    exercise,
    speed,
    engine,
    isPlaying,
    playbackSpeed,
    round,
    isWhole: limbs.isWhole,
  });
  // Without the bars drawn only to show what comes round next.
  const ownBars = useMemo(
    () => renderData.slice(0, barCount),
    [renderData, barCount],
  );
  const exit = () =>
    navigate('/exercises', {
      state: { exerciseId: exercise.id, listedIn: state?.listedIn },
    });
  const {
    controlHandlers,
    focusIndex,
    practiceRange,
    isLooping,
    onPracticeRangeChange,
  } = usePracticeSession({
    engine,
    policy: POLICY,
    chart,
    renderData: ownBars,
    delaySeconds: 0,
    isEnded,
    onExit: exit,
  });
  const selectRange = useCallback(
    (range?: PracticeRange) => {
      if (range && range.start >= barCount) {
        return;
      }

      onPracticeRangeChange(
        range && { ...range, end: Math.min(range.end, barCount - 1) },
      );
    },
    [onPracticeRangeChange, barCount],
  );

  useInputControls(
    controlMapping,
    {
      ...controlHandlers,
      faster: () => changeBpm(speed.bpm + BPM_STEP),
      slower: () => changeBpm(speed.bpm - BPM_STEP),
    },
    isReady,
    isPlaying || isCounting ? kitControlIds : undefined,
  );

  // Songs are heard without a click, but an exercise has nothing else.
  const [clickVolume, setClickVolume] = usePersisted(
    'exercises.clickVolume',
    70,
  );
  const [clickTone, setClickTone] = usePersisted('settings.clickTone', 50);
  const [hasDrumSounds, setHasDrumSounds] = usePersisted(
    'exercises.drumSounds',
    false,
  );
  const [masterVolume, setMasterVolume] = usePersisted(
    'settings.masterVolume',
    100,
  );
  const masterMute = useMuteToggle(masterVolume, setMasterVolume, 100);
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

  useEffect(() => {
    engine?.setClickSettings(clickVolume / 100, clickTone / 100);
  }, [engine, clickVolume, clickTone]);

  useEffect(() => {
    if (isReady) {
      setStemVolume(DRUM_SOUNDS_TRACK, hasDrumSounds ? 1 : 0);
      setEngineMasterVolume(masterVolume / 100);
    }
  }, [
    isReady,
    setStemVolume,
    hasDrumSounds,
    setEngineMasterVolume,
    masterVolume,
  ]);

  // The same notes would be down to the other hand.
  useEffect(() => engine?.strength.clear(), [engine, startingHand]);

  const stillWidth = useMemo(() => {
    const last = renderData[renderData.length - 1];

    return isStill && last
      ? last.stave.getX() +
          last.stave.getWidth() +
          (sheetLayout === 'Grid' ? STILL_GRID_MARGIN : STILL_MARGIN) +
          STILL_MARGIN
      : undefined;
  }, [isStill, renderData, sheetLayout]);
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
    stillWidth,
  });
  const shownKit = hasDrumKit ? sticking : undefined;
  const strength = showHitStrength ? engine?.strength : undefined;
  const shownTiming = showTiming ? engine?.timing : undefined;
  const companions = isScrolling && (shownKit || shownTiming) && (
    <Companions
      ref={companionsRef}
      zoom={sheetZoom}
      kit={
        shownKit && (
          <DrumKit
            engine={engine}
            sticking={shownKit}
            delaySeconds={0}
            mapping={inputMapping}
          />
        )
      }
      dial={shownTiming && <TimingDial timing={shownTiming} />}
    />
  );

  return (
    <Layout className="h-screen">
      <div
        // As tall as the header of the lists, whatever is in it, so that the
        // buttons on the right stay where they are.
        className="flex items-center h-18 shrink-0 px-4 gap-5"
        style={{ background: 'var(--gradient-header)' }}
      >
        <Button
          icon={<FontAwesomeIcon icon={faArrowLeft} />}
          aria-label="Back to practice"
          data-testid="back-button"
          onClick={exit}
          size="large"
        />
        <Button
          type="primary"
          icon={
            <FontAwesomeIcon
              icon={isPlaying || isCounting ? faPause : faPlay}
            />
          }
          aria-label={isPlaying || isCounting ? 'Pause' : 'Play'}
          data-testid="play-toggle"
          ref={playButtonRef}
          onClick={() => {
            if (isCounting) {
              cancel();
            } else if (isPlaying) {
              pause();
            } else {
              play();
            }
          }}
          shape="circle"
          size="large"
          style={{ width: 50, height: 50 }}
        />
        <div className="grow min-w-0">
          <div className="text-text-body font-ui text-[18px]">
            {exercise.name}
          </div>
          <div className="text-text-faint truncate">{exercise.description}</div>
        </div>
        <div className="flex items-center gap-2">
          {exercise.group !== 'My exercises' && (
            <Tooltip title={starLabel} placement="bottom">
              <Button
                size="large"
                icon={
                  <FontAwesomeIcon
                    icon={isFavourite ? faStar : faStarOutline}
                  />
                }
                aria-label={starLabel}
                aria-pressed={isFavourite}
                data-testid="favourite-toggle"
                className={isFavourite ? 'text-accent-bright!' : undefined}
                onClick={(event) => {
                  // Otherwise a drum mapped to Space or Enter would press it again.
                  event.currentTarget.blur();
                  toggleFavourite(exercise.id);
                }}
              />
            </Tooltip>
          )}
          {isOwn ? (
            <Button
              size="large"
              data-testid="edit-exercise"
              onClick={() => navigate(`/exercises/${exercise.id}/edit`)}
            >
              Edit
            </Button>
          ) : (
            <Tooltip title="Make a copy to change" placement="bottom">
              <Button
                size="large"
                icon={<FontAwesomeIcon icon={faCopy} />}
                aria-label="Make a copy to change"
                data-testid="copy-exercise"
                onClick={() =>
                  navigate('/exercises/new', { state: { copyOf: exercise.id } })
                }
              />
            </Tooltip>
          )}
          <FullScreenButton />
          <SettingsButton
            page="song-view"
            maxZoom={maxZoom}
            timing={engine?.timing}
            gameMode="practice"
            hasHitStrength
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
                onChange={masterMute.handleChange}
                canSolo={false}
                onMuteClick={masterMute.toggleMute}
                isMuted={masterMute.isMuted}
              />
            }
          />
        </div>
      </div>

      <SpeedControls
        bpm={speed.bpm}
        onBpmChange={changeBpm}
        bestBpm={speed.bestBpm}
        builder={speed.builder}
        onBuilderChange={speed.setBuilder}
        targetBpm={speed.targetBpm}
        onTargetBpmChange={(targetBpm) =>
          speed.updateRecord((record) => ({ ...record, targetBpm }))
        }
        isPlaying={isPlaying}
        round={round}
        hasDrumSounds={hasDrumSounds}
        onDrumSoundsChange={setHasDrumSounds}
        end={
          exercise.level && (
            <RudimentProgress
              rudiment={exercise}
              isCompleted={speed.isCompleted}
              onComplete={() =>
                speed.updateRecord((record) => ({
                  ...record,
                  isCompleted: true,
                }))
              }
              engine={engine}
              isWhole={practiceRange === undefined}
            />
          )
        }
      >
        {isRudiment && (
          <StartingHand hand={startingHand} onChange={setStartingHand} />
        )}
        {limbs.all.length > 0 && (
          <LimbControls limbs={limbs} isPlaying={isPlaying} />
        )}
        <TimerControls
          settings={timer.settings}
          onChange={timer.setSettings}
          secondsLeft={timer.secondsLeft}
        />
      </SpeedControls>

      <div className="relative grow flex min-h-0">
        <Layout.Content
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
            hasCompanions={!!companions}
          >
            {chart && parsedMidi && (
              <SheetMusic
                engine={engine}
                layout={sheetLayout}
                isOnBed={!!shownKit}
                isStill={isStill}
                playheadPosition={playheadPosition}
                isLooping={isLooping}
                renderData={renderData}
                practiceRange={practiceRange}
                focusIndex={focusIndex}
                onPracticeRangeChange={selectRange}
                gameMode="practice"
                songData={exercise}
                isDev={false}
                zoom={sheetZoom}
                overlay={
                  strength && (
                    <HitStrengthBars
                      strength={strength}
                      renderData={renderData}
                      enableColors={enableColors}
                      loopTicks={barCount * BAR_TICKS}
                    />
                  )
                }
                enableColors={enableColors}
                showReference={showReference && !shownKit}
                vexflowContainerRef={vexflowContainerRef}
                onSelectMeasure={ignore}
              />
            )}
          </SheetBed>
        </Layout.Content>
        {!isScrolling && shownTiming && (
          <TimingDial timing={shownTiming} isCompact />
        )}
        {strength && !isPlaying && !isCounting && (
          <HandComparison
            strength={strength}
            strokes={strokes}
            isBesideDial={isScrolling}
          />
        )}
        <CountIn count={countInBeat} beatMs={countInBeatMs} />
      </div>
    </Layout>
  );
}
