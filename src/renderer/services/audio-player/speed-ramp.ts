import { SpeedRamp } from './types';

/** How fast a loop goes the `round`th time, counting from nought. */
export function speedOfRound(
  base: number,
  ramp: SpeedRamp | undefined,
  round: number,
): number {
  return !ramp || base >= ramp.max
    ? base
    : Math.min(ramp.max, base + Math.floor(round / ramp.rounds) * ramp.step);
}
