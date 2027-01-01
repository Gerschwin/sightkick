import { groupBy, median } from 'es-toolkit';
import { ExerciseStroke } from '../../../exercises';
import { Hit } from './hit-strength';

/** Fewer than this from either side says more about luck than hands. */
const MIN_HITS = 4;
/** Closer than this can't be told from an ordinary wobble. */
const EVEN_WITHIN = 0.08;

type PlayedStroke = ExerciseStroke & { value: number; isRepeat: boolean };

/** How much softer `b` is than `a`, as a share of the harder of the two. */
function difference(a: PlayedStroke[], b: PlayedStroke[]): number | undefined {
  if (a.length < MIN_HITS || b.length < MIN_HITS) {
    return undefined;
  }

  const [first, second] = [a, b].map((strokes) =>
    median(strokes.map(({ value }) => value)),
  );

  return (first - second) / Math.max(first, second);
}

const percent = (share: number) => `${Math.round(Math.abs(share) * 100)}%`;

/**
 * Puts into words how even the hands are. It can only go by the sticking that
 * is written, and compares like with like: the same drum, and accents apart
 * from the rest.
 */
export function compareHands(
  hits: readonly Hit[],
  strokes: ExerciseStroke[],
): string[] {
  const written = new Map(
    strokes.map((stroke) => [`${stroke.tick} ${stroke.drum}`, stroke]),
  );
  const repeats = new Set(
    strokes.filter(
      (stroke, index) =>
        stroke.hand !== undefined &&
        stroke.hand === strokes[index - 1]?.hand &&
        stroke.drum === strokes[index - 1].drum,
    ),
  );
  const played = hits.flatMap(({ tick, element, value }): PlayedStroke[] => {
    const stroke = written.get(`${tick} ${element}`);

    return stroke?.hand && !stroke.isGhost
      ? [{ ...stroke, value, isRepeat: repeats.has(stroke) }]
      : [];
  });
  const groups = Object.values(
    groupBy(played, ({ drum, isAccent }) => `${drum} ${isAccent}`),
  ).sort((a, b) => b.length - a.length);
  const found = (
    compare: (group: PlayedStroke[]) => number | undefined,
  ): number | undefined =>
    groups.map(compare).find((share) => share !== undefined);
  const hands = found((group) =>
    difference(
      group.filter(({ hand }) => hand === 'right'),
      group.filter(({ hand }) => hand === 'left'),
    ),
  );
  const doubles = found((group) =>
    difference(
      group.filter(({ isRepeat }) => !isRepeat),
      group.filter(({ isRepeat }) => isRepeat),
    ),
  );
  const lines: string[] = [];

  if (hands !== undefined) {
    const [softer, harder] = hands > 0 ? ['Left', 'right'] : ['Right', 'left'];

    lines.push(
      Math.abs(hands) < EVEN_WITHIN
        ? 'Both hands sound even'
        : `${softer} hand ${percent(hands)} softer than ${harder}`,
    );
  }

  if (doubles !== undefined && doubles >= EVEN_WITHIN) {
    lines.push(`Second stroke of doubles ${percent(doubles)} softer`);
  }

  return lines;
}
