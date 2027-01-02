import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeAudioContext,
  installWebAudio,
} from '../audio-player/test-support';
import { ExercisePlayer } from './exercise-player';
import { PlayedStroke } from './types';

const LEAD = 0.05;
const stroke = (
  time: number,
  extra: Partial<PlayedStroke> = {},
): PlayedStroke => ({
  time,
  drum: 'snare',
  isAccent: false,
  isGhost: false,
  graceNotes: 0,
  ...extra,
});
// Four beats, one second apart.
const BEATS = [0, 1, 2, 3].map((time) => stroke(time));

describe('ExercisePlayer', () => {
  let audio: FakeAudioContext;
  const onEnded = vi.fn();
  const make = (strokes = BEATS) => new ExercisePlayer(strokes, 4, onEnded);
  /** When each sound that wasn't taken back is due. */
  const heard = () =>
    audio.bufferSources
      .filter(({ stopped }) => !stopped)
      .flatMap(({ starts }) => starts.map(({ at }) => at));
  const runTo = (seconds: number) => {
    while (audio.currentTime < seconds) {
      audio.currentTime = Math.min(seconds, audio.currentTime + 0.05);
      vi.advanceTimersByTime(50);
    }
  };
  const expectTimes = (times: number[]) => {
    expect(heard()).toHaveLength(times.length);
    heard().forEach((at, index) => expect(at).toBeCloseTo(times[index] + LEAD));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    onEnded.mockClear();
    audio = installWebAudio();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('with only some limbs', () => {
    const LIMBED = [
      stroke(0, { limb: 'rightHand' }),
      stroke(0, { limb: 'kick' }),
      stroke(2, { limb: 'rightHand' }),
    ];
    const onPlays = vi.fn();
    const makeLimbed = () => {
      const player = new ExercisePlayer(LIMBED, 4, onEnded, onPlays);

      player.setLoop({ start: 0, end: 4 });
      onPlays.mockClear();

      return player;
    };

    it('leaves the others out', () => {
      const player = makeLimbed();

      player.setLimbPlan({ limbs: ['rightHand'], plays: 2 });
      player.start(0);
      runTo(9);

      expectTimes([0, 2, 4, 6, 8]);
    });

    it('brings the next one in on the first beat, and says so', () => {
      const player = makeLimbed();

      player.setLimbPlan({ limbs: ['rightHand'], next: 'kick', plays: 2 });
      player.start(0);
      runTo(7.9);

      expect(onPlays.mock.calls).toEqual([[1, undefined]]);

      runTo(9);

      expect(onPlays).toHaveBeenLastCalledWith(0, 'kick');
      expectTimes([0, 2, 4, 6, 8, 8]);
      // The music itself carries on, so nothing is heard twice.
      player.setLimbPlan({ limbs: ['rightHand', 'kick'], plays: 2 });
      runTo(13);

      expectTimes([0, 2, 4, 6, 8, 8, 10, 12, 12]);
    });

    it('leaves a whole round before the next when the last is as good as over', () => {
      const player = makeLimbed();

      player.setLimbPlan({ limbs: ['rightHand'], plays: 1 });
      player.start(0);
      runTo(8);
      player.setLimbPlan({ limbs: ['rightHand'], next: 'kick', plays: 1 });
      runTo(11.9);

      expect(onPlays).toHaveBeenLastCalledWith(0, undefined);

      runTo(12.5);

      expect(onPlays).toHaveBeenLastCalledWith(0, 'kick');
    });

    it('counts from when other limbs are picked', () => {
      const player = makeLimbed();

      player.setLimbPlan({ limbs: ['kick'], plays: 2 });
      player.start(0);
      runTo(9);
      player.setLimbPlan({ limbs: ['rightHand'], next: 'kick', plays: 1 });

      expect(onPlays).toHaveBeenLastCalledWith(0, undefined);

      runTo(11.9);

      expect(onPlays).toHaveBeenLastCalledWith(0, undefined);

      runTo(12.5);

      expect(onPlays).toHaveBeenLastCalledWith(0, 'kick');
    });

    it('keeps count through a pause and a change of speed', () => {
      const player = makeLimbed();

      player.setLimbPlan({ limbs: ['rightHand'], next: 'kick', plays: 3 });
      player.start(0);
      runTo(5);
      player.stop();
      player.start(0);
      runTo(6);
      player.setPlaybackSpeed(2);
      runTo(8);

      expect(onPlays).toHaveBeenLastCalledWith(2, undefined);

      runTo(10);

      expect(onPlays).toHaveBeenLastCalledWith(0, 'kick');
    });
  });

  it('changes what it plays without losing its place', () => {
    const player = make();

    player.setLoop({ start: 0, end: 4 });
    player.start(0);
    runTo(1.5);
    player.setMusic([stroke(0), stroke(2.5, { drum: 'crash' })], 4);
    expect(player.currentTime).toBeCloseTo(1.45);
    runTo(4.5);
    expectTimes([0, 1, 2.5, 4]);
  });

  it('keeps going round when what it plays gets longer or shorter', () => {
    const player = make();

    player.setLoop({ start: 0, end: 4 });
    player.start(0);
    runTo(3);
    player.setMusic([stroke(0)], 2);
    expect(player.currentTime).toBeLessThan(0.1);
    runTo(4);
    expect(player.currentTime).toBeCloseTo(1);
    player.setMusic([stroke(0)], 8);
    runTo(7);
    expect(player.currentTime).toBeCloseTo(4);
  });

  it('plays each stroke once, in time, and then ends', () => {
    const player = make();

    player.start(0);
    runTo(3.9);
    expectTimes([0, 1, 2, 3]);
    expect(onEnded).not.toHaveBeenCalled();
    runTo(4.2);
    expect(onEnded).toHaveBeenCalledOnce();
    expect(player.isInitialised).toBe(false);
  });

  it('goes round the loop without a gap', () => {
    const player = make();

    player.setLoop({ start: 1, end: 3 });
    player.start(1);
    runTo(4.5);
    expectTimes([0, 1, 2, 3, 4]);
    expect(player.round).toBe(2);
    expect(player.currentTime).toBeCloseTo(1 + (4.5 - LEAD - 4));
    expect(onEnded).not.toHaveBeenCalled();
  });

  it('speeds up exactly as the loop comes round, up to the most allowed', () => {
    const player = make();

    player.setLoop({ start: 0, end: 4 });
    player.setSpeedRamp({ step: 1, rounds: 2, max: 2.5 });
    player.start(0);
    runTo(13.8);

    // Two rounds at 1, two at 2, and then it stays at 2.5.
    expectTimes([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.4,
      12.8, 13.2, 13.6, 14,
    ]);
    expect(player.playbackSpeed).toBe(2.5);
    // Clicks are timed from the same clock, counting on past the loop.
    expect(player.contextTimeForSongTime(9)).toBeCloseTo(8.5 + LEAD);
  });

  it('carries on at the speed it had built up to', () => {
    const player = make();

    player.setLoop({ start: 0, end: 4 });
    player.setSpeedRamp({ step: 0.5, rounds: 1, max: 3 });
    player.start(0);
    runTo(4.5);
    expect(player.playbackSpeed).toBe(1.5);
    player.pause();
    player.stop();
    expect(player.playbackSpeed).toBe(1.5);
    player.start(0);
    expect(player.round).toBe(0);
    expect(player.playbackSpeed).toBe(1.5);
  });

  it('changes speed without losing its place', () => {
    const player = make();

    player.start(0);
    runTo(1.5);

    const before = player.currentTime;

    player.setPlaybackSpeed(2);
    expect(player.currentTime).toBeCloseTo(before);
    runTo(2.2);
    // Half a second of song, and of the lead, is left at twice the speed.
    expect(heard()[2]).toBeCloseTo(1.5 + (2 - before) / 2);
  });

  it('waits for the count-in, even if something changes meanwhile', () => {
    const player = make();

    player.start(0, 2);
    runTo(1);
    player.setSpeedRamp({ step: 1, rounds: 1, max: 3 });
    expect(player.currentTime).toBe(0);
    runTo(2.5);
    expect(heard()[0]).toBeCloseTo(2);
  });

  it('puts grace notes before the beat, and softer', () => {
    const player = make([stroke(1, { graceNotes: 2 })]);

    player.start(0);
    runTo(1.2);
    expectTimes([1 - 0.07, 1 - 0.035, 1]);

    const [grace, , main] = audio.gainNodes.slice(-3);

    expect(grace.gain.value).toBeLessThan(main.gain.value);
  });
});
