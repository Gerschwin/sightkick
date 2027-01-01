import { range, sortBy } from 'es-toolkit';
import { Hand, otherHand, Stroke } from '../../../chart-parser/sticking';

const GRACE_SPACING_SECONDS = 0.035;
// A hand needs at least this long to come from a stroke of its own.
const FREE_SECONDS = 0.06;

/**
 * What each stick plays, in order. The soft strokes of a flam or drag go to the
 * other hand, unless it is busy.
 */
export function strokesByHand(strokes: Stroke[]): Record<Hand, Stroke[]> {
  const playedBy = (hand: Hand) =>
    strokes.filter((stroke) => stroke.hand === hand);
  const main = { left: playedBy('left'), right: playedBy('right') };
  const withGraceStrokes = (hand: Hand) => {
    const added = main[otherHand(hand)].flatMap((stroke) => {
      const count = stroke.graceNotes ?? 0;
      const first = stroke.time - count * GRACE_SPACING_SECONDS;
      const isBusy =
        count > 0 &&
        main[hand].some(
          ({ time }) => time > first - FREE_SECONDS && time <= stroke.time,
        );

      return isBusy
        ? []
        : range(count).map(
            (index): Stroke => ({
              ...stroke,
              hand,
              time: first + index * GRACE_SPACING_SECONDS,
              isAccent: false,
              isGhost: true,
            }),
          );
    });

    return added.length > 0
      ? sortBy([...main[hand], ...added], ['time'])
      : main[hand];
  };

  return {
    left: withGraceStrokes('left'),
    right: withGraceStrokes('right'),
  };
}
