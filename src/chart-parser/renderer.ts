import {
  RenderContext,
  Renderer,
  Stave,
  StaveNote,
  StaveTempo,
  StaveText,
  TextJustification,
  Formatter,
  Fraction,
  ModifierPosition,
  Beam,
  Dot,
  Barline,
  Tuplet,
  Voice,
  GraceNote,
  GraceNoteGroup,
  Parenthesis,
  Glyph,
  Flow,
} from 'vexflow';
import { ChartParser } from './parser';
import { HatMark, Measure, RenderedCount, StaffRenderData } from './types';
import {
  EXTRA_ELEMENTS,
  KEY_TO_ELEMENT,
  STRENGTH_ROW_HEIGHT,
} from './constants';
import { getMeasureCounts } from './counts';
import { planStrip } from './strip';
import { SheetLayout, StemDirection } from '../renderer/types';

export interface SheetMusicColors {
  note: string;
  stave: string;
}

export const TARGET_ROW_WIDTH = 1200;

const MAX_MEASURES_PER_ROW = 2;
const MIN_MEASURE_WIDTH = 300;
const MEASURE_TRAILING_PAD = 20;
const UNCOLORED_NOTE_CLASS = 'vf-note-uncolored';
// Pieces without a colour of their own, among ones that have.
const EXTRA_NOTE_CLASS = 'vf-note-extra';
const RINGED_NOTE_CLASS = 'vf-note-ringed';
const RINGED_HEADS = /\/(ci|cx)$/;
const UNCOLORED_ACCENT_CLASS = 'vf-accent-uncolored';
const REST_NOTE_CLASS = 'vf-note-rest';
const REST_KEY = 'b/4';
const COUNT_CLASS = 'vf-count';
const COUNT_FONT_SIZE = 13;
const HAND_ROW_HEIGHT = 20;
const FIRST_NOTE_OFFSET = 18;
const COUNT_ROW_HEIGHT_STEMS_DOWN = 30;
const COUNT_ROW_HEIGHT_STEMS_UP = 12;
const COUNT_GAP_STEMS_DOWN = 64;
const COUNT_GAP_STEMS_UP = 28;
const MARK_FONT_SIZE = 10;
const TEMPO_NOTE_SCALE = 21;
const TEMPO_GAP = 10;
const BAR_NUMBER_DIGIT_WIDTH = 7;
// Brings bar numbers down to the line that tempos are on.
const BAR_NUMBER_DROP = 6;
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const HAT_MARK_GLYPHS: Record<HatMark, string> = {
  open: 'brassMuteOpen',
  closed: 'brassMuteClosed',
};
const HAT_MARK_SCALE = Flow.NOTATION_FONT_SCALE * 0.9;
const ACCENT_SCALE = Flow.NOTATION_FONT_SCALE;
const ACCENT_SCALE_RIGHT = Flow.NOTATION_FONT_SCALE * 0.8;

export function renderMusic(
  container: HTMLDivElement | undefined,
  song: Pick<ChartParser, 'measures'>,
  colors: SheetMusicColors,
  showBarNumbers: boolean = true,
  enableColors: boolean = false,
  showTempo: boolean = true,
  stemDirection: StemDirection = -1,
  showCounts: boolean = false,
  layout: SheetLayout = 'Page',
  handLabels?: Map<number, string>,
  hasStrengthRow: boolean = false,
): StaffRenderData[] {
  if (!container) {
    return [];
  }

  container.replaceChildren();

  const isTallRow = showBarNumbers || (stemDirection === 1 && showTempo);
  const lineHeight =
    (isTallRow ? 180 : 130) +
    (showCounts ? countRowHeight(stemDirection, isTallRow) : 0) +
    (handLabels ? HAND_ROW_HEIGHT : 0) +
    (hasStrengthRow ? STRENGTH_ROW_HEIGHT : 0);

  if (layout === 'Scrolling') {
    return renderStrip(
      container,
      song,
      lineHeight,
      colors,
      showBarNumbers,
      enableColors,
      showTempo,
      stemDirection,
      showCounts,
      handLabels,
      hasStrengthRow,
    );
  }

  const renderData: StaffRenderData[] = [];
  const widths = song.measures.map((measure) =>
    requiredMeasureWidth(measure, showTempo, stemDirection),
  );
  const rows = packRows(widths);

  rows.forEach((rowIndices, rowNum) => {
    const yOffset = rowNum * lineHeight;
    const rowMin = rowIndices.reduce((sum, index) => sum + widths[index], 0);
    const rowWidth = Math.max(TARGET_ROW_WIDTH, rowMin);
    const scale = rowMin > 0 ? rowWidth / rowMin : 1;
    const rowEl = document.createElement('div');

    rowEl.style.position = 'relative';
    rowEl.style.width = `${rowWidth}px`;
    rowEl.style.height = `${lineHeight}px`;
    container.appendChild(rowEl);

    const renderer = new Renderer(rowEl, Renderer.Backends.SVG);
    const context = renderer.getContext();

    context.setFillStyle(colors.note);
    context.setStrokeStyle(colors.note);
    renderer.resize(rowWidth, lineHeight);

    const svgEl = rowEl.querySelector('svg');

    if (svgEl) {
      svgEl.style.overflow = 'visible';
      svgEl.style.display = 'block';
    }

    let x = 0;

    rowIndices.forEach((index) => {
      const measure = song.measures[index];
      const measureWidth = widths[index] * scale;
      const { stave, renderedNotes, counts, strengthRow } = renderMeasure(
        context,
        measure,
        index,
        x,
        stemDirection === 1 ? 10 : 0,
        measureWidth,
        index === song.measures.length - 1,
        showBarNumbers,
        enableColors,
        showTempo,
        colors,
        stemDirection,
        showCounts,
        handLabels,
        hasStrengthRow,
      );

      renderData[index] = {
        measure,
        stave,
        renderedNotes,
        counts,
        strengthRow,
        yOffset,
      };
      x += measureWidth;
    });
  });

  return renderData;
}

function countRowHeight(
  stemDirection: StemDirection,
  isTallRow: boolean,
): number {
  if (stemDirection === -1) {
    return COUNT_ROW_HEIGHT_STEMS_DOWN;
  }

  return isTallRow ? 0 : COUNT_ROW_HEIGHT_STEMS_UP;
}

/** The whole song on one row, with every beat given the same width. */
function renderStrip(
  container: HTMLDivElement,
  song: Pick<ChartParser, 'measures'>,
  lineHeight: number,
  colors: SheetMusicColors,
  showBarNumbers: boolean,
  enableColors: boolean,
  showTempo: boolean,
  stemDirection: StemDirection,
  showCounts: boolean,
  handLabels: Map<number, string> | undefined,
  hasStrengthRow: boolean,
): StaffRenderData[] {
  const sections = planStrip(
    song.measures.map((measure) => {
      const { voice, staveNotes } = buildVoice(measure, stemDirection);

      new Formatter().joinVoices([voice]).format([voice], TARGET_ROW_WIDTH);

      return {
        measure,
        staveNotes,
        headerWidth: staveHeaderOffset(
          new Stave(0, 0, TARGET_ROW_WIDTH),
          measure,
          showTempo,
        ),
      };
    }),
    showCounts,
  );
  const last = sections[sections.length - 1];

  container.style.position = 'relative';
  container.style.width = `${last ? last.x + last.width : 0}px`;
  container.style.height = `${lineHeight}px`;

  return sections.map(({ x, width, xAt }, index) => {
    const measure = song.measures[index];
    const element = document.createElement('div');

    element.style.position = 'absolute';
    element.style.top = '0';
    element.style.left = `${x}px`;
    container.appendChild(element);

    const renderer = new Renderer(element, Renderer.Backends.SVG);
    const context = renderer.getContext();

    context.setFillStyle(colors.note);
    context.setStrokeStyle(colors.note);
    renderer.resize(width, lineHeight);

    const svgEl = element.querySelector('svg');

    if (svgEl) {
      svgEl.setAttribute('viewBox', `${x} 0 ${width} ${lineHeight}`);
      svgEl.style.overflow = 'visible';
      svgEl.style.display = 'block';
    }

    const { stave, renderedNotes, counts, strengthRow } = renderMeasure(
      context,
      measure,
      index,
      x,
      stemDirection === 1 ? 10 : 0,
      width,
      index === song.measures.length - 1,
      showBarNumbers,
      enableColors,
      showTempo,
      colors,
      stemDirection,
      showCounts,
      handLabels,
      hasStrengthRow,
      xAt,
    );

    return {
      measure,
      stave,
      renderedNotes,
      counts,
      strengthRow,
      yOffset: 0,
      strip: {
        element,
        anchors: [
          measure.startTick,
          ...measure.notes
            .map((note) => note.tick)
            .filter((tick) => tick > measure.startTick),
          ...(index === song.measures.length - 1 ? [measure.endTick] : []),
        ].map((tick) => ({ tick, x: xAt(tick) })),
      },
    };
  });
}

/** Centres each note on its position, or a whole-measure rest in its measure. */
function placeNotes(
  staveNotes: StaveNote[],
  measure: Measure,
  stave: Stave,
  xAt: (tick: number) => number,
) {
  staveNotes.forEach((staveNote, index) => {
    const note = measure.notes[index];
    const isMeasureRest = note.isRest && measure.notes.length === 1;
    const centre = isMeasureRest
      ? (stave.getNoteStartX() + stave.getX() + stave.getWidth()) / 2
      : xAt(note.tick);

    staveNote.setStave(stave);

    const tickContext = staveNote.checkTickContext();
    const left = centre - staveNote.getGlyphProps().getWidth() / 2;

    tickContext.setX(tickContext.getX() + left - staveNote.getAbsoluteX());
  });
}

export function packRows(widths: number[]): number[][] {
  const rows: number[][] = [];
  let current: number[] = [];
  let accumulated = 0;

  widths.forEach((width, index) => {
    if (
      current.length > 0 &&
      (current.length >= MAX_MEASURES_PER_ROW ||
        accumulated + width > TARGET_ROW_WIDTH)
    ) {
      rows.push(current);
      current = [];
      accumulated = 0;
    }

    current.push(index);
    accumulated += width;
  });

  if (current.length > 0) {
    rows.push(current);
  }

  return rows;
}

function staveHeaderOffset(
  stave: Stave,
  measure: Measure,
  showTempo: boolean,
): number {
  if (measure.hasClef) {
    stave.addClef('percussion');
  }

  if (measure.sigChange) {
    stave.addTimeSignature(`${measure.timeSig[0]}/${measure.timeSig[1]}`);
  }

  if (showTempo && measure.tempo) {
    stave.setTempo(measure.tempo, 0);
  }

  stave.format();

  return stave.getNoteStartX() - stave.getX();
}

function requiredMeasureWidth(
  measure: Measure,
  showTempo: boolean,
  stemDirection: StemDirection,
): number {
  const headerOffset = staveHeaderOffset(
    new Stave(0, 0, TARGET_ROW_WIDTH),
    measure,
    showTempo,
  );
  const { voice } = buildVoice(measure, stemDirection);
  const formatter = new Formatter().joinVoices([voice]);
  const minNoteWidth = formatter.preCalculateMinTotalWidth([voice]);
  const content = Number.isFinite(minNoteWidth) ? minNoteWidth : 0;

  return Math.max(
    MIN_MEASURE_WIDTH,
    headerOffset + content + MEASURE_TRAILING_PAD,
  );
}

function buildVoice(measure: Measure, stemDirection: StemDirection) {
  const tupletGroups = new Map<number, StaveNote[]>();
  const staveNotes = measure.notes.map((note) => {
    const isMeasureRest = note.isRest && measure.notes.length === 1;
    const staveNote = new StaveNote({
      keys: note.isRest ? [REST_KEY] : note.notes,
      duration: `${note.duration}${'d'.repeat(note.dots)}${
        note.isRest ? 'r' : ''
      }`,
      align_center: isMeasureRest,
      stem_direction: stemDirection,
    });

    if (note.dots > 0) {
      Dot.buildAndAttach([staveNote], {
        all: true,
      });
    }

    if (note.graceNotes?.length) {
      const graceNotes = note.graceNotes.map(
        (keys) =>
          new GraceNote({
            keys,
            duration: '8',
            slash: true,
            stem_direction: stemDirection,
          }),
      );
      const graceGroup = new GraceNoteGroup(graceNotes, false);

      if (graceNotes.length > 1) {
        graceGroup.beamNotes();
      }

      staveNote.addModifier(graceGroup, 0);
    }

    if (!note.isRest && note.ghosts?.length) {
      staveNote.keys.forEach((key, keyIndex) => {
        if (note.ghosts?.includes(key)) {
          staveNote.addModifier(
            new Parenthesis(ModifierPosition.LEFT),
            keyIndex,
          );
          staveNote.addModifier(
            new Parenthesis(ModifierPosition.RIGHT),
            keyIndex,
          );
        }
      });
    }

    if (note.tupletId !== undefined) {
      const group = tupletGroups.get(note.tupletId) ?? [];

      group.push(staveNote);
      tupletGroups.set(note.tupletId, group);
    }

    return staveNote;
  });
  const tuplets = measure.tuplets
    .filter((meta) => (tupletGroups.get(meta.id)?.length ?? 0) > 1)
    .map(
      (meta) =>
        new Tuplet(tupletGroups.get(meta.id) as StaveNote[], {
          num_notes: meta.numNotes,
          notes_occupied: meta.notesOccupied,
          ratioed: false,
          location: stemDirection,
        }),
    );
  const voice = new Voice({
    num_beats: measure.timeSig[0],
    beat_value: measure.timeSig[1],
  })
    .setStrict(false)
    .addTickables(staveNotes);
  const beams = Beam.generateBeams(staveNotes, {
    flat_beams: true,
    stem_direction: stemDirection,
    groups: measure.isCompound
      ? [new Fraction(3, measure.timeSig[1])]
      : undefined,
  });

  return { voice, beams, tuplets, staveNotes };
}

function noteClassesFor(key: string, enableColors: boolean): string[] {
  const element = KEY_TO_ELEMENT[key];
  // An outline would fill in the gap inside the ring.
  const ringed = RINGED_HEADS.test(key) ? [RINGED_NOTE_CLASS] : [];

  if (!enableColors) {
    return [UNCOLORED_NOTE_CLASS, ...ringed];
  }

  return element && !EXTRA_ELEMENTS.has(element)
    ? [`vf-note-${element}`, ...ringed]
    : [UNCOLORED_NOTE_CLASS, EXTRA_NOTE_CLASS, ...ringed];
}

function accentClassFor(
  key: string | undefined,
  enableColors: boolean,
): string {
  const element = key ? KEY_TO_ELEMENT[key] : undefined;

  return enableColors && element && !EXTRA_ELEMENTS.has(element)
    ? `vf-accent-${element}`
    : UNCOLORED_ACCENT_CLASS;
}

function applyNoteClasses(staveNotes: StaveNote[], enableColors: boolean) {
  staveNotes.forEach((staveNote) => {
    if (staveNote.isRest()) {
      staveNote.noteHeads.forEach(
        (noteHead) => noteHead?.getSVGElement()?.classList.add(REST_NOTE_CLASS),
      );

      return;
    }

    staveNote.getKeys().forEach((key, keyIndex) => {
      staveNote.noteHeads[keyIndex]
        ?.getSVGElement()
        ?.classList.add(...noteClassesFor(key, enableColors));
    });
  });
}

function drawAccentGlyph(
  context: RenderContext,
  x: number,
  y: number,
  originX: number,
  originY: number,
  scale: number,
  accentClass: string,
  noteColor: string,
) {
  const glyph = new Glyph('articAccentAbove', scale);

  glyph.setOrigin(originX, originY);

  const group = context.openGroup('accent') as SVGGElement;

  group.classList.add(accentClass);
  context.setFillStyle(noteColor);
  context.setStrokeStyle(noteColor);
  glyph.render(context, x, y);
  context.closeGroup();
}

/** Where there is room for a sign above a note, clear of the lines. */
function topOfNote(
  stave: Stave,
  staveNote: StaveNote,
  stemDirection: StemDirection,
): number {
  return Math.min(
    ...staveNote.getYs(),
    stave.getYForLine(0),
    ...(stemDirection === 1 ? [staveNote.getStemExtents().topY] : []),
  );
}

/** A ring over an open hi-hat, and a plus over one marked as closed. */
function drawHatMarks(
  context: RenderContext,
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
  noteColor: string,
  stemDirection: StemDirection,
) {
  context.save();
  context.setFillStyle(noteColor);
  context.setStrokeStyle(noteColor);

  staveNotes.forEach((staveNote, index) => {
    const { hatMark } = measure.notes[index];

    if (!hatMark) {
      return;
    }

    const { x } = staveNote.getModifierStartXY(ModifierPosition.ABOVE, 0);
    const glyph = new Glyph(HAT_MARK_GLYPHS[hatMark], HAT_MARK_SCALE);

    glyph.setOrigin(0.5, 0.5);

    const group = context.openGroup('hat-mark') as SVGGElement;

    group.dataset.mark = hatMark;
    glyph.render(
      context,
      x,
      topOfNote(stave, staveNote, stemDirection) -
        stave.getSpacingBetweenLines(),
    );
    context.closeGroup();
  });

  context.restore();
}

function drawAccents(
  context: RenderContext,
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
  enableColors: boolean,
  noteColor: string,
  stemDirection: StemDirection,
) {
  const gap = stave.getSpacingBetweenLines();

  context.save();

  staveNotes.forEach((staveNote, index) => {
    const note = measure.notes[index];

    if (!note.accents?.length) {
      return;
    }

    const ys = staveNote.getYs();
    const wholeChord = note.notes.every((key) => note.accents?.includes(key));

    if (wholeChord) {
      const { x } = staveNote.getModifierStartXY(ModifierPosition.ABOVE, 0);
      const accentClass = accentClassFor(
        note.notes.length === 1 ? note.notes[0] : undefined,
        enableColors,
      );
      const topY = topOfNote(stave, staveNote, stemDirection);

      drawAccentGlyph(
        context,
        x,
        topY - gap * (note.hatMark ? 2.5 : 1),
        0.5,
        1,
        ACCENT_SCALE,
        accentClass,
        noteColor,
      );

      return;
    }

    note.accents.forEach((key) => {
      const keyIndex = note.notes.indexOf(key);

      if (keyIndex < 0) {
        return;
      }

      const { x } = staveNote.getModifierStartXY(
        ModifierPosition.RIGHT,
        keyIndex,
        { forceFlagRight: true },
      );

      drawAccentGlyph(
        context,
        x + gap / 2,
        ys[keyIndex],
        0.2,
        0.5,
        ACCENT_SCALE_RIGHT,
        accentClassFor(key, enableColors),
        noteColor,
      );
    });
  });

  context.restore();
}

function countPositioner(
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
) {
  const isMeasureRest = measure.notes.every((note) => note.isRest);
  const anchors = isMeasureRest
    ? [
        {
          tick: measure.startTick,
          x: stave.getNoteStartX() + FIRST_NOTE_OFFSET,
        },
      ]
    : staveNotes.map((staveNote, index) => ({
        tick: measure.notes[index].tick,
        x: (staveNote.getNoteHeadBeginX() + staveNote.getNoteHeadEndX()) / 2,
      }));

  anchors.push({
    tick: measure.endTick,
    x: stave.getX() + stave.getWidth(),
  });

  return (tick: number) => {
    const nextIndex = anchors.findIndex((anchor) => anchor.tick > tick);
    const next = anchors[nextIndex];
    const previous = anchors[Math.max(0, nextIndex - 1)];

    if (next.tick === previous.tick) {
      return previous.x;
    }

    return (
      previous.x +
      ((tick - previous.tick) / (next.tick - previous.tick)) *
        (next.x - previous.x)
    );
  };
}

/** Where the first row of text under the notes goes. */
function labelRowY(stave: Stave, stemDirection: StemDirection): number {
  return (
    stave.getYForLine(stave.getNumLines() - 1) +
    (stemDirection === 1 ? COUNT_GAP_STEMS_UP : COUNT_GAP_STEMS_DOWN)
  );
}

function drawLabel(
  label: string,
  x: number,
  y: number,
  color: string,
): SVGTextElement {
  const text = document.createElementNS(SVG_NAMESPACE, 'text');

  text.textContent = label;
  text.setAttribute('x', `${x}`);
  text.setAttribute('y', `${y}`);
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('font-family', 'sans-serif');
  text.setAttribute('font-size', `${COUNT_FONT_SIZE}`);
  text.setAttribute('font-weight', 'bold');
  text.setAttribute('fill', color);
  text.setAttribute('stroke', 'none');

  return text;
}

const centreOf = (note: StaveNote) =>
  (note.getNoteHeadBeginX() + note.getNoteHeadEndX()) / 2;

/** Which hand plays each note, for exercises that are about the hands. */
function drawHands(
  context: RenderContext,
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
  colors: SheetMusicColors,
  stemDirection: StemDirection,
  handLabels: Map<number, string>,
  gap: number,
) {
  const y = labelRowY(stave, stemDirection) + gap;
  const group = context.openGroup('hands') as SVGGElement;

  measure.notes.forEach(({ tick, isRest }, index) => {
    const label = isRest ? undefined : handLabels.get(tick);

    if (label) {
      const text = drawLabel(
        label,
        centreOf(staveNotes[index]),
        y,
        colors.note,
      );

      // Tells a small L, for a grace note, from a capital I.
      text.setAttribute('font-family', 'monospace');
      group.appendChild(text);
    }
  });

  context.closeGroup();
}

function drawCounts(
  context: RenderContext,
  stave: Stave,
  measure: Measure,
  staveNotes: StaveNote[],
  colors: SheetMusicColors,
  stemDirection: StemDirection,
  gap: number,
  xAt = countPositioner(stave, measure, staveNotes),
): RenderedCount[] {
  const y = labelRowY(stave, stemDirection) + gap;
  const group = context.openGroup('counts') as SVGGElement;
  const counts = getMeasureCounts(measure).map(({ tick, label }) => {
    const text = drawLabel(label, xAt(tick), y, colors.note);

    text.classList.add(COUNT_CLASS);
    group.appendChild(text);

    return { tick, element: text };
  });

  context.closeGroup();

  return counts;
}

function renderMeasure(
  context: RenderContext,
  measure: Measure,
  index: number,
  xOffset: number,
  yOffset: number,
  width: number,
  endMeasure: boolean,
  showBarNumbers: boolean,
  enableColors: boolean,
  showTempo: boolean,
  colors: SheetMusicColors,
  stemDirection: StemDirection,
  showCounts: boolean,
  handLabels: Map<number, string> | undefined,
  hasStrengthRow: boolean,
  xAt?: (tick: number) => number,
) {
  const stave = new Stave(xOffset, yOffset, width);
  // Clear of the stems, or of a crash.
  const textYOffset = stemDirection === 1 ? -45 : -5;

  if (endMeasure) {
    stave.setEndBarType(Barline.type.END);
  }

  if (measure.hasClef) {
    stave.addClef('percussion');
  }

  if (measure.sigChange) {
    stave.addTimeSignature(`${measure.timeSig[0]}/${measure.timeSig[1]}`);
  }

  const barNumber = showBarNumbers ? `${index + 1}` : '';

  if (showTempo && measure.tempo) {
    const tempo = new StaveTempo(measure.tempo, xOffset, textYOffset);

    tempo.render_options.glyph_font_scale = TEMPO_NOTE_SCALE;
    tempo.setFontSize(MARK_FONT_SIZE);
    tempo.setShiftX(TEMPO_GAP + barNumber.length * BAR_NUMBER_DIGIT_WIDTH);
    stave.addModifier(tempo);
  }

  if (barNumber) {
    const text = new StaveText(barNumber, ModifierPosition.ABOVE, {
      justification: TextJustification.LEFT,
      shift_y: textYOffset + BAR_NUMBER_DROP,
    });

    text.setFontSize(MARK_FONT_SIZE);
    stave.addModifier(text);
  }

  stave
    .setStyle({
      fillStyle: colors.stave,
      strokeStyle: colors.stave,
    })
    .setContext(context)
    .draw();

  const { voice, beams, tuplets, staveNotes } = buildVoice(
    measure,
    stemDirection,
  );
  const headerOffset = stave.getNoteStartX() - stave.getX();

  new Formatter()
    .joinVoices([voice])
    .format([voice], Math.max(1, width - headerOffset - MEASURE_TRAILING_PAD));

  if (xAt) {
    placeNotes(staveNotes, measure, stave, xAt);
  }

  voice.draw(context, stave);
  beams.forEach((beam) => {
    beam.setContext(context).draw();
  });
  tuplets.forEach((tuplet) => {
    tuplet.setContext(context).draw();
  });

  applyNoteClasses(staveNotes, enableColors);
  drawHatMarks(context, stave, measure, staveNotes, colors.note, stemDirection);
  drawAccents(
    context,
    stave,
    measure,
    staveNotes,
    enableColors,
    colors.note,
    stemDirection,
  );

  const strengthGap = hasStrengthRow ? STRENGTH_ROW_HEIGHT : 0;

  if (handLabels) {
    drawHands(
      context,
      stave,
      measure,
      staveNotes,
      colors,
      stemDirection,
      handLabels,
      strengthGap,
    );
  }

  const counts = showCounts
    ? drawCounts(
        context,
        stave,
        measure,
        staveNotes,
        colors,
        stemDirection,
        strengthGap + (handLabels ? HAND_ROW_HEIGHT : 0),
        xAt,
      )
    : undefined;
  const renderedNotes = staveNotes.map((staveNote, i) => ({
    tick: measure.notes[i].tick,
    note: staveNote,
    accents: measure.notes[i].accents,
    ghosts: measure.notes[i].ghosts,
  }));
  const strengthRow = hasStrengthRow
    ? {
        xs: staveNotes.map(centreOf),
        // Clear of the top of the letters that would be on this line.
        bottom: labelRowY(stave, stemDirection) + strengthGap - COUNT_FONT_SIZE,
      }
    : undefined;

  return { stave, renderedNotes, counts, strengthRow };
}
