import { clamp } from 'es-toolkit';
import { RenderData } from '../../../chart-parser/types';

export const MIN_ZOOM = 0.5;

export const MAX_ZOOM_SETTING = 2;

// The bigger the staff, the further it moves with each picture on the screen,
// which can look jerky at 60 Hz however even the movement is. This fills most of
// a full HD screen, with the kit showing.
const MAX_FIT = 1.5;
// A staff that stays put can't look jerky, but shouldn't be huge either.
const MAX_STILL_FIT = 1.6;
const MAX_ZOOM = 3;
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
  /** The width of a sheet that stays put, all of which has to fit. */
  stillWidth?: number;
}

export function averageBarWidth(renderData: RenderData[]): number {
  const anchors = renderData.flatMap(({ strip }) => strip?.anchors ?? []);

  return anchors.length === 0
    ? 0
    : (anchors[anchors.length - 1].x - anchors[0].x) / renderData.length;
}

export interface FitZoom {
  /**
   * Fills the window, while keeping the next two bars or so in view and the
   * movement smooth.
   */
  fit: number;
  /** As big as everything can be without going off the screen. */
  max: number;
}

export function fitZoom({
  available,
  natural,
  barWidth,
  playhead,
  stillWidth,
}: FitZoomParams): FitZoom {
  if (natural.height <= 0 || available.height <= 0) {
    return { fit: 1, max: MAX_ZOOM };
  }

  const max = clamp(
    Math.min(
      available.height / natural.height,
      natural.width > 0 ? available.width / natural.width : Infinity,
      stillWidth ? available.width / stillWidth : Infinity,
    ),
    MIN_ZOOM,
    MAX_ZOOM,
  );

  if (stillWidth) {
    return { fit: Math.min(max, MAX_STILL_FIT), max };
  }

  const twoBars =
    barWidth > 0
      ? (available.width * (1 - playhead)) / (barWidth * BARS_AHEAD)
      : Infinity;

  return { fit: Math.min(max, MAX_FIT, Math.max(1, twoBars)), max };
}

/** The most the zoom setting can add to `fit`, in the setting's steps. */
export function maxZoomSetting({ fit, max }: FitZoom): number {
  return clamp(Math.floor((max / fit) * 10) / 10, 1, MAX_ZOOM_SETTING);
}
