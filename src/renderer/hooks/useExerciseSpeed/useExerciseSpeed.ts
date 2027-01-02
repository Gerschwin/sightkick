import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clamp } from 'es-toolkit';
import { SpeedRamp } from '../../services/audio-player';
import { Engine } from '../../services/engine';
import { usePersisted } from '../usePersisted';
import { ExerciseRecord, useExerciseRecords } from './exercise-records';

export const MIN_BPM = 30;

export const MAX_BPM = 260;

const ROUND_BARS = 4;
const DEFAULT_TARGET_RISE = 40;

/** What has a speed to practise at, which for a song is a percentage. */
export interface Paced {
  id: string;
  /** Its own speed. */
  bpm: number;
  bars: { length: number };
  targetBpm?: number;
  maxBpm?: number;
}

export interface SpeedBuilder {
  isOn: boolean;
  stepBpm: number;
  rounds: number;
}

/** How many times an exercise is played in a round, as some are shorter. */
export function playsPerRound({ bars }: Paced): number {
  return Math.max(1, Math.round(ROUND_BARS / bars.length));
}

/** The speed of an exercise, chosen by hand and raised by the speed builder. */
export function useExerciseSpeed(exercise: Paced) {
  const [records, setRecords] = useExerciseRecords();
  const record = records[exercise.id] as ExerciseRecord | undefined;
  const [bpm, setBpm] = useState(record?.bpm ?? exercise.bpm);
  const bpmRef = useRef(bpm);
  const [builder, setBuilder] = usePersisted<SpeedBuilder>(
    'exercises.speedBuilder',
    { isOn: false, stepBpm: 5, rounds: 2 },
  );
  const targetBpm =
    record?.targetBpm ??
    exercise.targetBpm ??
    exercise.bpm + DEFAULT_TARGET_RISE;
  const { isOn, stepBpm, rounds } = builder;
  const ramp = useMemo<SpeedRamp | undefined>(
    () =>
      isOn
        ? {
            step: stepBpm / exercise.bpm,
            rounds: rounds * playsPerRound(exercise),
            max: targetBpm / exercise.bpm,
          }
        : undefined,
    [isOn, stepBpm, rounds, targetBpm, exercise],
  );
  const updateRecord = useCallback(
    (update: (previous: ExerciseRecord) => ExerciseRecord) =>
      setRecords((previous) => ({
        ...previous,
        [exercise.id]: update(previous[exercise.id] ?? {}),
      })),
    [setRecords, exercise.id],
  );
  const showBpm = useCallback((next: number) => {
    bpmRef.current = next;
    setBpm(next);
  }, []);

  return {
    bpm,
    bpmRef,
    showBpm,
    builder,
    setBuilder,
    targetBpm,
    bestBpm: record?.bestBpm,
    isCompleted: record?.isCompleted ?? false,
    ramp,
    updateRecord,
  };
}

interface FollowSpeedParams {
  exercise: Paced;
  speed: ReturnType<typeof useExerciseSpeed>;
  engine: Engine | undefined;
  isPlaying: boolean;
  playbackSpeed: number;
  round: number;
  /** False while only some of it is played, which is no speed to remember. */
  isWhole?: boolean;
}

/** Keeps the engine and the speed on show together while it plays. */
export function useFollowSpeed({
  exercise,
  speed: { bpmRef, showBpm, ramp, updateRecord },
  engine,
  isPlaying,
  playbackSpeed,
  round,
  isWhole = true,
}: FollowSpeedParams) {
  const playedRound = useRef(round);

  useEffect(() => {
    // There is time to get faster once it is all there.
    engine?.setSpeedRamp(isWhole ? ramp : undefined);
  }, [engine, ramp, isWhole]);

  useEffect(() => {
    const isNew = round !== playedRound.current;

    playedRound.current = round;

    if (!isPlaying || round === 0 || !isWhole || !isNew) {
      return;
    }

    const completed = bpmRef.current;

    updateRecord((record) => ({
      ...record,
      bestBpm: Math.max(record.bestBpm ?? 0, completed),
    }));
    showBpm(Math.round(playbackSpeed * exercise.bpm));
  }, [
    isPlaying,
    round,
    isWhole,
    playbackSpeed,
    exercise,
    bpmRef,
    showBpm,
    updateRecord,
  ]);

  return useCallback(
    (next: number) => {
      const bpm = clamp(Math.round(next), MIN_BPM, exercise.maxBpm ?? MAX_BPM);

      if (bpm === bpmRef.current) {
        return;
      }

      showBpm(bpm);
      updateRecord((record) => ({ ...record, bpm }));
      engine?.setPlaybackSpeed(bpm / exercise.bpm);
    },
    [bpmRef, showBpm, updateRecord, engine, exercise],
  );
}
