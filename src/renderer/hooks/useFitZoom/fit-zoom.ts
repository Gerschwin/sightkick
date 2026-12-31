import { clamp } from 'es-toolkit';
import { RenderData } from '../../../chart-parser/types';

export const MIN_ZOOM = 0.5;

const MAX_FIT = 2;
const BARS_AHEAD = 2;

interface Size {
  width: number;
  height: number;
}

interface FitZoomParams {
  available: Size;
  /** The size of everything on show at a zoom of 1. */
  natural: Size;
  barWidth: number;
  /** Where the playhead sits, from 0 at the left to 1 at the right. */
  playhead: number;
}

export function averageBarWidth(renderData: RenderData[]): number {
  const anchors = renderData.flatMap(({ strip }) => strip?.anchors ?? []);

  return anchors.length === 0
    ? 0
    : (anchors[anchors.length - 1].x - anchors[0].x) / renderData.length;
}

/**
 * The zoom that fills the window, short of hiding what is coming: it only goes
 * above 1 while the next two bars or so stay in view.
 */
export function fitZoom({
  available,
  natural,
  barWidth,
  playhead,
}: FitZoomParams): number {
  if (natural.height <= 0 || available.height <= 0) {
    return 1;
  }

  const limits = [available.height / natural.height];

  if (natural.width > 0) {
    limits.push(available.width / natural.width);
  }

  if (barWidth > 0) {
    limits.push(
      Math.max(1, (available.width * (1 - playhead)) / (barWidth * BARS_AHEAD)),
    );
  }

  return clamp(Math.min(...limits), MIN_ZOOM, MAX_FIT);
}
