import { describe, expect, it } from 'vitest';
import { GameRenderer } from '../renderer/services/engine/game-renderer';
import { gridCells, gridRows, HandAt, renderGrid } from './grid';
import { Measure, Note, ParsedChart } from './types';

const BEAT = 480;
const HIHAT = 'g/5/x2';
const SNARE = 'c/5';
const KICK = 'f/4';

function note(beat: number, keys: string[], extra: Partial<Note> = {}): Note {
  return {
    notes: keys,
    duration: '8',
    dots: 0,
    isRest: false,
    tick: Math.round(beat * BEAT),
    ...extra,
  };
}

function bar(notes: Note[], overrides: Partial<Measure> = {}): Measure {
  return {
    timeSig: [4, 4],
    sigChange: false,
    hasClef: false,
    isCompound: false,
    startTick: 0,
    endTick: BEAT * 4,
    notes,
    tuplets: [],
    ...overrides,
  };
}

const labels = (measure: Measure) =>
  gridCells(measure)
    .map(({ label }) => label || '-')
    .join(' ');

function draw(
  measures: Measure[],
  handAt: HandAt = () => undefined,
  showCounts = true,
) {
  const container = document.createElement('div');

  return {
    container,
    renderData: renderGrid(container, measures, {
      enableColors: true,
      showCounts,
      handAt,
    }),
    boxes: () =>
      [...container.querySelectorAll('.grid-box')].map(
        (box) => `${box.getAttribute('data-element')}:${box.textContent}`,
      ),
  };
}

describe('gridCells', () => {
  it('splits beats into four, or as many as their notes need', () => {
    const measure = bar([
      note(0, [KICK]),
      note(0.75, [KICK]),
      note(1, [SNARE]),
      note(1 + 1 / 3, [SNARE]),
      note(1 + 2 / 3, [SNARE]),
      note(2.125, [SNARE]),
      note(3 + 1 / 6, [SNARE]),
    ]);

    expect(labels(measure)).toBe(
      '1 e & a 2 trip let 3 - e - & - a - 4 trip let & trip let',
    );
  });

  it('ignores rests, and keeps four where nothing fits', () => {
    expect(
      labels(
        bar([note(0.125, ['b/4'], { isRest: true }), note(1.021, [SNARE])]),
      ),
    ).toBe('1 e & a 2 e & a 3 e & a 4 e & a');
  });

  it('counts compound time in dotted beats, like the staff', () => {
    const compound = (notes: Parameters<typeof bar>[0]) =>
      labels(
        bar(notes, { timeSig: [6, 8], isCompound: true, endTick: BEAT * 3 }),
      );

    expect(compound([note(0, [KICK])])).toBe(
      '1 & trip & let & 2 & trip & let &',
    );
    expect(compound([note(0.375, [KICK]), note(1.5, [SNARE])])).toBe(
      '1 e & a 2 & trip & let &',
    );
  });
});

describe('renderGrid', () => {
  it('has a row for each drum used, with the kick at the bottom', () => {
    expect(
      gridRows([bar([note(0, [KICK, HIHAT])]), bar([note(0, [SNARE])])]),
    ).toEqual(['hihat', 'snare', 'kick']);
  });

  it('puts the hand in each box, and K for the kick', () => {
    const { boxes } = draw(
      [
        bar([
          note(0, [HIHAT, KICK]),
          note(1, [HIHAT, SNARE]),
          note(2, [SNARE]),
        ]),
      ],
      (tick, element) =>
        tick === BEAT * 2
          ? undefined
          : ({ hihat: 'right', snare: 'left' } as const)[
              element as 'hihat' | 'snare'
            ],
    );

    expect(boxes()).toEqual([
      'hihat:R',
      'kick:K',
      'hihat:R',
      'snare:L',
      'snare:',
    ]);
  });

  it('moves at a steady speed from bar to bar', () => {
    const { renderData } = draw([
      bar([note(0, [KICK])]),
      bar([note(4, [KICK]), note(5.125, [SNARE])], {
        startTick: BEAT * 4,
        endTick: BEAT * 7,
        timeSig: [3, 4],
      }),
    ]);
    const anchors = renderData.flatMap(({ strip }) => strip?.anchors ?? []);
    const speeds = anchors
      .slice(1)
      .map(({ tick, x }, i) => (x - anchors[i].x) / (tick - anchors[i].tick));

    expect(anchors[anchors.length - 1].tick).toBe(BEAT * 7);
    speeds.forEach((speed) => expect(speed).toBeCloseTo(speeds[0]));
  });

  it('leaves the counts out when they are off', () => {
    const { container, renderData } = draw([bar([])], undefined, false);

    expect(renderData[0].counts).toBeUndefined();
    expect(container.querySelector('.grid-count')).toBeNull();
  });

  it('marks hits, misses and the count as the song plays', () => {
    const { container, renderData } = draw([
      bar([note(0, [HIHAT, KICK]), note(1, [SNARE]), note(2, [SNARE])]),
    ]);
    const renderer = new GameRenderer(
      (tick, prefix) => tick === 0 && prefix === 'g/5',
    );

    renderer.setContext({
      chart: {
        resolution: BEAT,
        tempos: [{ tick: 0, beatsPerMinute: 120, msTime: 0 }],
      } as unknown as ParsedChart,
      renderData,
    });
    renderer.render(0.5, BEAT);

    const marks = [...container.querySelectorAll('.grid-box')].map((box) =>
      ['hit', 'missed', 'active'].filter((mark) =>
        box.classList.contains(`vf-note-${mark}`),
      ),
    );

    expect(marks).toEqual([['hit'], ['missed'], ['active'], []]);
    expect(container.querySelector('.vf-count-active')?.textContent).toBe('2');
  });
});

describe('extra pieces', () => {
  const measures = [
    bar([
      note(0, ['d/4/x2', 'e/5/tu', KICK]),
      note(1, ['c/6/x2', 'e/5']),
      note(2, ['c/6/cx', 'b/4/tu']),
    ]),
  ];

  it('have a row each in songs that use them', () => {
    expect(gridRows(measures)).toEqual([
      'china',
      'splash',
      'cowbell',
      'tom1',
      'tambourine',
      'kick',
      'hatfoot',
    ]);
  });

  it('are drawn apart from what is written in the same place', () => {
    const { container } = draw(measures);

    expect(container.querySelectorAll('.vf-note-cowbell')).toHaveLength(1);
    expect(container.querySelectorAll('.vf-note-tom1')).toHaveLength(1);
    expect(container.querySelector('.vf-note-hatfoot')).toHaveTextContent('F');
  });
});

it('draws a cross-stick apart from a snare', () => {
  const { container } = draw([bar([note(0, [SNARE]), note(1, ['c/5/ci'])])]);

  expect(
    [...container.querySelectorAll('.grid-box')].map((box) =>
      box.classList.contains('grid-box-rim'),
    ),
  ).toEqual([false, true]);
});
