import { clamp } from 'es-toolkit';
import { Hand, Stroke } from '../../../chart-parser/sticking';
import { lowerBound } from '../../helpers';
import { HAND_HOME, PIECE_BY_ID, pieceIdOf, REST_TIP } from './constants';

export interface Point {
  x: number;
  y: number;
}

export interface StickPose {
  tip: Point;
  butt: Point;
}

const STICK_LENGTH = 112;
const MAX_TRAVEL_SECONDS = 0.35;
const MAX_LIFT = 46;
const REST_LIFT = 12;
// Keeps the sticks apart when both play the same drum.
const SIDE_STEP = 12;

/** Index of the first stroke later than `time`. */
export function nextStrokeIndex(strokes: Stroke[], time: number): number {
  return lowerBound(strokes.length, (index) => strokes[index].time > time);
}

function strikePoint(stroke: Stroke | undefined, hand: Hand): Point {
  const piece = stroke && PIECE_BY_ID.get(pieceIdOf(stroke));

  return piece
    ? { x: piece.x + (hand === 'left' ? -SIDE_STEP : SIDE_STEP), y: piece.y }
    : REST_TIP[hand];
}

/**
 * Where a stick is at a moment: resting just above the drum it last struck,
 * then lifting across to arrive on the next one exactly on its beat.
 */
export function stickPose(
  strokes: Stroke[],
  hand: Hand,
  time: number,
): StickPose {
  const index = nextStrokeIndex(strokes, time);
  const previous = strokes[index - 1];
  const next = strokes[index];
  const from = strikePoint(previous, hand);
  const to = strikePoint(next ?? previous, hand);
  const gap = next && previous ? next.time - previous.time : MAX_TRAVEL_SECONDS;
  const travel = Math.min(gap, MAX_TRAVEL_SECONDS);
  const progress = next ? clamp(1 - (next.time - time) / travel, 0, 1) : 0;
  const eased = progress * progress * (3 - 2 * progress);
  // Fast strokes stay low, as they do in real hands.
  const swing =
    Math.sin(Math.PI * progress) * MAX_LIFT * (travel / MAX_TRAVEL_SECONDS);
  const sinceStroke = previous ? time - previous.time : MAX_TRAVEL_SECONDS;
  const rest = REST_LIFT * clamp(sinceStroke / 0.1, 0, 1) * (1 - progress);
  const tip = {
    x: from.x + (to.x - from.x) * eased,
    y: from.y + (to.y - from.y) * eased - swing - rest,
  };
  const home = HAND_HOME[hand];
  const distance = Math.hypot(home.x - tip.x, home.y - tip.y) || 1;

  return {
    tip,
    butt: {
      x: tip.x + ((home.x - tip.x) / distance) * STICK_LENGTH,
      y: tip.y + ((home.y - tip.y) / distance) * STICK_LENGTH,
    },
  };
}
