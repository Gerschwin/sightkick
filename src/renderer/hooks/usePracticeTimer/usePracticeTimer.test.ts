import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installLocalStorage } from '../test-support';
import { usePracticeTimer } from './usePracticeTimer';

describe('usePracticeTimer', () => {
  const setup = (isOn = true) => {
    localStorage.setItem(
      'exercises.timer',
      JSON.stringify({ isOn, minutes: 1 }),
    );

    const onDone = vi.fn();
    const view = renderHook(
      ({ isPlaying }) => usePracticeTimer(isPlaying, onDone),
      { initialProps: { isPlaying: false } },
    );

    return {
      onDone,
      timer: () => view.result.current,
      setPlaying: (isPlaying: boolean) => view.rerender({ isPlaying }),
    };
  };
  const pass = (seconds: number) =>
    act(() => {
      vi.advanceTimersByTime(seconds * 1000);
    });

  beforeEach(() => {
    vi.useFakeTimers();
    installLocalStorage();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('counts only the time spent playing', () => {
    const { timer, setPlaying } = setup();

    pass(10);
    expect(timer().secondsLeft).toBe(60);

    setPlaying(true);
    pass(20);
    setPlaying(false);
    pass(10);
    expect(timer().secondsLeft).toBe(40);
  });

  it('says once when it runs out, and starts over on playing again', () => {
    const { timer, setPlaying, onDone } = setup();

    setPlaying(true);
    pass(59);
    expect(onDone).not.toHaveBeenCalled();
    pass(5);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(timer().secondsLeft).toBe(0);

    setPlaying(false);
    setPlaying(true);
    pass(10);
    expect(timer().secondsLeft).toBe(50);
  });

  it('starts over with a new length, even while playing', () => {
    const { timer, setPlaying } = setup();

    setPlaying(true);
    pass(20);
    act(() => timer().setSettings({ isOn: true, minutes: 2 }));
    pass(10);
    expect(timer().secondsLeft).toBe(110);
  });

  it('does nothing while switched off', () => {
    const { timer, setPlaying, onDone } = setup(false);

    setPlaying(true);
    pass(120);
    expect(onDone).not.toHaveBeenCalled();
    expect(timer().secondsLeft).toBe(60);
  });
});
