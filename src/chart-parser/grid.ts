import {
  CROSS_STICK_KEY,
  KEY_TO_ELEMENT,
  STRENGTH_ROW_HEIGHT,
} from './constants';
import { Hand } from './sticking';
import { quarterTicks } from './strip';
import { Measure, Note, RenderData, RenderedCount } from './types';

export type HandAt = (tick: number, element: string) => Hand | undefined;

interface GridCell {
  tick: number;
  ticks: number;
  label: string;
  isBeat: boolean;
}

// From the top, in the order they sit on a staff.
const ROW_ORDER = [
  'china',
  'splash',
  'crash',
  'hihat',
  'ride',
  'cowbell',
  'tom1',
  'tom2',
  'tambourine',
  'snare',
  'tom3',
  'kick',
  'hatfoot',
];
// Instead of a hand.
const FOOT_LETTERS: Record<string, string> = { kick: 'K', hatfoot: 'F' };
const CYMBALS = new Set([
  'crash',
  'hihat',
  'ride',
  'splash',
  'china',
  'hatfoot',
]);
// How many boxes a beat can be split into, in the order they are tried.
const BEAT_SPLITS = [4, 3, 6, 8, 5, 7, 12, 16, 24];
const SHORT_BEAT_SPLITS = [2, ...BEAT_SPLITS];
// A dotted beat is three eighths, or four dotted sixteenths.
const COMPOUND_BEAT_SPLITS = [6, 4, 12, 8, 24, 9, 18, 5, 7];
const SPLIT_LABELS: Record<number, string[]> = {
  2: ['&'],
  3: ['trip', 'let'],
  4: ['e', '&', 'a'],
  6: ['trip', 'let', '&', 'trip', 'let'],
  8: ['', 'e', '', '&', '', 'a', ''],
};
const COMPOUND_SPLIT_LABELS: Record<number, string[]> = {
  ...SPLIT_LABELS,
  6: ['&', 'trip', '&', 'let', '&'],
  12: ['', '&', '', 'trip', '', '&', '', 'let', '', '&', ''],
};
// Notated ticks are rounded, so they can sit slightly off their exact position.
const POSITION_TOLERANCE = 0.01;
const QUARTER_WIDTH = 136;
const BOX_GAP = 3;
const GHOST_SCALE = 0.68;
// Narrower boxes than this have no room for a letter.
const MIN_LETTER_WIDTH = 11;
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export const GRID_ROW_HEIGHT = 34;

export const GRID_COUNT_HEIGHT = 28;

function elementsOf(note: Note): string[] {
  return note.isRest
    ? []
    : [
        ...new Set(
          note.notes.flatMap((key) =>
            KEY_TO_ELEMENT[key] ? [KEY_TO_ELEMENT[key]] : [],
          ),
        ),
      ];
}

/** The drums a song uses, one to a row. */
export function gridRows(measures: Measure[]): string[] {
  const used = new Set(
    measures.flatMap(({ notes }) => notes.flatMap(elementsOf)),
  );

  return ROW_ORDER.filter((element) => used.has(element));
}

/** Splits each beat into as many boxes as its notes need, usually four. */
export function gridCells(measure: Measure): GridCell[] {
  const { isCompound } = measure;
  const [pulses, beatValue] = measure.timeSig;
  const beats = isCompound ? pulses / 3 : pulses;
  const beatTicks = (measure.endTick - measure.startTick) / beats;
  const simpleSplits = beatValue >= 8 ? SHORT_BEAT_SPLITS : BEAT_SPLITS;
  const splits = isCompound ? COMPOUND_BEAT_SPLITS : simpleSplits;
  const splitLabels = isCompound ? COMPOUND_SPLIT_LABELS : SPLIT_LABELS;
  const hits = measure.notes
    .filter((note) => !note.isRest)
    .map((note) => (note.tick - measure.startTick) / beatTicks);

  return Array.from({ length: beats }, (_, beat) => {
    const positions = hits
      .map((position) => position - beat)
      .filter(
        (position) =>
          position > -POSITION_TOLERANCE && position < 1 - POSITION_TOLERANCE,
      );
    const split =
      splits.find((count) =>
        positions.every(
          (position) =>
            Math.abs(position - Math.round(position * count) / count) <=
            POSITION_TOLERANCE,
        ),
      ) ?? splits[0];

    return Array.from(
      { length: split },
      (__, index): GridCell => ({
        tick: measure.startTick + (beat + index / split) * beatTicks,
        ticks: beatTicks / split,
        label:
          index === 0 ? `${beat + 1}` : splitLabels[split]?.[index - 1] ?? '',
        isBeat: index === 0,
      }),
    );
  }).flat();
}

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
  parent: SVGElement,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NAMESPACE, tag);

  Object.entries(attributes).forEach(([name, value]) =>
    element.setAttribute(name, `${value}`),
  );
  parent.appendChild(element);

  return element;
}

/** Every empty box as one shape, as a song has tens of thousands. */
function emptyBoxes(
  cells: GridCell[],
  rows: string[],
  top: number,
  xAt: (tick: number) => number,
): string {
  const size = GRID_ROW_HEIGHT - BOX_GAP;

  return cells
    .flatMap(({ tick, ticks }) => {
      const x = xAt(tick);
      const width = xAt(tick + ticks) - x - BOX_GAP;

      return rows.map(
        (_, row) =>
          `M${x.toFixed(1)} ${top + row * GRID_ROW_HEIGHT}h${width.toFixed(
            1,
          )}v${size}h${(-width).toFixed(1)}z`,
      );
    })
    .join('');
}

function drawBox(
  parent: SVGElement,
  {
    element,
    x,
    y,
    width,
    letter,
    isGhost,
    isAccent,
    isFlam,
    isCrossStick,
    enableColors,
  }: {
    element: string;
    x: number;
    y: number;
    width: number;
    letter: string;
    isGhost: boolean;
    isAccent: boolean;
    isFlam: boolean;
    isCrossStick: boolean;
    enableColors: boolean;
  },
): SVGElement {
  const scale = isGhost ? GHOST_SCALE : 1;
  const size = GRID_ROW_HEIGHT - BOX_GAP;
  const boxWidth = width * scale;
  const boxHeight = size * scale;
  const group = svg(
    'g',
    {
      class: `grid-box vf-note-${enableColors ? element : 'uncolored'}${
        isAccent ? ' grid-box-accent' : ''
      }${isCrossStick ? ' grid-box-rim' : ''}`,
      'data-element': element,
    },
    parent,
  );

  svg(
    'rect',
    {
      x: x + (width - boxWidth) / 2,
      y: y + (size - boxHeight) / 2,
      width: boxWidth,
      height: boxHeight,
      rx: CYMBALS.has(element) ? Math.min(boxWidth, boxHeight) / 2 : 5,
    },
    group,
  );

  // A flam's extra tap comes just before the beat.
  if (isFlam) {
    svg(
      'rect',
      { x: x - 7, y: y + size * 0.2, width: 4, height: size * 0.6, rx: 2 },
      group,
    );
  }

  if (letter && boxWidth >= MIN_LETTER_WIDTH) {
    const text = svg(
      'text',
      {
        x: x + width / 2,
        y: y + size / 2,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': Math.min(16 * scale, boxWidth * 0.9),
      },
      group,
    );

    text.textContent = letter;
  }

  return group;
}

/**
 * Draws the song as one long grid: a row for each drum, with the hand that
 * plays it in the box. Each box starts on its beat and time is evenly spaced,
 * so the grid scrolls at a steady speed.
 */
export function renderGrid(
  container: HTMLDivElement,
  measures: Measure[],
  {
    enableColors,
    showCounts,
    handAt,
    hasStrengthRow = false,
  }: {
    enableColors: boolean;
    showCounts: boolean;
    handAt: HandAt;
    hasStrengthRow?: boolean;
  },
): RenderData[] {
  const rows = gridRows(measures);
  const top = showCounts ? GRID_COUNT_HEIGHT : 0;
  const height =
    top +
    rows.length * GRID_ROW_HEIGHT +
    (hasStrengthRow ? STRENGTH_ROW_HEIGHT : 0);
  let left = 0;

  container.replaceChildren();
  container.style.position = 'relative';
  container.style.height = `${height}px`;

  const renderData = measures.map((measure, measureIndex): RenderData => {
    const { startTick, endTick, notes } = measure;
    const start = left;
    const tickWidth = QUARTER_WIDTH / quarterTicks(measure);
    const xAt = (tick: number) => start + (tick - startTick) * tickWidth;
    const width = (endTick - startTick) * tickWidth;
    const cells = gridCells(measure);
    const element = document.createElement('div');

    left += width;
    element.style.position = 'absolute';
    element.style.top = '0';
    element.style.left = `${start}px`;
    container.appendChild(element);

    const root = document.createElementNS(SVG_NAMESPACE, 'svg');

    root.setAttribute('width', `${width}`);
    root.setAttribute('height', `${height}`);
    root.setAttribute('viewBox', `${start} 0 ${width} ${height}`);
    root.style.overflow = 'visible';
    root.style.display = 'block';
    element.appendChild(root);

    [true, false].forEach((isBeat) =>
      svg(
        'path',
        {
          class: isBeat ? 'grid-empty grid-empty-beat' : 'grid-empty',
          d: emptyBoxes(
            cells.filter((cell) => cell.isBeat === isBeat),
            rows,
            top,
            xAt,
          ),
        },
        root,
      ),
    );
    svg(
      'rect',
      {
        class: 'grid-barline',
        x: start - BOX_GAP / 2 - 1,
        y: 0,
        width: 2,
        height: height - BOX_GAP,
      },
      root,
    );

    const counts = showCounts
      ? cells
          .filter(({ label }) => label)
          .map(({ tick, ticks, label, isBeat }): RenderedCount => {
            const text = svg(
              'text',
              {
                class: isBeat ? 'grid-count grid-count-beat' : 'grid-count',
                x: (xAt(tick) + xAt(tick + ticks) - BOX_GAP) / 2,
                y: GRID_COUNT_HEIGHT / 2,
                'text-anchor': 'middle',
                'dominant-baseline': 'central',
              },
              root,
            );

            text.textContent = label;

            return { tick, element: text };
          })
      : undefined;
    const cellOf = (note: Note) =>
      cells.reduce((nearest, candidate) =>
        Math.abs(candidate.tick - note.tick) <
        Math.abs(nearest.tick - note.tick)
          ? candidate
          : nearest,
      );
    const renderedNotes = notes.map((note) => {
      const cell = cellOf(note);
      const has = (keys: string[] | undefined, drum: string) =>
        !!keys?.some((key) => KEY_TO_ELEMENT[key] === drum);
      const boxes = new Map(
        elementsOf(note).map((drum): [string, SVGElement] => {
          const hand = handAt(note.tick, drum);

          return [
            drum,
            drawBox(root, {
              element: drum,
              x: xAt(note.tick),
              y: top + rows.indexOf(drum) * GRID_ROW_HEIGHT,
              width: cell.ticks * tickWidth - BOX_GAP,
              letter: FOOT_LETTERS[drum] ?? hand?.[0].toUpperCase() ?? '',
              isGhost: has(note.ghosts, drum),
              isAccent: has(note.accents, drum),
              isFlam: !!note.graceNotes?.some((keys) => has(keys, drum)),
              isCrossStick:
                drum === 'snare' && note.notes.includes(CROSS_STICK_KEY),
              enableColors,
            }),
          ];
        }),
      );

      return {
        tick: note.tick,
        accents: note.accents,
        ghosts: note.ghosts,
        note: {
          getKeys: () => note.notes,
          noteHeads: note.notes.map((key) => ({
            getSVGElement: () => boxes.get(KEY_TO_ELEMENT[key]),
          })),
          isRest: () => note.isRest,
          getAbsoluteX: () => xAt(note.tick),
        },
      };
    });
    const isLast = measureIndex === measures.length - 1;

    return {
      measure,
      renderedNotes,
      counts,
      strengthRow: hasStrengthRow
        ? {
            xs: notes.map(
              (note) =>
                xAt(note.tick) + (cellOf(note).ticks * tickWidth - BOX_GAP) / 2,
            ),
            bottom: height - BOX_GAP,
          }
        : undefined,
      yOffset: 0,
      stave: {
        getX: () => start,
        getWidth: () => width,
        getY: () => 0,
        // What is drawn over a measure reaches 30 below its staff.
        getHeight: () => height - 30,
      },
      strip: {
        element,
        anchors: [
          ...cells.filter(({ isBeat }) => isBeat).map(({ tick }) => tick),
          ...(isLast ? [endTick] : []),
        ].map((tick) => ({ tick, x: xAt(tick) })),
      },
    };
  });

  container.style.width = `${left}px`;

  return renderData;
}
