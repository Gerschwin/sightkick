import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Modal, Progress } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { minBy } from 'es-toolkit';
import {
  faPlay,
  faRotateLeft,
  faWandMagicSparkles,
} from '@fortawesome/free-solid-svg-icons';
import {
  countBars,
  MIN_BEATS_TO_COUNT,
  MIN_TAPS_TO_COUNT,
} from '../../../chart-parser/count-bars';
import {
  addTap,
  fitTaps,
  MIN_TAPS,
  writtenBarSeconds,
} from '../../../chart-parser/line-up';
import { Measure, WrittenMusic } from '../../../chart-parser/types';
import { LineUpPoint } from '../../../types';
import { inputBus } from '../../input';
import {
  AudioPlayer,
  createDefaultPlayer,
  TrackConfig,
} from '../../services/audio-player';
import { findBeats } from '../../services/beat-finder';
import { NumberField } from '../NumberField';

// Enough to get back into the song before the bar that needs tapping.
const BARS_OF_RUN_UP = 2;

interface Props {
  written: WrittenMusic;
  measures: Measure[];
  /** The same each time, as the recording is loaded again for a new one. */
  trackData: TrackConfig[];
  volume: number;
  /** How late the player's hits are registered. */
  calibrationMs: number;
  onDone: (points: LineUpPoint[]) => void;
  onClose: () => void;
}

/**
 * Plays the recording, and takes a tap on the first beat of every bar. With the
 * beats found, only a couple of bars have to be tapped.
 */
export function LineUpDialog({
  written,
  measures,
  trackData,
  volume,
  calibrationMs,
  onDone,
  onClose,
}: Props) {
  const playerRef = useRef<AudioPlayer | undefined>(undefined);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'playing' | 'failed'
  >('loading');
  // The ones from before playing again further on, which stay as they are.
  const [keptTaps, setKeptTaps] = useState<LineUpPoint[]>([]);
  const [newTaps, setNewTaps] = useState<LineUpPoint[]>([]);
  const [finding, setFinding] = useState<AbortController>();
  const [progress, setProgress] = useState(0);
  const [beats, setBeats] = useState<number[]>();
  const [hasFindingFailed, setHasFindingFailed] = useState(false);
  const firstWithNotes = Math.max(
    0,
    measures.findIndex(({ notes }) => notes.some(({ isRest }) => !isRest)),
  );
  const [firstBar, setFirstBar] = useState(firstWithNotes);
  const barSeconds = useMemo(() => writtenBarSeconds(written), [written]);
  const isPlaying = status === 'playing';
  const taps = useMemo(() => {
    const first = newTaps[0]?.bar ?? Infinity;
    const last = newTaps[newTaps.length - 1]?.bar ?? -Infinity;

    return [
      ...keptTaps.filter(({ bar }) => bar < first),
      ...newTaps,
      ...keptTaps.filter(({ bar }) => bar > last && bar > first),
    ];
  }, [keptTaps, newTaps]);
  const counted = useMemo(
    () => beats && countBars(beats, taps, written),
    [beats, taps, written],
  );
  const fit = useMemo(
    () => fitTaps(counted?.bars ?? taps, barSeconds),
    [counted, taps, barSeconds],
  );
  const unsureBar = counted?.unsure[0];
  const lastBar = newTaps[newTaps.length - 1]?.bar;

  useEffect(() => {
    const player = createDefaultPlayer(
      trackData,
      () => setStatus('ready'),
      () => 0,
    );
    let isGone = false;

    player.ready
      .then(() => {
        if (!isGone) {
          playerRef.current = player;
          setStatus('ready');
        }
      })
      .catch(() => {
        if (!isGone) {
          setStatus('failed');
        }
      });

    return () => {
      isGone = true;
      playerRef.current = undefined;
      player.stop();
      player.destroy();
    };
  }, [trackData]);

  const tap = useCallback(() => {
    const player = playerRef.current;

    if (!player?.isInitialised || !isPlaying) {
      return;
    }

    const seconds = player.currentTime - calibrationMs / 1000;
    // Further on, the beats say which bar it is by now.
    const startBar =
      keptTaps.length > 0 && counted
        ? minBy(counted.bars, (point) => Math.abs(point.seconds - seconds))!.bar
        : firstBar;

    setNewTaps((previous) => addTap(previous, seconds, startBar, barSeconds));
  }, [isPlaying, calibrationMs, firstBar, barSeconds, keptTaps, counted]);

  // Pads are only for tapping while this is open, and not for the song behind.
  useEffect(
    () =>
      inputBus.capture(({ controlId, value }) => {
        if (value > 0 && !controlId.startsWith('keyboard:')) {
          tap();
        }
      }),
    [tap],
  );

  useEffect(() => {
    if (!isPlaying) {
      return undefined;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space') {
        return;
      }

      // It would press whichever button was clicked last.
      event.preventDefault();
      event.stopPropagation();

      if (event.type === 'keydown' && !event.repeat) {
        tap();
      }
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);

    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
    };
  }, [isPlaying, tap]);

  useEffect(() => () => finding?.abort(), [finding]);

  const startFinding = () => {
    const controller = new AbortController();

    setProgress(0);
    setHasFindingFailed(false);
    setFinding(controller);
    findBeats(trackData, setProgress, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) {
          setBeats(found);
          setFinding(undefined);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHasFindingFailed(true);
          setFinding(undefined);
        }
      });
  };
  const play = (from: number, kept: LineUpPoint[]) => {
    playerRef.current?.setMasterVolume(volume);
    setKeptTaps(kept);
    setNewTaps([]);
    setStatus('playing');
    void playerRef.current?.start(from);
  };
  const runUpTo = (bar: number) => {
    const from = counted?.bars.filter(
      (point) => point.bar <= bar - BARS_OF_RUN_UP,
    );

    play(Math.max(0, from?.[from.length - 1]?.seconds ?? 0), taps);
  };
  const nextBar =
    lastBar === undefined
      ? keptTaps.length > 0
        ? undefined
        : firstBar
      : lastBar + 1;
  const tapsNeeded =
    (beats || finding ? MIN_TAPS_TO_COUNT : MIN_TAPS) - taps.length;

  return (
    <Modal
      open
      title="Line up with the recording"
      okText={counted ? 'Use these beats' : 'Use these taps'}
      okButtonProps={{ disabled: !fit }}
      onOk={() => fit && onDone(fit.points)}
      onCancel={onClose}
      mask={{ closable: false }}
    >
      <div className="flex flex-col gap-4">
        <div>
          Play the recording, and hit any pad or press Space on the first beat
          of every bar. Missing one is fine. Go on to the end if the band speeds
          up and slows down.
        </div>

        <div
          className="rounded-xl border border-divider p-3 flex flex-col gap-2"
          data-testid="line-up-finder"
        >
          {finding && (
            <>
              <div>
                Finding the beats. You can tap the first two bars meanwhile.
              </div>
              <Progress
                percent={Math.round(progress * 100)}
                aria-label="Finding the beats"
              />
            </>
          )}
          {!finding && !beats && (
            <>
              <div>
                {hasFindingFailed
                  ? 'The beats could not be found. You can still tap every bar.'
                  : 'Or tap just the first two bars, and have the beats found for you. It takes about a minute.'}
              </div>
              <Button
                data-testid="line-up-find"
                icon={<FontAwesomeIcon icon={faWandMagicSparkles} />}
                onClick={startFinding}
              >
                {hasFindingFailed ? 'Try again' : 'Find the beats'}
              </Button>
            </>
          )}
          {beats && !counted && (
            <div>
              {beats.length < MIN_BEATS_TO_COUNT
                ? 'There are no clear beats in this recording. You can still tap every bar.'
                : 'Beats found. Play the recording, and tap the first two bars.'}
            </div>
          )}
          {counted && unsureBar === undefined && (
            <div>
              The beats are clear to the end. Use them, and check with the
              click.
            </div>
          )}
          {counted && unsureBar !== undefined && (
            <>
              <div>
                The beats get unclear around bar {unsureBar + 1}. Play from
                there, and tap each bar until this says that they are clear.
              </div>
              <Button
                data-testid="line-up-run-up"
                icon={<FontAwesomeIcon icon={faPlay} />}
                onClick={() => runUpTo(unsureBar)}
              >
                Play from just before bar {unsureBar + 1}
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div>Start tapping at bar</div>
          <NumberField
            name="First bar to tap"
            testId="line-up-first-bar"
            min={1}
            max={Math.max(1, written.barTicks.length - MIN_TAPS)}
            step={1}
            value={firstBar + 1}
            onChange={(bar) => {
              setFirstBar(bar - 1);
              setKeptTaps([]);
              setNewTaps([]);
            }}
          />
          {firstBar === firstWithNotes && (
            <div className="text-text-faint">where the drums come in</div>
          )}
        </div>

        <button
          type="button"
          data-testid="line-up-tap"
          disabled={!isPlaying}
          onPointerDown={tap}
          className="h-40 rounded-xl border border-divider bg-surface-raised flex flex-col items-center justify-center gap-1 cursor-pointer disabled:cursor-default"
        >
          <span className="text-text-faint">
            {isPlaying ? 'Next tap' : 'First tap'}
          </span>
          <span className="text-5xl font-ui" data-testid="line-up-next">
            {nextBar === undefined
              ? 'Any bar'
              : `Bar ${Math.min(nextBar + 1, written.barTicks.length)}`}
          </span>
          <span className="text-text-faint" data-testid="line-up-count">
            {taps.length === 1 ? '1 tap' : `${taps.length} taps`}
            {taps.length > 0 && tapsNeeded > 0 && `, ${tapsNeeded} more needed`}
          </span>
        </button>

        {status === 'failed' ? (
          <div role="alert">The recording could not be loaded.</div>
        ) : (
          <Button
            data-testid="line-up-play"
            loading={status === 'loading'}
            icon={<FontAwesomeIcon icon={isPlaying ? faRotateLeft : faPlay} />}
            onClick={() => play(0, [])}
          >
            {isPlaying || taps.length > 0
              ? 'Start again from the beginning'
              : 'Play the recording'}
          </Button>
        )}
      </div>
    </Modal>
  );
}
