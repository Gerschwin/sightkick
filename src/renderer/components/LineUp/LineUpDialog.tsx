import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Modal } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlay, faRotateLeft } from '@fortawesome/free-solid-svg-icons';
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
import { NumberField } from '../NumberField';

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

/** Plays the recording, and takes a tap on the first beat of every bar. */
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
  const [taps, setTaps] = useState<LineUpPoint[]>([]);
  const firstWithNotes = Math.max(
    0,
    measures.findIndex(({ notes }) => notes.some(({ isRest }) => !isRest)),
  );
  const [firstBar, setFirstBar] = useState(firstWithNotes);
  const barSeconds = useMemo(() => writtenBarSeconds(written), [written]);
  const isPlaying = status === 'playing';
  const lastBar = taps[taps.length - 1]?.bar;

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

    setTaps((previous) => addTap(previous, seconds, firstBar, barSeconds));
  }, [isPlaying, calibrationMs, firstBar, barSeconds]);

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

  const play = () => {
    playerRef.current?.setMasterVolume(volume);
    setTaps([]);
    setStatus('playing');
    void playerRef.current?.start(0);
  };
  const fit = fitTaps(taps, barSeconds);
  const nextBar = lastBar === undefined ? firstBar : lastBar + 1;

  return (
    <Modal
      open
      title="Line up with the recording"
      okText="Use these taps"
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
              setTaps([]);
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
            Bar {Math.min(nextBar + 1, written.barTicks.length)}
          </span>
          <span className="text-text-faint" data-testid="line-up-count">
            {taps.length === 1 ? '1 tap' : `${taps.length} taps`}
            {taps.length > 0 &&
              taps.length < MIN_TAPS &&
              `, ${MIN_TAPS - taps.length} more needed`}
          </span>
        </button>

        {status === 'failed' ? (
          <div role="alert">The recording could not be loaded.</div>
        ) : (
          <Button
            data-testid="line-up-play"
            loading={status === 'loading'}
            icon={<FontAwesomeIcon icon={isPlaying ? faRotateLeft : faPlay} />}
            onClick={play}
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
