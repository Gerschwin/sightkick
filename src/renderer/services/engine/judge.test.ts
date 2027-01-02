import { InputMapping } from '../../../types';
import { describe, expect, it, vi } from 'vitest';
import { Measure, Note, ParsedChart } from '../../../chart-parser/types';
import { InputEvent } from '../../input/types';
import { Judge } from './judge';
import { JudgeContext, JudgeHitHandler } from './types';

const CHART = {
  resolution: 480,
  tempos: [{ tick: 0, beatsPerMinute: 120, msTime: 0 }],
} as unknown as ParsedChart;

function note(
  keys: string[],
  tick: number,
  marks: {
    isRest?: boolean;
    accents?: string[];
    ghosts?: string[];
    graceNotes?: string[][];
  } = {},
): Note {
  return {
    notes: keys,
    tick,
    isRest: marks.isRest ?? false,
    accents: marks.accents,
    ghosts: marks.ghosts,
    graceNotes: marks.graceNotes,
  } as unknown as Note;
}

function measure(
  notes: Note[],
  bounds: { startTick: number; endTick: number } = {
    startTick: 0,
    endTick: Number.MAX_SAFE_INTEGER,
  },
): Measure {
  return { notes, ...bounds } as unknown as Measure;
}

function hit(controlId: string, value = 100): InputEvent {
  return { controlId, value };
}

function setup(
  overrides: Partial<JudgeContext> = {},
  options: { tick?: number; enabled?: boolean } = {},
) {
  const onHit = vi.fn<JudgeHitHandler>();
  const engine = new Judge();

  engine.setContext({
    chart: CHART,
    measures: [],
    mapping: { snare: ['midi:38'] },
    ...overrides,
  });
  engine.setEnabled(options.enabled ?? true);
  engine.setTick(options.tick ?? 0);
  engine.onHit(onHit);

  return { engine, onHit };
}

describe('Judge', () => {
  it('can keep the hit window the same in real time at any speed', () => {
    const register = (speed?: number) => {
      // 80 ms early at normal speed.
      const { engine, onHit } = setup(
        { measures: [measure([note(['c/5'], 480)])] },
        { tick: 403 },
      );

      if (speed) {
        engine.setPlaybackSpeed(speed);
      }

      engine.handleInput(hit('midi:38'));

      return onHit.mock.calls.length;
    };

    expect(register()).toBe(1);
    // Played at half speed, that is 160 ms early.
    expect(register(0.5)).toBe(0);
    expect(register(2)).toBe(1);
  });

  it('registers a correct hit and notifies onHit with the matched position', () => {
    const { engine, onHit } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.isHit(480, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(0);
    expect(onHit).toHaveBeenCalledWith({ measureIdx: 0, noteIdx: 0 }, ['c/5']);
  });

  it('registers a hit using the remapped control after a remap', () => {
    const measures = [measure([note(['c/5'], 480)])];
    const { engine } = setup(
      { measures, mapping: { snare: ['midi:38'] } },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:40'));
    expect(engine.hitCount).toBe(0);

    engine.setContext({
      chart: CHART,
      measures,
      mapping: { snare: ['midi:40'] },
    });
    engine.handleInput(hit('midi:40'));
    expect(engine.isHit(480, 'c/5')).toBe(true);

    engine.handleInput(hit('midi:38'));
    expect(engine.hitCount).toBe(1);
    expect(engine.falseHitCount).toBe(0);
  });

  it.each(['midi:49', 'midi:57'])(
    'counts a crash from either crash pad (%s)',
    (pad) => {
      const { engine } = setup(
        {
          measures: [measure([note(['a/5/x2'], 480)])],
          mapping: { crash: ['midi:49'], crash2: ['midi:57'] },
        },
        { tick: 480 },
      );

      engine.handleInput(hit(pad));

      expect(engine.hitCount).toBe(1);
      expect(engine.falseHitCount).toBe(0);
    },
  );

  it('ignores input with zero value', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38', 0));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(0);
  });

  it('ignores unmapped controls without counting them as misses', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:99'));

    expect(engine.falseHitCount).toBe(0);
    expect(engine.hitCount).toBe(0);
  });

  it('counts a miss when no note is near the playhead', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 5000)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(1);
  });

  it('counts a miss when the nearby note belongs to a different drum', () => {
    const { engine } = setup(
      {
        measures: [measure([note(['f/4'], 480)])],
        mapping: { snare: ['midi:38'], kick: ['midi:36'] },
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.falseHitCount).toBe(1);
    expect(engine.hitCount).toBe(0);
  });

  it('counts a repeat hit on the same note as a miss', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));
    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(1);
    expect(engine.falseHitCount).toBe(1);
  });

  it('counts every simultaneous wrong hit at the same tick', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 5000)], { startTick: 0, endTick: 10000 }),
        ],
        mapping: {
          crash: ['midi:49'],
          ride: ['midi:51'],
          tom1: ['midi:50'],
        },
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:49'));
    engine.handleInput(hit('midi:51'));
    engine.handleInput(hit('midi:50'));

    expect(engine.falseHitCount).toBe(3);
  });

  it('never wipes false hits on backward setTick, regardless of magnitude', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 5000)], { startTick: 0, endTick: 10000 }),
        ],
        mapping: { crash: ['midi:49'] },
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:49'));
    expect(engine.falseHitCount).toBe(1);

    engine.setTick(1);
    engine.setTick(490);
    engine.handleInput(hit('midi:49'));

    expect(engine.falseHitCount).toBe(2);
  });

  it('drops only false hits ahead of a genuine rewind, keeping earlier ones', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 5000)], { startTick: 0, endTick: 10000 }),
        ],
        mapping: { crash: ['midi:49'] },
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:49'));
    engine.setTick(2000);
    engine.handleInput(hit('midi:49'));
    expect(engine.falseHitCount).toBe(2);

    engine.rewindTo(1000);

    expect(engine.falseHitCount).toBe(1);
  });

  it('keeps a recorded hit through backward setTick, regardless of magnitude', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));
    expect(engine.isHit(480, 'c/5')).toBe(true);

    engine.setTick(1);

    expect(engine.isHit(480, 'c/5')).toBe(true);
    expect(engine.hitCount).toBe(1);
  });

  it('does nothing while the current tick is undefined', () => {
    const { engine } = setup({ measures: [measure([note(['c/5'], 480)])] });

    engine.setTick(undefined);
    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(0);
  });

  it('clears hits ahead of the playhead when rewinding', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));
    expect(engine.isHit(480, 'c/5')).toBe(true);

    engine.rewindTo(100);

    expect(engine.isHit(480, 'c/5')).toBe(false);
    expect(engine.falseHitCount).toBe(0);
  });

  it('preserves hit state when the same chart re-renders', () => {
    const measures = [measure([note(['c/5'], 480)])];
    const { engine } = setup({ measures }, { tick: 480 });

    engine.handleInput(hit('midi:38'));
    expect(engine.hitCount).toBe(1);

    engine.setContext({
      chart: CHART,
      measures: [measure([note(['c/5'], 480)])],
      mapping: { snare: ['midi:38'] },
    });

    expect(engine.hitCount).toBe(1);
    expect(engine.isHit(480, 'c/5')).toBe(true);
  });

  it('clears all hit state when the chart changes', () => {
    const measures = [measure([note(['c/5'], 480)])];
    const { engine } = setup({ measures }, { tick: 480 });

    engine.handleInput(hit('midi:38'));
    expect(engine.hitCount).toBe(1);

    const nextChart = {
      resolution: 480,
      tempos: [{ tick: 0, beatsPerMinute: 120, msTime: 0 }],
    } as unknown as ParsedChart;

    engine.setContext({
      chart: nextChart,
      measures,
      mapping: { snare: ['midi:38'] },
    });

    expect(engine.hitCount).toBe(0);
  });

  it('picks the closest matching note among several', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 530), note(['c/5'], 490)])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.isHit(490, 'c/5')).toBe(true);
    expect(engine.isHit(530, 'c/5')).toBe(false);
  });

  it('skips rest notes when matching', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 480, { isRest: true }), note(['f/4'], 9000)], {
            startTick: 0,
            endTick: 10000,
          }),
        ],
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(1);
  });

  it('ignores hits when not enabled', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480, enabled: false },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(0);
  });

  it('resumes registering hits after enabled transitions to true', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480)])] },
      { tick: 480, enabled: false },
    );

    engine.handleInput(hit('midi:38'));
    expect(engine.hitCount).toBe(0);

    engine.setEnabled(true);
    engine.handleInput(hit('midi:38'));

    expect(engine.isHit(480, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(0);
  });

  it('rejects a soft hit on an accented note as a miss', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480, { accents: ['c/5'] })])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38', 80));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(1);
  });

  it('accepts a hard hit on an accented note', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480, { accents: ['c/5'] })])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38', 110));

    expect(engine.isHit(480, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(0);
  });

  it('rejects a loud hit on a ghost note as a miss', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480, { ghosts: ['c/5'] })])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38', 80));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(1);
  });

  it('accepts a soft hit on a ghost note', () => {
    const { engine } = setup(
      { measures: [measure([note(['c/5'], 480, { ghosts: ['c/5'] })])] },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38', 30));

    expect(engine.isHit(480, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(0);
  });

  it('does not count a false hit inside a fully silent measure', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 480, { isRest: true })], {
            startTick: 0,
            endTick: 1920,
          }),
        ],
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(0);
  });

  it('still counts a false hit in a measure that contains notes', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 5000)], { startTick: 0, endTick: 10000 }),
        ],
      },
      { tick: 480 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.falseHitCount).toBe(1);
  });

  it('does not count a false hit past the last measure', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 480)], { startTick: 0, endTick: 1920 }),
        ],
      },
      { tick: 5000 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.hitCount).toBe(0);
    expect(engine.falseHitCount).toBe(0);
  });

  it('still registers a late hit on the final note past the last measure', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 1900)], { startTick: 0, endTick: 1920 }),
        ],
      },
      { tick: 1950 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.isHit(1900, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(0);
  });

  it('counts a false hit played alongside a correct early hit into a silent measure', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 1000, { isRest: true })], {
            startTick: 0,
            endTick: 1920,
          }),
          measure([note(['c/5'], 1950)], { startTick: 1920, endTick: 3840 }),
        ],
        mapping: { snare: ['midi:38'], tom1: ['midi:48'] },
      },
      { tick: 1900 },
    );

    engine.handleInput(hit('midi:38'));
    engine.handleInput(hit('midi:48'));

    expect(engine.isHit(1950, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(1);
  });

  it('registers an early hit on a note in the next measure from a silent measure', () => {
    const { engine } = setup(
      {
        measures: [
          measure([note(['c/5'], 1000, { isRest: true })], {
            startTick: 0,
            endTick: 1920,
          }),
          measure([note(['c/5'], 1950)], { startTick: 1920, endTick: 3840 }),
        ],
      },
      { tick: 1900 },
    );

    engine.handleInput(hit('midi:38'));

    expect(engine.isHit(1950, 'c/5')).toBe(true);
    expect(engine.falseHitCount).toBe(0);
  });

  it('stops notifying a removed hit listener', () => {
    const onHit = vi.fn<JudgeHitHandler>();
    const engine = new Judge();

    engine.setContext({
      chart: CHART,
      measures: [measure([note(['c/5'], 480)])],
      mapping: { snare: ['midi:38'] },
    });
    engine.setEnabled(true);
    engine.setTick(480);

    const unsubscribe = engine.onHit(onHit);

    unsubscribe();
    engine.handleInput(hit('midi:38'));

    expect(onHit).not.toHaveBeenCalled();
    expect(engine.isHit(480, 'c/5')).toBe(true);
  });

  describe('loop region', () => {
    it('ignores notes outside the active loop region and scores early seam hits against the loop start across wrap', () => {
      const onHit = vi.fn<JudgeHitHandler>();
      const { engine } = setup(
        {
          measures: [
            measure([note(['c/5'], 0)], { startTick: 0, endTick: 1920 }),
            measure([note(['c/5'], 1920), note(['f/4'], 3360)], {
              startTick: 1920,
              endTick: 3840,
            }),
            measure([note(['c/5'], 3840)], { startTick: 3840, endTick: 5760 }),
          ],
        },
        { tick: 1920 },
      );

      engine.onHit(onHit);
      engine.setLoopRegion({ startTick: 1920, endTick: 3840 });

      engine.handleInput(hit('midi:38'));
      expect(engine.isHit(1920, 'c/5')).toBe(true);
      expect(onHit).toHaveBeenLastCalledWith({ measureIdx: 1, noteIdx: 0 }, [
        'c/5',
      ]);

      engine.setTick(3800);
      expect(engine.isHit(1920, 'c/5')).toBe(false);

      engine.handleInput(hit('midi:38'));
      expect(engine.isHit(3840, 'c/5')).toBe(false);
      expect(engine.isHit(0, 'c/5')).toBe(false);
      expect(engine.isHit(1920, 'c/5')).toBe(true);

      engine.setTick(1920);
      expect(engine.isHit(1920, 'c/5')).toBe(true);
    });
  });

  describe('flams and drags', () => {
    // 96 ticks are a tenth of a second, which is as far off as a hit can be.
    const SNARE = ['c/5'];
    const flam = { graceNotes: [SNARE] };
    const drag = { graceNotes: [SNARE, SNARE] };
    const play = (notes: Note[], hits: [tick: number, value?: number][]) => {
      const { engine } = setup({
        measures: [measure(notes, { startTick: 0, endTick: 1920 })],
      });

      hits.forEach(([tick, value]) => {
        engine.setTick(tick);
        engine.handleInput(hit('midi:38', value));
      });

      return [engine.hitCount, engine.falseHitCount];
    };

    it('can have their quiet strokes played', () => {
      expect(play([note(SNARE, 480, flam)], [[450], [482]])).toEqual([1, 0]);
      expect(
        play(
          [note(SNARE, 480, { ...flam, accents: SNARE })],
          [
            [450, 40],
            [482, 110],
          ],
        ),
      ).toEqual([1, 0]);
      expect(
        play(
          [note(SNARE, 360), note(SNARE, 480, drag)],
          [[360], [390], [440], [480]],
        ),
      ).toEqual([2, 0]);
    });

    it('tell how hard each stroke was, and whether that was right', () => {
      const { engine } = setup({
        measures: [
          measure(
            [
              note(SNARE, 0, { accents: SNARE }),
              note(SNARE, 480, { ghosts: SNARE }),
              note(SNARE, 960),
              note(SNARE, 1440, flam),
            ],
            { startTick: 0, endTick: 1920 },
          ),
        ],
      });
      const strikes: unknown[] = [];

      engine.onStrike(({ noteIdx }, { value, counts, isExtra }) =>
        strikes.push([noteIdx, value, counts, isExtra]),
      );
      (
        [
          [0, 60],
          [10, 110],
          [480, 100],
          [960, 80],
          [970, 20],
          [1420, 30],
          [1440, 90],
        ] as const
      ).forEach(([tick, value]) => {
        engine.setTick(tick);
        engine.handleInput(hit('midi:38', value));
      });

      expect(strikes).toEqual([
        [0, 60, false, false],
        [0, 110, true, false],
        [1, 100, false, false],
        // The second hit on the third note was a slip.
        [2, 80, true, false],
        [3, 30, true, false],
        [3, 90, true, true],
      ]);
    });

    it('have no more than they should', () => {
      expect(play([note(SNARE, 480, flam)], [[440], [460], [480]])).toEqual([
        1, 1,
      ]);
      expect(play([note(SNARE, 480)], [[450], [482]])).toEqual([1, 1]);
    });

    it('are forgiven again the next time round, even across the join', () => {
      const { engine } = setup({
        measures: [
          measure([note(SNARE, 0, drag), note(SNARE, 1800)], {
            startTick: 0,
            endTick: 1920,
          }),
        ],
      });
      const onPass = vi.fn();

      engine.setLoopRegion({ startTick: 0, endTick: 1920 });
      engine.onPass(onPass);
      engine.rewindTo(0);

      for (let round = 0; round < 2; round += 1) {
        [0, 1800, 1810, 1880].forEach((tick) => {
          engine.setTick(tick);
          engine.handleInput(hit('midi:38'));
        });
      }

      engine.setTick(5);
      expect(onPass.mock.calls.flat()).toEqual([
        { hitNotes: 2, totalNotes: 2, falseHits: 0 },
        { hitNotes: 2, totalNotes: 2, falseHits: 0 },
      ]);
    });
  });

  describe('loops', () => {
    const REGION = { startTick: 1920, endTick: 3840 };
    const loop = () => {
      const { engine } = setup({
        measures: [
          measure([note(['c/5'], 0)], { startTick: 0, endTick: 1920 }),
          measure([note(['c/5'], 1920), note(['c/5', 'f/4'], 2880)], REGION),
        ],
        mapping: { snare: ['midi:38'], kick: ['midi:36'] },
      });
      const onPass = vi.fn();

      engine.setLoopRegion(REGION);
      engine.onPass(onPass);

      const playAt = (tick: number, ...controls: string[]) => {
        engine.setTick(tick);
        controls.forEach((control) => engine.handleInput(hit(control)));
      };

      return { engine, onPass, playAt };
    };

    it('are each scored by themselves as they come round', () => {
      const { engine, onPass, playAt } = loop();

      engine.rewindTo(1920);
      playAt(1920, 'midi:38');
      playAt(2400, 'midi:36');
      playAt(2880, 'midi:38', 'midi:36');
      // A little early for the next time round, which is where it belongs.
      playAt(3800, 'midi:38');
      playAt(2880, 'midi:38');
      playAt(1930);

      expect(onPass.mock.calls.flat()).toEqual([
        { hitNotes: 3, totalNotes: 3, falseHits: 1 },
        { hitNotes: 2, totalNotes: 3, falseHits: 0 },
      ]);
    });

    it('only count from start to end at one speed', () => {
      const { engine, onPass, playAt } = loop();

      engine.rewindTo(2880);
      playAt(3000);
      playAt(1950);
      expect(onPass).not.toHaveBeenCalled();

      playAt(3000);
      engine.spoilPass();
      playAt(1950);
      expect(onPass).not.toHaveBeenCalled();

      playAt(3000);
      playAt(1950);
      expect(onPass).toHaveBeenCalledTimes(1);
    });
  });

  describe('cross-sticks', () => {
    const play = (mapping: InputMapping, key: string, control: string) => {
      const { engine } = setup({
        mapping,
        measures: [measure([note([key], 0)])],
      });

      engine.handleInput(hit(control));

      return [engine.hitCount, engine.falseHitCount];
    };
    const snare = ['midi:38'];
    const withRim = { snare, snarerim: ['midi:40'] };

    it('can be hit anywhere on the snare until the rim is set up', () => {
      expect(play({ snare }, 'c/5/ci', 'midi:38')).toEqual([1, 0]);
    });

    it('have to be hit on the rim once it is', () => {
      expect(play(withRim, 'c/5/ci', 'midi:38')).toEqual([0, 1]);
      expect(play(withRim, 'c/5/ci', 'midi:40')).toEqual([1, 0]);
    });

    it('leave rim shots to count as any other snare', () => {
      expect(play(withRim, 'c/5', 'midi:40')).toEqual([1, 0]);
      expect(play(withRim, 'c/5', 'midi:38')).toEqual([1, 0]);
    });
  });

  describe('pieces without a pad', () => {
    const COWBELL = 'e/5/tu';
    const mapping = { snare: ['midi:38'], tom1: ['midi:48'] };

    it("don't count towards the score", () => {
      const { engine } = setup({
        mapping,
        measures: [measure([note([COWBELL], 0), note(['c/5', COWBELL], 480)])],
      });

      expect(engine.scoreBefore().totalNotes).toBe(1);
    });

    it("aren't hit by the tom that is written in the same place", () => {
      const { engine, onHit } = setup({
        mapping,
        measures: [measure([note([COWBELL], 0), note(['c/5'], 4800)])],
      });

      engine.handleInput(hit('midi:48'));

      expect(onHit).not.toHaveBeenCalled();
    });

    it('count once a pad stands in, which still plays its own drum', () => {
      const { engine, onHit } = setup({
        mapping: { ...mapping, cowbell: ['midi:48'] },
        measures: [
          measure([
            note([COWBELL], 0),
            note(['c/5'], 960),
            note(['e/5'], 1440),
          ]),
        ],
      });

      expect(engine.scoreBefore().totalNotes).toBe(3);

      engine.handleInput(hit('midi:48'));
      engine.setTick(1440);
      engine.handleInput(hit('midi:48'));

      expect(onHit).toHaveBeenCalledTimes(2);
      expect(engine.falseHitCount).toBe(0);
    });

    it("don't make their own pad wrong in songs without them", () => {
      const { engine } = setup({
        mapping: { ...mapping, cowbell: ['midi:56'] },
        measures: [measure([note(['c/5'], 0)])],
      });

      engine.handleInput(hit('midi:56'));

      expect(engine.falseHitCount).toBe(0);
    });

    it('let the hi-hat be opened and closed between notes for the foot', () => {
      const { engine, onHit } = setup({
        mapping: { ...mapping, hatfoot: ['midi:44'] },
        measures: [measure([note(['d/4/x2'], 0), note(['c/5'], 960)])],
      });

      engine.handleInput(hit('midi:44'));
      expect(onHit).toHaveBeenCalledTimes(1);

      engine.setTick(960);
      engine.handleInput(hit('midi:44'));
      expect(engine.falseHitCount).toBe(0);
    });

    it('can be played on any pad in a bar of nothing else', () => {
      const { engine } = setup({
        mapping,
        measures: [measure([note([COWBELL], 0)])],
      });

      engine.handleInput(hit('midi:48'));

      expect(engine.falseHitCount).toBe(0);
    });
  });

  it.each([
    ['c/5/ci', 'snare', 'c/5'],
    ['f/5/d', 'ride', 'f/5'],
    ['b/5/x2', 'crash', 'b/5'],
    ['b/5/x2', 'crash2', 'b/5'],
  ])('plays %s on the %s pad', (key, element, prefix) => {
    const { engine, onHit } = setup({
      mapping: { [element]: ['midi:1'] },
      measures: [measure([note([key], 0)])],
    });

    engine.handleInput(hit('midi:1'));

    expect(onHit).toHaveBeenCalledWith(expect.anything(), [prefix]);
  });
});
