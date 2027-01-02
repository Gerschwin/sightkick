import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { clamp } from 'es-toolkit';
import { RenderData } from '../../../chart-parser/types';
import {
  averageBarWidth,
  FitZoom,
  fitZoom,
  maxZoomSetting,
  MIN_ZOOM,
} from './fit-zoom';

interface UseFitZoomParams {
  isEnabled: boolean;
  /** The user's own zoom, on top of the one that fits. */
  zoom: number;
  renderData: RenderData[];
  playhead: number;
  /** The width of a sheet that stays put, all of which has to fit. */
  stillWidth?: number;
}

const MIN_CHANGE = 0.005;
// Any bigger than this and a scrollbar appears.
const MAX_EXCESS = 0.0001;

/** Sizes `contentRef`, and the companions above it, to fill `viewportRef`, following it as it is resized. */
export function useFitZoom({
  isEnabled,
  zoom,
  renderData,
  playhead,
  stillWidth,
}: UseFitZoomParams) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const companionsRef = useRef<HTMLDivElement>(null);
  const [limits, setLimits] = useState<FitZoom>({ fit: 1, max: Infinity });
  const fittedZoom = isEnabled
    ? clamp(limits.fit * zoom, MIN_ZOOM, limits.max)
    : zoom;
  const appliedZoom = useRef(fittedZoom);
  const measure = useCallback(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;

    if (!viewport || !content) {
      return;
    }

    const companions = companionsRef.current?.getBoundingClientRect();
    const style = getComputedStyle(viewport);
    const padding = (...sides: string[]) =>
      sides.reduce((sum, side) => sum + (parseFloat(side) || 0), 0);
    const next = fitZoom({
      available: {
        width:
          viewport.clientWidth - padding(style.paddingLeft, style.paddingRight),
        height:
          viewport.clientHeight -
          padding(style.paddingTop, style.paddingBottom),
      },
      natural: {
        width: (companions?.width ?? 0) / appliedZoom.current,
        height:
          ((companions?.height ?? 0) + content.getBoundingClientRect().height) /
          appliedZoom.current,
      },
      barWidth: averageBarWidth(renderData),
      playhead,
      stillWidth,
    });

    setLimits((previous) =>
      Math.abs(next.fit - previous.fit) < MIN_CHANGE &&
      Math.abs(next.max - previous.max) < MIN_CHANGE &&
      appliedZoom.current <= next.max + MAX_EXCESS
        ? previous
        : next,
    );
  }, [renderData, playhead, stillWidth]);

  // On every render, since what is on show can change without a resize.
  useLayoutEffect(() => {
    appliedZoom.current = fittedZoom;

    if (isEnabled) {
      measure();
    }
  });

  useLayoutEffect(() => {
    if (!isEnabled) {
      return undefined;
    }

    const observer = new ResizeObserver(measure);

    [viewportRef.current, contentRef.current, companionsRef.current].forEach(
      (el) => {
        if (el) {
          observer.observe(el);
        }
      },
    );

    return () => observer.disconnect();
  }, [isEnabled, measure]);

  return {
    zoom: fittedZoom,
    /** The highest useful zoom setting, or undefined if anything goes. */
    maxSetting: isEnabled ? maxZoomSetting(limits) : undefined,
    viewportRef,
    contentRef,
    companionsRef,
  };
}
