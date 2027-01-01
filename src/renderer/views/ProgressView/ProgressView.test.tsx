import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PracticeHistoryEntry, Progress } from '../../../types';
import App from '../../App';
import {
  installIpcMock,
  installLocalStorage,
  IpcMock,
} from '../../hooks/test-support';
import {
  bpmTicks,
  daysInARow,
  exerciseProgress,
  formatDuration,
  minuteTicks,
  practiceDays,
} from './progress';

const NOW = new Date(2027, 0, 10, 20, 0);
const at = (day: number, hour = 12) =>
  new Date(2027, 0, day, hour).toISOString();
const exercise = (
  day: number,
  bpm: number,
  seconds = 60,
  id = 'flam',
  hour = 12,
): PracticeHistoryEntry => ({
  kind: 'exercise',
  id,
  name: id,
  bpm,
  seconds,
  at: at(day, hour),
});
const song = (day: number, seconds: number): PracticeHistoryEntry => ({
  kind: 'song',
  song: 'one||',
  seconds,
  at: at(day),
});

describe('the figures', () => {
  it('adds up each day by the clock on the wall', () => {
    const days = practiceDays(
      [
        exercise(1, 80),
        exercise(9, 80, 60, 'flam', 0),
        exercise(9, 80, 30, 'flam', 23),
        song(10, 120),
      ],
      NOW,
      3,
    );

    expect(days.map(({ date }) => date.getDate())).toEqual([8, 9, 10]);
    expect(
      days.map(({ exerciseSeconds, songSeconds }) => [
        exerciseSeconds,
        songSeconds,
      ]),
    ).toEqual([
      [0, 0],
      [90, 0],
      [0, 120],
    ]);
  });

  it('counts days in a row, leaving today open', () => {
    expect(daysInARow([], NOW)).toBe(0);
    expect(daysInARow([song(8, 9), song(9, 9)], NOW)).toBe(2);
    expect(daysInARow([song(8, 9), song(9, 9), song(10, 9)], NOW)).toBe(3);
    expect(daysInARow([song(7, 9), song(8, 9)], NOW)).toBe(0);
  });

  it('takes the top speed of each day, with the latest exercise first', () => {
    const [drag, flam] = exerciseProgress([
      exercise(1, 80),
      exercise(3, 95),
      exercise(3, 90),
      exercise(4, 60, 30, 'drag'),
    ]);

    expect(drag.id).toBe('drag');
    expect(flam.seconds).toBe(180);
    expect(flam.points.map(({ date, bpm }) => [date.getDate(), bpm])).toEqual([
      [1, 80],
      [3, 95],
    ]);
  });

  it('counts hard parts as time on songs, with a speed of their own', () => {
    const history: PracticeHistoryEntry[] = [
      { kind: 'part', id: 'p', name: 'P', speed: 70, seconds: 60, at: at(9) },
      { kind: 'part', id: 'p', name: 'P', speed: 85, seconds: 60, at: at(10) },
    ];

    expect(exerciseProgress(history)).toMatchObject([
      { unit: '%', seconds: 120, points: [{ bpm: 70 }, { bpm: 85 }] },
    ]);
    expect(
      practiceDays(history, NOW, 2).map(({ songSeconds }) => songSeconds),
    ).toEqual([60, 60]);
  });

  it('writes times and axes in round numbers', () => {
    expect([0, 20, 60, 3540, 3600, 3900, 7200].map(formatDuration)).toEqual([
      '0 min',
      'Under 1 min',
      '1 min',
      '59 min',
      '1 h',
      '1 h 5 min',
      '2 h',
    ]);
    expect(minuteTicks(0.2)).toEqual([0, 5]);
    expect(minuteTicks(18)).toEqual([0, 5, 10, 15, 20]);
    expect(minuteTicks(95)).toEqual([0, 30, 60, 90, 120]);
    expect(bpmTicks([80])).toEqual([80, 85, 90]);
    expect(bpmTicks([72, 118])).toEqual([60, 80, 100, 120]);
  });
});

describe('the progress page', () => {
  let ipc: IpcMock;
  const open = async (progress: Progress | { error: string }) => {
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('section-progress'));
    });
    await act(async () => ipc.emit('load-progress', progress));
  };
  const tiles = () =>
    screen.getAllByTestId('progress-tile').map((tile) => tile.textContent);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    installLocalStorage();
    ipc = installIpcMock();

    return () => vi.useRealTimers();
  });

  it('shows what was practised, how fast, and the songs', async () => {
    localStorage.setItem(
      'exercises.records',
      JSON.stringify({ flam: { bestBpm: 95 }, shuffle: { bestBpm: 110 } }),
    );
    await open({
      history: [
        exercise(9, 80, 600),
        song(10, 300),
        exercise(10, 95, 600),
        exercise(10, 60, 60, 'single-drag-tap'),
      ],
      songs: [
        {
          key: 'one||',
          name: 'One',
          artist: 'Band',
          scores: { expert: { hitNotes: 9, totalNotes: 10, falseHits: 0 } },
        },
      ],
    });

    expect(tiles()).toEqual([
      'Practice in the last 7 days26 min',
      'Days in a row2',
      'Exercises practised3',
      'Songs completed1',
    ]);
    expect(screen.getAllByTestId('practice-day')).toHaveLength(30);
    expect(screen.getByTestId('completed-song')).toHaveTextContent('90%');

    // The latest first, and its proper name rather than the one in the record.
    expect(screen.getByRole('img', { name: /BPM/ })).toHaveAccessibleName(
      /^Single drag tap: .*60 BPM$/,
    );
    fireEvent.click(screen.getByTestId('progress-flam'));
    expect(screen.getAllByTestId('speed-point')).toHaveLength(2);
    // One from before days were kept has a speed but no chart.
    fireEvent.click(screen.getByTestId('progress-shuffle'));
    expect(screen.queryByTestId('speed-point')).toBeNull();
    expect(screen.getByTestId('progress-shuffle')).toHaveTextContent('110');
  });

  it('says what to do when there is nothing yet, or it goes wrong', async () => {
    await open({ history: [], songs: [] });
    expect(screen.getByText(/Play something/)).toBeInTheDocument();
    expect(screen.getByText(/Practise an exercise/)).toBeInTheDocument();
    expect(screen.getByText(/Play a song to the end/)).toBeInTheDocument();
  });

  it('says so when it cannot be read', async () => {
    await open({ error: 'gone' });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
