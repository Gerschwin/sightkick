import { beforeAll, describe, expect, it } from 'vitest';
import { renderMusic } from './renderer';
import { ChartParser } from './parser';
import { Measure, Note, RenderData, StaffRenderData } from './types';

const RESOLUTION = 192;
const BAR = RESOLUTION * 4;
const COLORS = { note: '#000000', stave: '#888888' };

beforeAll(() => {
  (
    globalThis.SVGElement.prototype as unknown as { getBBox: () => DOMRect }
  ).getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 }) as DOMRect;
});

function bar(
  index: number,
  notesPerBar: number,
  duration: string,
  overrides: Partial<Measure> = {},
): Measure {
  const startTick = index * BAR;

  return {
    timeSig: [4, 4],
    sigChange: index === 0,
    hasClef: index === 0,
    isCompound: false,
    startTick,
    endTick: startTick + BAR,
    notes: Array.from(
      { length: notesPerBar },
      (_, i): Note => ({
        notes: ['c/5'],
        duration,
        dots: 0,
        isRest: false,
        tick: startTick + (i * BAR) / notesPerBar,
      }),
    ),
    tuplets: [],
    ...overrides,
  };
}

function render(measures: Measure[], showCounts = false) {
  const container = document.createElement('div');

  document.body.appendChild(container);

  const renderData = renderMusic(
    container,
    { measures } as ChartParser,
    COLORS,
    false,
    true,
    false,
    -1,
    showCounts,
    'Scrolling',
  );

  return { container, renderData };
}

function pixelsPerTick(renderData: RenderData[]): number[] {
  const anchors = renderData.flatMap(({ strip }) => strip?.anchors ?? []);

  return anchors
    .slice(1)
    .map(
      (anchor, i) =>
        (anchor.x - anchors[i].x) / (anchor.tick - anchors[i].tick),
    );
}

function headCentres({ renderedNotes }: StaffRenderData): number[] {
  return renderedNotes.map(
    ({ note }) => (note.getNoteHeadBeginX() + note.getNoteHeadEndX()) / 2,
  );
}

describe('scrolling layout', () => {
  it('puts every measure end to end on one row', () => {
    const { container, renderData } = render([
      bar(0, 4, 'q'),
      bar(1, 8, '8'),
      bar(2, 4, 'q'),
    ]);

    expect(container.children).toHaveLength(3);
    expect(renderData.every(({ yOffset }) => yOffset === 0)).toBe(true);

    renderData.slice(1).forEach(({ stave }, i) => {
      const previous = renderData[i].stave;

      expect(stave.getX()).toBeCloseTo(previous.getX() + previous.getWidth());
    });
  });

  it('scrolls at one speed through quiet and busy bars, and over barlines', () => {
    const { renderData } = render([
      bar(0, 1, 'w'),
      bar(1, 16, '16'),
      bar(2, 4, 'q'),
      bar(3, 8, '8'),
    ]);
    const speeds = pixelsPerTick(renderData);

    speeds.forEach((speed) => expect(speed).toBeCloseTo(speeds[0], 5));
  });

  it('centres each notehead on the position the row scrolls to', () => {
    const { renderData } = render([bar(0, 4, 'q'), bar(1, 16, '16')]);

    renderData.forEach((data, index) => {
      const anchors = data.strip!.anchors.slice(0, data.renderedNotes.length);

      headCentres(data).forEach((centre, i) =>
        expect(centre, `bar ${index} note ${i}`).toBeCloseTo(anchors[i].x, 0),
      );
    });
  });

  it('widens only the bars too busy for the shared spacing', () => {
    const measures = Array.from({ length: 20 }, (_, i) =>
      i === 10 ? bar(i, 32, '32') : bar(i, 4, 'q'),
    );
    const { renderData } = render(measures);
    const widths = renderData.map(({ stave }) => stave.getWidth());

    expect(widths[10]).toBeGreaterThan(widths[9]);
    expect(widths[11]).toBeCloseTo(widths[9]);

    const centres = headCentres(renderData[10]);

    centres
      .slice(1)
      .forEach((centre, i) => expect(centre - centres[i]).toBeGreaterThan(12));
  });

  it('leaves room for a time signature between two bars', () => {
    const plain = render([bar(0, 4, 'q'), bar(1, 4, 'q')]).renderData;
    const changed = render([
      bar(0, 4, 'q'),
      bar(1, 4, 'q', { sigChange: true }),
    ]).renderData;

    expect(changed[1].stave.getWidth()).toBeGreaterThan(
      plain[1].stave.getWidth(),
    );
  });

  it('puts counts exactly under their notes', () => {
    const { container, renderData } = render([bar(0, 16, '16')], true);
    const counts = Array.from(container.querySelectorAll('.vf-count')).map(
      (el) => Number(el.getAttribute('x')),
    );

    expect(counts).toHaveLength(16);
    counts.forEach((x, i) =>
      expect(x).toBeCloseTo(renderData[0].strip!.anchors[i].x),
    );
  });

  it('copes with a song that has no measures', () => {
    expect(render([]).renderData).toEqual([]);
  });
});
