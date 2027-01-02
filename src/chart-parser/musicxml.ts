import { HatMark, Onset, WrittenMusic } from './types';
import { sortKeys } from './utils';

/**
 * Reads the drum part of a MusicXML file, which MuseScore and most other
 * notation programs can save. It is written out in the order it is played, with
 * every repeat, as it has to follow a recording.
 */

const RESOLUTION = 480;
const DEFAULT_BPM = 120;
// Rounding in the lengths of tuplets, in quarter notes.
const TOLERANCE = 0.01;
// More than any song has, in case a file's repeats never end.
const MAX_MEASURES = 5000;
/**
 * What each General MIDI drum sound is written as. This says more than where
 * the note is, as MuseScore writes the splash, the china and the second crash
 * all in the same place.
 */
const KEY_BY_SOUND: Record<number, string> = {
  35: 'f/4',
  36: 'f/4',
  37: 'c/5/ci',
  38: 'c/5',
  40: 'c/5',
  41: 'a/4',
  42: 'g/5/x2',
  43: 'a/4',
  44: 'd/4/x2',
  45: 'd/5',
  46: 'g/5/x2',
  47: 'd/5',
  48: 'e/5',
  49: 'a/5/x2',
  50: 'e/5',
  51: 'f/5/x2',
  52: 'c/6/cx',
  53: 'f/5/d',
  54: 'b/4/tu',
  55: 'c/6/x2',
  56: 'e/5/tu',
  57: 'b/5/x2',
  59: 'f/5/x2',
};
const OPEN_HAT_SOUND = 46;
// For files that don't say what the notes sound like.
const DRUM_BY_PLACE: Record<string, string> = {
  E4: 'e/4',
  F4: 'f/4',
  G4: 'a/4',
  A4: 'a/4',
  B4: 'a/4',
  C5: 'c/5',
  D5: 'd/5',
  E5: 'e/5',
  F5: 'e/5',
  G5: 'e/5',
};
const CROSSED_BY_PLACE: Record<string, string> = {
  D4: 'd/4/x2',
  C5: 'c/5/ci',
  D5: 'f/5/x2',
  F5: 'f/5/x2',
  G5: 'g/5/x2',
  A5: 'a/5/x2',
  B5: 'b/5/x2',
  C6: 'c/6/x2',
};
const CROSSED_HEADS = new Set(['x', 'cross', 'circle-x']);
const HAT_KEY = 'g/5/x2';
const SNARE_KEY = 'c/5';
const RIDE_KEY = 'f/5/x2';
const OPEN_MARKS = ['open', 'open-string', 'harmonic'];
const QUARTERS_BY_UNIT: Record<string, number> = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  '16th': 0.25,
};

interface Hit {
  /** In quarter notes from the start of the bar. */
  at: number;
  key: string;
  isAccent: boolean;
  isGhost: boolean;
  hatMark?: HatMark;
  graceNotes: string[][];
}

interface WrittenMeasure {
  hits: Hit[];
  tempos: { at: number; bpm: number }[];
  timeSig: [number, number];
  /** In quarter notes, as far as the notes and rests go. */
  filled: number;
  /** Whether it is meant to be shorter than the others. */
  isPartial: boolean;
  startsRepeat: boolean;
  endsRepeat: boolean;
  repeatTimes?: number;
  /** Which times round it is played, for first and second endings. */
  ending?: number[];
  hasSegno: boolean;
  hasCoda: boolean;
  isFine: boolean;
  toCoda: boolean;
  jump?: 'start' | 'segno';
}

const childrenOf = (element: Element, name: string) =>
  [...element.children].filter(({ localName }) => localName === name);
const childOf = (element: Element | undefined, name: string) =>
  element && childrenOf(element, name)[0];
const textOf = (element: Element | undefined, name: string) =>
  childOf(element, name)?.textContent?.trim();
const numberOf = (element: Element | undefined, name: string) => {
  const value = Number.parseFloat(textOf(element, name) ?? '');

  return Number.isFinite(value) ? value : undefined;
};

function findDrumPart(score: Element): Element {
  const drumCount = (part: Element) =>
    part.getElementsByTagName('unpitched').length;
  const [part] = childrenOf(score, 'part').sort(
    (a, b) => drumCount(b) - drumCount(a),
  );

  if (!part || drumCount(part) === 0) {
    throw new Error('no drum part');
  }

  return part;
}

/** The General MIDI sound of each of the part's instruments. */
function readSounds(score: Element): Map<string, number> {
  return new Map(
    [...score.getElementsByTagName('midi-instrument')].flatMap(
      (instrument): [string, number][] => {
        const id = instrument.getAttribute('id');
        const sound = numberOf(instrument, 'midi-unpitched');

        // These count from one, where MIDI itself counts from zero.
        return id && sound !== undefined ? [[id, sound - 1]] : [];
      },
    ),
  );
}

function keyByPlace(place: string, head: string): string | undefined {
  if (head.includes('triangle')) {
    return place.startsWith('B') ? 'b/4/tu' : 'e/5/tu';
  }

  if (head === 'diamond' && place === 'F5') {
    return 'f/5/d';
  }

  if (head === 'circle-x' && place === 'C6') {
    return 'c/6/cx';
  }

  return CROSSED_HEADS.has(head) || head === 'diamond'
    ? CROSSED_BY_PLACE[place]
    : DRUM_BY_PLACE[place];
}

/** Undefined for a sound there is no symbol for, such as a hand clap. */
function keyOf(
  note: Element,
  sounds: Map<string, number>,
): { key: string; sound?: number } | undefined {
  const unpitched = childOf(note, 'unpitched');

  if (!unpitched) {
    return undefined;
  }

  const place = `${textOf(unpitched, 'display-step')}${textOf(
    unpitched,
    'display-octave',
  )}`;
  const head = textOf(note, 'notehead') ?? 'normal';
  const sound = sounds.get(
    childOf(note, 'instrument')?.getAttribute('id') ?? '',
  );
  const key =
    sound === undefined ? keyByPlace(place, head) : KEY_BY_SOUND[sound];

  if (!key) {
    return undefined;
  }

  if (key === SNARE_KEY && CROSSED_HEADS.has(head)) {
    return { key: 'c/5/ci', sound };
  }

  if (key === RIDE_KEY && head === 'diamond') {
    return { key: 'f/5/d', sound };
  }

  // The lower of two bass drums.
  return { key: key === 'f/4' && place === 'E4' ? 'e/4' : key, sound };
}

function readHatMark(
  key: string,
  sound: number | undefined,
  marks: Set<string>,
): HatMark | undefined {
  if (key !== HAT_KEY) {
    return undefined;
  }

  if (sound === OPEN_HAT_SOUND || OPEN_MARKS.some((mark) => marks.has(mark))) {
    return 'open';
  }

  return marks.has('stopped') ? 'closed' : undefined;
}

/** The speed in quarter notes a minute, if a direction gives one. */
function readTempo(element: Element): number | undefined {
  const sound =
    element.localName === 'sound' ? element : childOf(element, 'sound');
  const played = Number.parseFloat(sound?.getAttribute('tempo') ?? '');

  if (played > 0) {
    return played;
  }

  const [metronome] = element.getElementsByTagName('metronome');
  const perMinute = numberOf(metronome, 'per-minute');
  const unit = QUARTERS_BY_UNIT[textOf(metronome, 'beat-unit') ?? ''];

  return metronome && perMinute && unit
    ? perMinute *
        unit *
        (2 - 0.5 ** childrenOf(metronome, 'beat-unit-dot').length)
    : undefined;
}

/** Signs that say where to go next, such as D.S. al Coda. */
function readSigns(element: Element, measure: WrittenMeasure): void {
  const sound =
    element.localName === 'sound' ? element : childOf(element, 'sound');
  const has = (name: string) => sound?.hasAttribute(name) ?? false;
  const shows = (name: string) => element.getElementsByTagName(name).length > 0;

  measure.toCoda ||= has('tocoda');
  measure.hasCoda ||= has('coda') || (shows('coda') && !has('tocoda'));
  measure.hasSegno ||= has('segno') || (shows('segno') && !has('dalsegno'));
  measure.isFine ||= has('fine');

  if (has('dalsegno')) {
    measure.jump = 'segno';
  } else if (has('dacapo')) {
    measure.jump = 'start';
  }
}

function readMeasures(
  part: Element,
  sounds: Map<string, number>,
): WrittenMeasure[] {
  const measures: WrittenMeasure[] = [];
  let divisions = 1;
  let timeSig: [number, number] = [4, 4];
  let ending: number[] | undefined;
  // How many bars back to copy, while "same again" signs stand for the notes.
  let copied = 0;

  childrenOf(part, 'measure').forEach((element) => {
    const measure: WrittenMeasure = {
      hits: [],
      tempos: [],
      timeSig,
      filled: 0,
      isPartial: element.getAttribute('implicit') === 'yes',
      startsRepeat: false,
      endsRepeat: false,
      hasSegno: false,
      hasCoda: false,
      isFine: false,
      toCoda: false,
    };
    let at = 0;
    let chordAt = 0;
    let endsEnding = false;
    let graceNotes: string[][] = [];
    let chordMarks = new Set<string>();
    const readNote = (note: Element) => {
      const isGrace = !!childOf(note, 'grace');
      const isChord = !!childOf(note, 'chord');
      const length = isGrace
        ? 0
        : (numberOf(note, 'duration') ?? 0) / divisions;
      const drum = childOf(note, 'cue') ? undefined : keyOf(note, sounds);
      const marks = new Set(
        childrenOf(note, 'notations').flatMap((notations) =>
          [...notations.children]
            .filter(({ localName }) =>
              ['articulations', 'technical'].includes(localName),
            )
            .flatMap(({ children }) =>
              [...children].map(({ localName }) => localName),
            ),
        ),
      );

      // Signs for everything in a chord are kept with the first of its notes.
      if (isChord) {
        chordMarks.forEach((mark) => marks.add(mark));
      } else {
        chordMarks = marks;
        chordAt = at;
        at += length;
      }

      // The rest of a tied note isn't hit again.
      if (
        !drum ||
        childrenOf(note, 'tie').some(
          (tie) => tie.getAttribute('type') === 'stop',
        )
      ) {
        return;
      }

      const { key, sound } = drum;

      if (isGrace) {
        if (isChord && graceNotes.length > 0) {
          graceNotes[graceNotes.length - 1].push(key);
        } else {
          graceNotes.push([key]);
        }

        return;
      }

      measure.hits.push({
        at: chordAt,
        key,
        isAccent: marks.has('accent') || marks.has('strong-accent'),
        isGhost:
          childOf(note, 'notehead')?.getAttribute('parentheses') === 'yes',
        hatMark: readHatMark(key, sound, marks),
        graceNotes,
      });
      graceNotes = [];
    };
    const readAttributes = (attributes: Element) => {
      divisions = numberOf(attributes, 'divisions') ?? divisions;

      const time = childOf(attributes, 'time');
      const beats = (textOf(time, 'beats') ?? '')
        .split('+')
        .reduce((sum, count) => sum + Number.parseInt(count, 10), 0);
      const beatType = numberOf(time, 'beat-type');

      if (beats > 0 && beatType) {
        timeSig = [beats, beatType];
        measure.timeSig = timeSig;
      }

      childrenOf(attributes, 'measure-style').forEach((style) => {
        const repeat = childOf(style, 'measure-repeat');

        if (repeat) {
          copied =
            repeat.getAttribute('type') === 'stop'
              ? 0
              : Number.parseInt(repeat.textContent ?? '', 10) || 1;
        }
      });
    };
    const readDirection = (direction: Element) => {
      const bpm = readTempo(direction);

      if (bpm) {
        const offset = (numberOf(direction, 'offset') ?? 0) / divisions;

        measure.tempos.push({ at: Math.max(0, at + offset), bpm });
      }

      readSigns(direction, measure);
    };
    const readBarline = (barline: Element) => {
      const repeat = childOf(barline, 'repeat');
      const bracket = childOf(barline, 'ending');

      if (repeat?.getAttribute('direction') === 'forward') {
        measure.startsRepeat = true;
      } else if (repeat) {
        measure.endsRepeat = true;
        measure.repeatTimes =
          Number.parseInt(repeat.getAttribute('times') ?? '', 10) || undefined;
      }

      if (bracket?.getAttribute('type') === 'start') {
        ending = (bracket.getAttribute('number') ?? '1')
          .split(/[\s,]+/)
          .map(Number)
          .filter((number) => number > 0);
      } else if (bracket) {
        endsEnding = true;
      }
    };
    const moveBy = (move: Element, direction: number) => {
      const length = (numberOf(move, 'duration') ?? 0) / divisions;

      at = Math.max(0, at + direction * length);
    };
    const readers: Record<string, (child: Element) => void> = {
      note: readNote,
      attributes: readAttributes,
      barline: readBarline,
      direction: readDirection,
      sound: readDirection,
      backup: (child) => moveBy(child, -1),
      forward: (child) => moveBy(child, 1),
    };

    [...element.children].forEach((child) => {
      readers[child.localName]?.(child);
      measure.filled = Math.max(measure.filled, at);
    });

    measure.ending = ending;

    if (endsEnding) {
      ending = undefined;
    }

    if (copied > 0 && measure.hits.length === 0) {
      measure.hits = measures[measures.length - copied]?.hits ?? [];
    }

    measures.push(measure);
  });

  return measures;
}

/** The last time round that the endings from here on are for. */
function lastEnding(measures: WrittenMeasure[], index: number): number {
  let last = 0;

  for (let i = index; measures[i]?.ending; i += 1) {
    last = Math.max(last, ...measures[i].ending!);
  }

  return last;
}

/** Whether the bar is in an ending that doesn't go back for another time. */
function isFinalEnding(measures: WrittenMeasure[], index: number): boolean {
  const { ending } = measures[index];

  for (let i = index; measures[i]?.ending === ending; i += 1) {
    if (measures[i].endsRepeat) {
      return false;
    }
  }

  return true;
}

/** The bars in the order they are played. */
function playingOrder(measures: WrittenMeasure[]): number[] {
  const order: number[] = [];
  let index = 0;
  let repeatStart = 0;
  let time = 1;
  // After a D.C. or D.S., repeats are played once, with the last ending.
  let hasJumped = false;

  while (index < measures.length && order.length < MAX_MEASURES) {
    const measure = measures[index];
    const { ending } = measure;
    const hasLeftEnding = !ending && !!measures[index - 1]?.ending;

    if ((measure.startsRepeat || hasLeftEnding) && index !== repeatStart) {
      repeatStart = index;
      time = 1;
    }

    const isSkipped =
      ending &&
      !(hasJumped ? isFinalEnding(measures, index) : ending.includes(time));

    if (isSkipped) {
      index += 1;
    } else {
      order.push(index);

      const times =
        measure.repeatTimes ?? Math.max(2, lastEnding(measures, index));
      const coda = measures.findIndex(({ hasCoda }) => hasCoda);

      if (hasJumped && measure.isFine) {
        break;
      }

      if (hasJumped && measure.toCoda && coda > index) {
        index = coda;
      } else if (measure.endsRepeat && !hasJumped && time < times) {
        time += 1;
        index = repeatStart;
      } else if (measure.jump && !hasJumped) {
        hasJumped = true;
        index =
          measure.jump === 'start'
            ? 0
            : Math.max(
                0,
                measures.findIndex(({ hasSegno }) => hasSegno),
              );
      } else {
        if (measure.endsRepeat) {
          repeatStart = index + 1;
          time = 1;
        }

        index += 1;
      }
    }
  }

  return order;
}

const quartersIn = ([beats, beatType]: [number, number]) =>
  (beats * 4) / beatType;

/** The time signature of a bar with fewer or more beats than it should have. */
function timeSigFor(
  quarters: number,
  [, beatType]: [number, number],
): [number, number] {
  const type =
    [beatType, 4, 8, 16, 32].find((value) => {
      const beats = (quarters * value) / 4;

      return Math.abs(beats - Math.round(beats)) < TOLERANCE;
    }) ?? 32;

  return [Math.max(1, Math.round((quarters * type) / 4)), type];
}

/** Everything hit at the same moment, in whichever voice it is written. */
function toOnsets(hits: (Hit & { tick: number })[]): Onset[] {
  const byTick = new Map<number, Hit[]>();

  hits.forEach((hit) =>
    byTick.set(hit.tick, [...(byTick.get(hit.tick) ?? []), hit]),
  );

  return [...byTick.entries()]
    .sort(([a], [b]) => a - b)
    .map(([tick, together]) => {
      const keysWhere = (test: (hit: Hit) => boolean) => {
        const keys = sortKeys(together.filter(test).map(({ key }) => key));

        return keys.length > 0 ? keys : undefined;
      };
      const graceNotes = together.flatMap((hit) => hit.graceNotes);

      return {
        tick,
        keys: keysWhere(() => true) ?? [],
        accents: keysWhere(({ isAccent }) => isAccent),
        ghosts: keysWhere(({ isGhost }) => isGhost),
        hatMark: together.find(({ hatMark }) => hatMark)?.hatMark,
        graceNotes:
          graceNotes.length > 0
            ? graceNotes.map((keys) => sortKeys(keys))
            : undefined,
      };
    });
}

export function readMusicXml(xml: string): WrittenMusic {
  const root = new DOMParser().parseFromString(
    xml,
    'application/xml',
  ).documentElement;

  if (root.localName !== 'score-partwise') {
    throw new Error('not a MusicXML score');
  }

  const measures = readMeasures(findDrumPart(root), readSounds(root));
  const timeSignatures: WrittenMusic['timeSignatures'] = [];
  const tempos: WrittenMusic['tempos'] = [];
  const hits: (Hit & { tick: number })[] = [];
  const barTicks: number[] = [];
  const startingBpm: number[] = [];
  const toTicks = (quarters: number) => Math.round(quarters * RESOLUTION);
  const addTempo = (tick: number, bpm: number) => {
    if (tempos[tempos.length - 1]?.bpm !== bpm) {
      tempos.push({ tick, bpm });
    }
  };
  let bpm =
    measures.flatMap((measure) => measure.tempos)[0]?.bpm ?? DEFAULT_BPM;
  let tick = 0;

  measures.forEach((measure) => {
    startingBpm.push(bpm);
    bpm = measure.tempos[measure.tempos.length - 1]?.bpm ?? bpm;
  });

  playingOrder(measures).forEach((index, place) => {
    const measure = measures[index];
    const full = quartersIn(measure.timeSig);
    const isShort =
      measure.isPartial &&
      measure.filled > 0 &&
      measure.filled < full - TOLERANCE;
    const isLong = measure.filled > full + TOLERANCE;
    // Notes that lead into the first bar go at the end of one of their own.
    const lead = isShort && place === 0 ? full - measure.filled : 0;
    const isOdd = isLong || (isShort && place > 0);
    const quarters = isOdd ? measure.filled : full;
    const [numerator, denominator] = isOdd
      ? timeSigFor(quarters, measure.timeSig)
      : measure.timeSig;
    const last = timeSignatures[timeSignatures.length - 1];
    const startTick = tick;

    barTicks.push(tick);

    if (last?.numerator !== numerator || last.denominator !== denominator) {
      timeSignatures.push({ tick, numerator, denominator });
    }

    addTempo(startTick, startingBpm[index]);
    measure.tempos.forEach((tempo) =>
      addTempo(
        tempo.at === 0 ? startTick : startTick + toTicks(lead + tempo.at),
        tempo.bpm,
      ),
    );
    measure.hits.forEach((hit) =>
      hits.push({ ...hit, tick: startTick + toTicks(lead + hit.at) }),
    );
    tick += toTicks(quartersIn([numerator, denominator]));
  });

  return {
    resolution: RESOLUTION,
    // Two at the same moment leave only the later one.
    tempos: tempos.filter(
      (tempo, index) => tempos[index + 1]?.tick !== tempo.tick,
    ),
    timeSignatures,
    onsets: toOnsets(hits),
    barTicks,
    endTick: tick,
  };
}

/** The speeds and bars as a chart file, for everything that works from one. */
export function timingChart({
  resolution,
  tempos,
  timeSignatures,
}: Pick<WrittenMusic, 'resolution' | 'tempos' | 'timeSignatures'>): Uint8Array {
  const events = [
    ...timeSignatures.map(({ tick, numerator, denominator }) => ({
      tick,
      text: `TS ${numerator} ${Math.log2(denominator)}`,
    })),
    ...tempos.map(({ tick, bpm }) => ({
      tick,
      text: `B ${Math.round(bpm * 1000)}`,
    })),
  ].sort((a, b) => a.tick - b.tick);

  return new TextEncoder().encode(
    [
      '[Song]',
      '{',
      `  Resolution = ${resolution}`,
      '}',
      '[SyncTrack]',
      '{',
      ...events.map(({ tick, text }) => `  ${tick} = ${text}`),
      '}',
      '',
    ].join('\n'),
  );
}

/** As text, whichever of the encodings that XML allows it was saved in. */
export function decodeXml(bytes: Uint8Array): string {
  const [first, second] = bytes;

  if (first === 0xfe && second === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }

  return new TextDecoder(
    first === 0xff && second === 0xfe ? 'utf-16le' : 'utf-8',
  ).decode(bytes);
}
