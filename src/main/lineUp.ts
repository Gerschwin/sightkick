import fs from 'fs';
import path from 'path';
import { LineUpPoint } from '../types';

// With the song, so that it goes wherever the song does.
const LINE_UP_FILE = 'line-up.json';

function isPoint(value: unknown): value is LineUpPoint {
  const { bar, seconds } = (value ?? {}) as Partial<LineUpPoint>;

  return Number.isInteger(bar) && bar! >= 0 && Number.isFinite(seconds);
}

/** Two or more points that go forwards, which is all that can be used. */
export function isLineUp(value: unknown): value is LineUpPoint[] {
  return (
    Array.isArray(value) &&
    value.length > 1 &&
    value.every(isPoint) &&
    value.every(
      ({ bar, seconds }, index) =>
        index === 0 ||
        (bar > value[index - 1].bar && seconds > value[index - 1].seconds),
    )
  );
}

export function readLineUp(dir: string): LineUpPoint[] | undefined {
  try {
    const { points } = JSON.parse(
      fs.readFileSync(path.join(dir, LINE_UP_FILE), 'utf-8'),
    );

    return isLineUp(points) ? points : undefined;
  } catch {
    return undefined;
  }
}

export function writeLineUp(dir: string, points: LineUpPoint[]): void {
  fs.writeFileSync(
    path.join(dir, LINE_UP_FILE),
    JSON.stringify({ version: 1, points }, undefined, 2),
  );
}
