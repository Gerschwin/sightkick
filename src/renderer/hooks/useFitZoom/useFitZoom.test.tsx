import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RenderData } from '../../../chart-parser/types';
import { useFitZoom } from './useFitZoom';

const NATURAL_HEIGHT = 600;
const LONG_BARS = [
  { strip: { anchors: [{ x: 0 }, { x: 2000 }] } },
] as unknown as RenderData[];

function Staff({ isEnabled, zoom }: { isEnabled: boolean; zoom: number }) {
  const {
    zoom: fitted,
    maxSetting,
    viewportRef,
    contentRef,
  } = useFitZoom({
    isEnabled,
    zoom,
    renderData: LONG_BARS,
    playhead: 0.3,
  });

  return (
    <div ref={viewportRef}>
      <div
        ref={contentRef}
        data-testid="content"
        data-zoom={fitted}
        data-max={maxSetting}
      />
    </div>
  );
}

function renderStaff(props: { isEnabled: boolean; zoom: number }) {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(900);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function rect(this: Element) {
      const zoom = Number(this.getAttribute('data-zoom') ?? 1);

      return { width: 0, height: NATURAL_HEIGHT * zoom } as DOMRect;
    },
  );
  render(<Staff {...props} />);

  const { zoom, max } = screen.getByTestId('content').dataset;

  return { zoom: Number(zoom), max: max && Number(max) };
}

describe('useFitZoom', () => {
  afterEach(() => vi.restoreAllMocks());

  it('applies the zoom setting on top of the fitted size', () => {
    expect(renderStaff({ isEnabled: true, zoom: 1.2 })).toEqual({
      zoom: 1.2,
      max: 1.5,
    });
  });

  it('stops where the staff would go off the screen', () => {
    expect(renderStaff({ isEnabled: true, zoom: 2 }).zoom).toBeCloseTo(1.5);
  });

  it('leaves the page layout to the zoom setting alone', () => {
    expect(renderStaff({ isEnabled: false, zoom: 2 })).toEqual({
      zoom: 2,
      max: undefined,
    });
  });
});
