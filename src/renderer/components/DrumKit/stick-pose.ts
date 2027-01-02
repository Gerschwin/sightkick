import { clamp } from 'es-toolkit';
import { Hand, HatOpening, Stroke } from '../../../chart-parser/sticking';
import { lowerBound } from '../../helpers';
import { HAND_HOME, PIECE_BY_ID, pieceIdOf, REST_PIECE_ID } from './constants';

export interface Point {
  x: number;
  y: number;
}

export interface StickPose {
  /** The hand, which the stick turns about. */
  grip: Point;
  tip: Point;
  /** The short end, behind the hand. */
  butt: Point;
  /** How much the hand has to do with what is being played now, from 0 to 1. */
  presence: number;
}

// From the hand to the tip, for a stick lying flat.
const REACH = 92;
const BUTT_LENGTH = 24;
// The kit is seen from above at an angle, which shortens what points away from
// the drummer, and what points up.
const FLAT_SCALE = 0.8;
const UP_SCALE = 0.9;
const MAX_ANGLE = (52 * Math.PI) / 180;
const LONG_GAP_SECONDS = 0.4;
// How high a stick waits in a long gap, compared with a full stroke.
const WAITING_HEIGHT = 0.55;
const MAX_TRAVEL_SECONDS = 0.32;
const HAND_LIFT = 14;
// Keeps the sticks apart when both play the same drum.
const SIDE_STEP = 13;
const IDLE_FROM_SECONDS = 0.7;
const IDLE_FADE_SECONDS = 0.4;
const PEDAL_DOWN_SECONDS = 0.07;
const PEDAL_UP_SECONDS = 0.14;
const HAT_MOVE_SECONDS = 0.07;
const smooth = (value: number) => {
  const x = clamp(value, 0, 1);

  return x * x * (3 - 2 * x);
};
const between = (from: Point, to: Point, progress: number): Point => ({
  x: from.x + (to.x - from.x) * progress,
  y: from.y + (to.y - from.y) * progress,
});

/** Index of the first stroke later than `time`. */
export function nextStrokeIndex(strokes: Stroke[], time: number): number {
  return lowerBound(strokes.length, (index) => strokes[index].time > time);
}

/** Where a hand's stick lands on a drum or cymbal. */
export function strikePoint(pieceId: string, hand: Hand): Point {
  const { x, y, ry, depth, body } = PIECE_BY_ID.get(pieceId)!;

  return {
    x: x + (hand === 'left' ? -SIDE_STEP : SIDE_STEP),
    // Cymbals are played on the near side of the bell.
    y: y + 2 + (depth || body ? 0 : ry * 0.38),
  };
}

/** Where the hand is held to play something. */
function gripPoint(strike: Point, hand: Hand): Point {
  const dx = HAND_HOME[hand].x - strike.x;
  const dy = (HAND_HOME[hand].y - strike.y) / FLAT_SCALE;
  const distance = Math.hypot(dx, dy) || 1;

  return {
    x: strike.x + (dx / distance) * REACH,
    y: strike.y + (dy / distance) * REACH * FLAT_SCALE,
  };
}

/** How far the stick is raised, flat on the drum at every stroke. */
function stickAngle(
  sinceStroke: number,
  untilStroke: number,
  next: Stroke | undefined,
): number {
  const gap = sinceStroke + untilStroke;
  const loudness = next?.isGhost ? 0.5 : 1;
  const accent = next?.isAccent ? 1.15 : 1;
  // Fast strokes stay low, as they do in real hands.
  const full = MAX_ANGLE * Math.min(1, 0.1 + gap * 2.2) * loudness * accent;
  const isLong = gap > LONG_GAP_SECONDS;
  const waiting = isLong ? full * WAITING_HEIGHT : full;
  const rising = waiting * smooth(sinceStroke / Math.min(gap * 0.5, 0.16));
  const raised = isLong
    ? rising + (full - waiting) * smooth((0.36 - untilStroke) / 0.18)
    : rising;
  const fall = Math.min(gap * 0.45, 0.1);

  return untilStroke < fall
    ? raised * (1 - (1 - untilStroke / fall) ** 1.6)
    : raised;
}

/**
 * Where a stick is at a moment. The hand stays by the drum it is playing while
 * the stick turns about it, and moves across in time for the next drum.
 */
export function stickPose(
  strokes: Stroke[],
  hand: Hand,
  time: number,
): StickPose {
  const index = nextStrokeIndex(strokes, time);
  const previous = strokes[index - 1];
  const next = strokes[index];
  const sinceStroke = previous ? time - previous.time : Infinity;
  const untilStroke = next ? next.time - time : Infinity;
  const gap = sinceStroke + untilStroke;
  const fromId = previous ? pieceIdOf(previous) : REST_PIECE_ID;
  const toId = next ? pieceIdOf(next) : fromId;
  const from = strikePoint(fromId, hand);
  const to = strikePoint(toId, hand);
  // Gets there a little early, ready to come down.
  const settle = Math.min(gap * 0.08, 0.05);
  const travel = Math.min(gap * 0.8, MAX_TRAVEL_SECONDS);
  const progress =
    fromId === toId ? 0 : smooth(1 - (untilStroke - settle) / travel);
  const lift = HAND_LIFT * Math.sin(Math.PI * progress);
  const strike = between(from, to, progress);
  const held = between(gripPoint(from, hand), gripPoint(to, hand), progress);
  const grip = { x: held.x, y: held.y - lift };
  const angle = stickAngle(sinceStroke, untilStroke, next);
  const tip = {
    x: grip.x + (strike.x - held.x) * Math.cos(angle),
    y:
      grip.y +
      (strike.y - held.y) * Math.cos(angle) -
      REACH * UP_SCALE * Math.sin(angle),
  };
  const length = Math.hypot(tip.x - grip.x, tip.y - grip.y) || 1;

  return {
    grip,
    tip,
    butt: {
      x: grip.x - ((tip.x - grip.x) / length) * BUTT_LENGTH,
      y: grip.y - ((tip.y - grip.y) / length) * BUTT_LENGTH,
    },
    presence:
      1 -
      smooth(
        (Math.min(sinceStroke, untilStroke) - IDLE_FROM_SECONDS) /
          IDLE_FADE_SECONDS,
      ),
  };
}

/** How far down the kick pedal is, from 0 to 1, which it reaches on the beat. */
export function pedalPress(kicks: Stroke[], time: number): number {
  const index = nextStrokeIndex(kicks, time);
  const previous = kicks[index - 1];
  const next = kicks[index];

  return smooth(
    Math.max(
      previous ? 1 - (time - previous.time) / PEDAL_UP_SECONDS : 0,
      next ? 1 - (next.time - time) / PEDAL_DOWN_SECONDS : 0,
    ),
  );
}

/** How open the hi-hat is, from 0 to 1. It is shut by the end of each. */
export function hatOpenness(openings: HatOpening[], time: number): number {
  const index = lowerBound(
    openings.length,
    (candidate) => openings[candidate].start > time,
  );
  const last = openings[index - 1] as HatOpening | undefined;

  return last
    ? smooth(Math.min(time - last.start, last.end - time) / HAT_MOVE_SECONDS)
    : 0;
}
