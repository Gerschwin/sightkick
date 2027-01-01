import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installIpcMock, IpcMock } from '../test-support';
import { useLogPractice } from './useLogPractice';

let ipc: IpcMock;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  ipc = installIpcMock();
});

afterEach(() => vi.useRealTimers());

it('notes each stretch of playing, at the speed it ended on', () => {
  const { rerender, unmount } = renderHook(
    ({ isPlaying, bpm }) =>
      useLogPractice(isPlaying, { kind: 'exercise', id: 'f', name: 'F', bpm }),
    { initialProps: { isPlaying: false, bpm: 80 } },
  );

  rerender({ isPlaying: true, bpm: 80 });
  vi.advanceTimersByTime(20_000);
  rerender({ isPlaying: true, bpm: 90 });
  vi.advanceTimersByTime(10_000);
  rerender({ isPlaying: false, bpm: 90 });
  // Too short to count.
  rerender({ isPlaying: true, bpm: 90 });
  vi.advanceTimersByTime(3000);
  rerender({ isPlaying: false, bpm: 90 });
  // Leaving ends it as well.
  rerender({ isPlaying: true, bpm: 95 });
  vi.advanceTimersByTime(6000);
  unmount();

  const entry = { kind: 'exercise', id: 'f', name: 'F' };

  expect(ipc.sent.map(({ args }) => args[0])).toEqual([
    { ...entry, bpm: 90, seconds: 30 },
    { ...entry, bpm: 95, seconds: 6 },
  ]);
});
