import { parseChartFile } from 'scan-chart';
import { describe, expect, it } from 'vitest';
import { decodeXml, readMusicXml, timingChart } from './musicxml';
import { ChartParser } from './parser';

const PLACES: Record<number, [string, string]> = {
  36: ['F4', 'normal'],
  37: ['C5', 'x'],
  38: ['C5', 'normal'],
  39: ['F5', 'normal'],
  42: ['G5', 'x'],
  44: ['D4', 'x'],
  46: ['E5', 'x'],
  52: ['B5', 'x'],
  53: ['F5', 'diamond'],
  55: ['B5', 'x'],
  56: ['E5', 'triangle'],
  57: ['B5', 'x'],
};

interface NoteOptions {
  inner?: string;
  notations?: string;
  parentheses?: boolean;
  duration?: number;
  hasSound?: boolean;
}

/** A note as MuseScore writes it, two of these units to a quarter note. */
function note(
  sound: number,
  {
    inner = '',
    notations = '',
    parentheses = false,
    duration = 2,
    hasSound = true,
  }: NoteOptions = {},
): string {
  const [place, head] = PLACES[sound];

  return `<note>${inner}<unpitched><display-step>${place[0]}</display-step>
    <display-octave>${place[1]}</display-octave></unpitched>
    ${inner.includes('grace') ? '' : `<duration>${duration}</duration>`}
    ${hasSound ? `<instrument id="P1-I${sound + 1}"/>` : ''}
    <notehead${parentheses ? ' parentheses="yes"' : ''}>${head}</notehead>
    <notations>${notations}</notations></note>`;
}

const rest = (duration: number) =>
  `<note><rest/><duration>${duration}</duration></note>`;
const CHORD = { inner: '<chord/>' };
const START = `<attributes><divisions>2</divisions>
  <time><beats>4</beats><beat-type>4</beat-type></time></attributes>`;

function score(measures: string[], drums = true): string {
  return `<?xml version="1.0"?><score-partwise version="3.1"><part-list>
    ${Object.keys(PLACES)
      .map(
        (sound) => `<midi-instrument id="P1-I${Number(sound) + 1}">
          <midi-unpitched>${Number(sound) + 1}</midi-unpitched>
          </midi-instrument>`,
      )
      .join('')}</part-list>
    <part id="P0"><measure><note><pitch><step>C</step><octave>4</octave></pitch>
      <duration>4</duration></note></measure></part>
    ${
      drums
        ? `<part id="P1">${measures
            .map((measure, index) => {
              const content = index === 0 ? START + measure : measure;

              return /<measure[ >]/.test(content)
                ? content
                : `<measure>${content}</measure>`;
            })
            .join('')}</part>`
        : ''
    }</score-partwise>`;
}

const keysOf = (xml: string) =>
  readMusicXml(xml).onsets.map(({ keys }) => keys);
/** Which bar is played when, where each has its own number of notes. */
const barsOf = (xml: string) => {
  const { onsets, endTick } = readMusicXml(xml);

  return Array.from(
    { length: endTick / 1920 },
    (_, bar) =>
      onsets.filter(({ tick }) => Math.floor(tick / 1920) === bar).length,
  );
};
/** A bar with this many notes in it. */
const bar = (count: number, before = '', after = '') =>
  before +
  Array.from({ length: count }, () => note(38, { duration: 1 })).join('') +
  rest(8 - count) +
  after;
const repeat = (direction: string) =>
  `<barline><repeat direction="${direction}"/></barline>`;
const ending = (number: string, type: string, inner = '') =>
  `<barline><ending number="${number}" type="${type}"/>${inner}</barline>`;
const sound = (attribute: string) =>
  `<direction><sound ${attribute}/></direction>`;

describe('readMusicXml', () => {
  it('tells pieces that are written in the same place by their sound', () => {
    expect(keysOf(score([note(57) + note(55) + note(52) + note(46)]))).toEqual([
      ['b/5/x2'],
      ['c/6/x2'],
      ['c/6/cx'],
      ['g/5/x2'],
    ]);
  });

  it('reads the cowbell, ride bell, cross-stick and hi-hat foot', () => {
    expect(keysOf(score([note(56) + note(53) + note(37) + note(44)]))).toEqual([
      ['e/5/tu'],
      ['f/5/d'],
      ['c/5/ci'],
      ['d/4/x2'],
    ]);
  });

  it('goes by where a note is when the file has no sounds', () => {
    const silent = { hasSound: false };

    expect(
      keysOf(
        score([
          note(36, silent) +
            note(56, silent) +
            note(57, silent) +
            note(37, silent),
        ]),
      ),
    ).toEqual([['f/4'], ['e/5/tu'], ['b/5/x2'], ['c/5/ci']]);
  });

  it('leaves out a sound that has no symbol', () => {
    expect(keysOf(score([note(39) + note(38)]))).toEqual([['c/5']]);
  });

  it('puts chords and voices together', () => {
    const { onsets } = readMusicXml(
      score([
        `${note(42) + note(38, CHORD) + note(42)}
         <backup><duration>4</duration></backup>${note(36)}`,
      ]),
    );

    expect(onsets.map(({ tick, keys }) => [tick, keys])).toEqual([
      [0, ['f/4', 'c/5', 'g/5/x2']],
      [480, ['g/5/x2']],
    ]);
  });

  it('marks open and closed hi-hats, also from the chord they are in', () => {
    const stopped = '<technical><stopped/></technical>';
    const { onsets } = readMusicXml(
      score([
        note(46) +
          note(36, { notations: stopped }) +
          note(42, CHORD) +
          note(42) +
          note(42, { notations: '<technical><open-string/></technical>' }),
      ]),
    );

    expect(onsets.map(({ hatMark }) => hatMark)).toEqual([
      'open',
      'closed',
      undefined,
      'open',
    ]);
  });

  it('reads accents, ghost notes and grace notes', () => {
    const accent = '<articulations><accent/></articulations>';
    const { onsets } = readMusicXml(
      score([
        note(38, { notations: accent }) +
          note(38, { parentheses: true }) +
          note(38, { inner: '<grace/>' }) +
          note(38, { inner: '<grace/>' }) +
          note(38),
      ]),
    );

    expect(onsets).toMatchObject([
      { tick: 0, accents: ['c/5'] },
      { tick: 480, ghosts: ['c/5'] },
      { tick: 960, graceNotes: [['c/5'], ['c/5']] },
    ]);
  });

  it("doesn't hit the rest of a tied note again", () => {
    expect(
      keysOf(score([note(38) + note(38, { inner: '<tie type="stop"/>' })])),
    ).toHaveLength(1);
  });

  it('writes repeats out', () => {
    expect(
      barsOf(
        score([
          bar(1),
          bar(2, repeat('forward')),
          bar(3, '', repeat('backward')),
          bar(4),
        ]),
      ),
    ).toEqual([1, 2, 3, 2, 3, 4]);
  });

  it('plays each ending in its turn', () => {
    expect(
      barsOf(
        score([
          bar(1, repeat('forward')),
          bar(
            2,
            ending('1, 2', 'start'),
            ending('1, 2', 'stop', '<repeat direction="backward"/>'),
          ),
          bar(3, ending('3', 'start'), ending('3', 'discontinue')),
          bar(4),
          bar(5, '', repeat('backward')),
        ]),
      ),
    ).toEqual([1, 2, 1, 2, 1, 3, 4, 5, 4, 5]);
  });

  it('follows D.S. al Coda, without the repeats', () => {
    expect(
      barsOf(
        score([
          bar(1),
          bar(2, sound('segno="a"'), repeat('backward')),
          bar(3, '', sound('tocoda="a"')),
          bar(4, '', sound('dalsegno="a"')),
          bar(5, sound('coda="a"')),
        ]),
      ),
    ).toEqual([1, 2, 1, 2, 3, 4, 2, 3, 5]);
  });

  it('follows D.C. al Fine', () => {
    expect(
      barsOf(
        score([
          bar(1),
          bar(2, '', sound('fine="yes"')),
          bar(3, '', sound('dacapo="yes"')),
        ]),
      ),
    ).toEqual([1, 2, 3, 1, 2]);
  });

  it('copies the bar before for a "same again" sign', () => {
    const style = (type: string, count = '') =>
      `<attributes><measure-style><measure-repeat type="${type}">${count}</measure-repeat></measure-style></attributes>`;

    expect(
      barsOf(score([bar(3), style('start', '1'), '', style('stop') + bar(1)])),
    ).toEqual([3, 3, 3, 1]);
  });

  it('puts notes that lead into the song at the end of a bar', () => {
    const { onsets, timeSignatures, endTick } = readMusicXml(
      score([note(38), bar(1)]).replace(
        '<measure><attr',
        '<measure implicit="yes"><attr',
      ),
    );

    expect(onsets.map(({ tick }) => tick)).toEqual([1440, 1920]);
    expect(timeSignatures).toHaveLength(1);
    expect(endTick).toBe(3840);
  });

  it('gives an odd bar its own time signature', () => {
    const { timeSignatures } = readMusicXml(
      score([
        bar(1),
        `<measure implicit="yes">${note(38) + note(38)}</measure>`,
        bar(1),
      ]),
    );

    expect(timeSignatures).toEqual([
      { tick: 0, numerator: 4, denominator: 4 },
      { tick: 1920, numerator: 2, denominator: 4 },
      { tick: 2880, numerator: 4, denominator: 4 },
    ]);
  });

  it('goes back to the speed a repeated bar was written at', () => {
    const { tempos } = readMusicXml(
      score([
        bar(1, sound('tempo="100"')),
        bar(2, sound('tempo="120"'), repeat('backward')),
      ]),
    );

    expect(tempos).toEqual([
      { tick: 0, bpm: 100 },
      { tick: 1920, bpm: 120 },
      { tick: 3840, bpm: 100 },
      { tick: 5760, bpm: 120 },
    ]);
  });

  it('works out the speed from a metronome mark', () => {
    const { tempos } = readMusicXml(
      score([
        bar(
          1,
          `<direction><direction-type><metronome><beat-unit>quarter</beat-unit>
           <beat-unit-dot/><per-minute>80</per-minute></metronome>
           </direction-type></direction>`,
        ),
      ]),
    );

    expect(tempos).toEqual([{ tick: 0, bpm: 120 }]);
  });

  it('refuses a score without drums, and anything else', () => {
    expect(() => readMusicXml(score([], false))).toThrow('no drum part');
    expect(() => readMusicXml('<html></html>')).toThrow();
    expect(() => readMusicXml('not xml')).toThrow();
  });
});

describe('music from a notation program', () => {
  const parse = (xml: string) => {
    const written = readMusicXml(xml);
    const chart = parseChartFile(timingChart(written), 'chart');

    return {
      chart,
      parser: new ChartParser(chart, false, 'expert', false, written),
    };
  };

  it('becomes bars of notes at the right speed', () => {
    const { chart, parser } = parse(
      score([
        sound('tempo="92.5"') + note(56) + rest(6),
        note(46) + rest(6),
        rest(8),
      ]),
    );

    expect(chart.tempos[0].beatsPerMinute).toBe(92.5);
    expect(parser.measures).toHaveLength(3);
    expect(parser.measures[0].notes[0]).toMatchObject({
      notes: ['e/5/tu'],
      tick: 0,
    });
    expect(parser.measures[1].notes[0].hatMark).toBe('open');
  });

  it('shows the speed of a dotted beat as it was written', () => {
    const { parser } = parse(
      score([
        `<attributes><time><beats>6</beats><beat-type>8</beat-type></time>
         </attributes>${sound('tempo="120"')}${note(38)}${rest(4)}`,
      ]),
    );

    expect(parser.measures[0].tempo).toMatchObject({ bpm: 80, dots: 1 });
  });
});

describe('decodeXml', () => {
  it('reads files saved as UTF-16', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x3c, 0, 0x61, 0, 0x3e, 0]);

    expect(decodeXml(bytes)).toBe('<a>');
    expect(decodeXml(new TextEncoder().encode('<é>'))).toBe('<é>');
  });
});
