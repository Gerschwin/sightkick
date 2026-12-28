import { ON_TIME_MS, TIMING_BANDS } from './constants';

export function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function timingPoints(offsetMs: number): number {
  return (
    TIMING_BANDS.find(({ withinMs }) => Math.abs(offsetMs) <= withinMs)
      ?.points ?? 0
  );
}

export function isOnTime(offsetMs: number): boolean {
  return Math.abs(offsetMs) <= ON_TIME_MS;
}

export function describeOffset(offsetMs: number, unit = ''): string {
  if (isOnTime(offsetMs)) {
    return 'on time';
  }

  return `${Math.round(Math.abs(offsetMs))}${unit} ${
    offsetMs > 0 ? 'late' : 'early'
  }`;
}
