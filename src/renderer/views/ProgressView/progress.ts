import { range } from 'es-toolkit';
import { PracticeHistoryEntry } from '../../../types';

export interface PracticeDay {
  date: Date;
  exerciseSeconds: number;
  songSeconds: number;
}

export interface SpeedPoint {
  date: Date;
  bpm: number;
}

export interface ExerciseProgress {
  id: string;
  name: string;
  /** Parts of songs go by a percentage of the song's speed. */
  unit: 'BPM' | '%';
  seconds: number;
  /** The top speed of each day it was practised, oldest first. */
  points: SpeedPoint[];
}

/** By the clock on the wall, so that late evenings count as the same day. */
const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysBefore = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() - days);
const keyOf = (date: Date) => startOfDay(date).getTime();
const secondsOf = (entry: PracticeHistoryEntry) =>
  entry.kind === 'result' ? 0 : entry.seconds;

/** Every one of the last `count` days, with or without any practice. */
export function practiceDays(
  history: PracticeHistoryEntry[],
  now: Date,
  count: number,
): PracticeDay[] {
  const days = new Map<number, PracticeDay>(
    range(count).map((index) => {
      const date = daysBefore(now, count - 1 - index);

      return [
        keyOf(date),
        { date, exerciseSeconds: 0, songSeconds: 0 },
      ] as const;
    }),
  );

  history.forEach((entry) => {
    const day = days.get(keyOf(new Date(entry.at)));

    if (day && entry.kind === 'exercise') {
      day.exerciseSeconds += entry.seconds;
    } else if (day) {
      day.songSeconds += secondsOf(entry);
    }
  });

  return [...days.values()];
}

/** Today doesn't break it, as there is still time. */
export function daysInARow(history: PracticeHistoryEntry[], now: Date): number {
  const practised = new Set(
    history
      .filter((entry) => secondsOf(entry) > 0)
      .map(({ at }) => keyOf(new Date(at))),
  );
  const isOn = (days: number) => practised.has(keyOf(daysBefore(now, days)));
  const first = isOn(0) ? 0 : 1;
  let days = first;

  while (isOn(days)) {
    days += 1;
  }

  return days - first;
}

export const withUnit = (speed: number, unit: ExerciseProgress['unit']) =>
  unit === '%' ? `${speed}%` : `${speed} BPM`;

/** Exercises and hard parts. The ones practised last come first. */
export function exerciseProgress(
  history: PracticeHistoryEntry[],
): ExerciseProgress[] {
  const exercises = new Map<string, ExerciseProgress>();

  history.forEach((entry) => {
    if (entry.kind !== 'exercise' && entry.kind !== 'part') {
      return;
    }

    const { id, name, seconds } = entry;
    const bpm = entry.kind === 'part' ? entry.speed : entry.bpm;
    const date = startOfDay(new Date(entry.at));
    const previous = exercises.get(id);
    const points = previous?.points ?? [];
    const last = points[points.length - 1];

    // Taken out first, so that it goes in again at the end.
    exercises.delete(id);
    exercises.set(id, {
      id,
      name,
      unit: entry.kind === 'part' ? '%' : 'BPM',
      seconds: (previous?.seconds ?? 0) + seconds,
      points:
        last && last.date.getTime() === date.getTime()
          ? [...points.slice(0, -1), { date, bpm: Math.max(last.bpm, bpm) }]
          : [...points, { date, bpm }],
    });
  });

  return [...exercises.values()].reverse();
}

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);

  if (minutes < 1) {
    return seconds > 0 ? 'Under 1 min' : '0 min';
  }

  const hours = Math.floor(minutes / 60);

  return [
    hours > 0 ? `${hours} h` : '',
    minutes % 60 > 0 ? `${minutes % 60} min` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const STEPS = [5, 10, 15, 30, 60, 120, 240, 480];
const MAX_LINES = 4;

/** Round numbers of minutes up to at least `minutes`, from 0. */
export function minuteTicks(minutes: number): number[] {
  const step =
    STEPS.find((item) => item * MAX_LINES >= minutes) ??
    STEPS[STEPS.length - 1];

  return range(Math.max(1, Math.ceil(minutes / step)) + 1).map(
    (index) => index * step,
  );
}

/** Round speeds with every one of `bpms` between the first and last. */
export function bpmTicks(bpms: number[]): number[] {
  const low = Math.min(...bpms);
  const high = Math.max(...bpms);
  const step =
    [5, 10, 20, 50].find((item) => item * (MAX_LINES - 1) >= high - low) ?? 100;
  const from = Math.floor(low / step) * step;
  const to = Math.max(Math.ceil(high / step) * step, from + step * 2);

  return range(from, to + step, step);
}
