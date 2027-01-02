import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Stroke } from '../../../chart-parser/sticking';
import { InputMapping } from '../../../types';
import { inputBus } from '../../input';
import { Engine } from '../../services/engine';
import { DrumKit } from './DrumKit';

const crash = (time: number, isSecondCrash?: boolean): Stroke => ({
  time,
  element: 'crash',
  hand: 'right',
  isAccent: false,
  isGhost: false,
  isSecondCrash,
});

function setup(
  strokes: Stroke[],
  hasTwoCrashes: boolean,
  time: number,
  mapping: InputMapping = { crash: ['midi:49'] },
) {
  const flashed: (string | undefined)[] = [];

  Element.prototype.animate = function animate(this: HTMLElement) {
    flashed.push(this.dataset.testid);

    return {} as Animation;
  };
  vi.spyOn(inputBus, 'subscribe').mockImplementation((listener) => {
    hit = () => listener({ controlId: 'midi:49', value: 100 });

    return () => {};
  });

  let hit = () => {};

  render(
    <DrumKit
      engine={
        {
          timeStore: { get: () => time, subscribe: () => () => {} },
          displayLead: 0,
        } as unknown as Engine
      }
      sticking={{ strokes, hasTwoCrashes, isGuess: false }}
      delaySeconds={0}
      mapping={mapping}
    />,
  );
  act(() => hit());

  return flashed;
}

describe('DrumKit crashes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(Element.prototype, 'animate');
  });

  it('draws one crash unless the chart uses two', () => {
    expect(setup([crash(1)], false, 1)).toEqual(['kit-hit-crash']);
    expect(screen.queryByTestId('kit-note-crash2')).toBeNull();
  });

  it('rings whichever crash was called for, from any crash pad', () => {
    const strokes = [crash(1), crash(2, true)];

    expect(setup(strokes, true, 1.9)).toEqual(['kit-hit-crash2']);
    expect(screen.getByTestId('kit-note-crash')).toBeInTheDocument();
    expect(screen.getByTestId('kit-note-crash2')).toBeInTheDocument();
  });

  it('rings the crash that was hit once each has its own pad', () => {
    const strokes = [crash(1), crash(2, true)];
    const own = { crash: ['midi:49'], crash2: ['midi:57'] };
    const swapped = { crash: ['midi:57'], crash2: ['midi:49'] };

    expect(setup(strokes, true, 2, own)).toEqual(['kit-hit-crash']);
    expect(setup(strokes, true, 1, swapped)).toEqual(['kit-hit-crash2']);
  });

  it('rings the only crash from the second pad, in charts with one', () => {
    expect(setup([crash(1)], false, 1, { crash2: ['midi:49'] })).toEqual([
      'kit-hit-crash',
    ]);
  });
});

describe('DrumKit hi-hat pedal', () => {
  it('only moves in charts that say when', () => {
    const show = (hatOpenings?: { start: number; end: number }[]) =>
      render(
        <DrumKit
          engine={
            {
              timeStore: { get: () => 1.12, subscribe: () => () => {} },
              displayLead: 0,
            } as unknown as Engine
          }
          sticking={{
            strokes: [],
            hasTwoCrashes: false,
            isGuess: false,
            hatOpenings,
          }}
          delaySeconds={0}
          mapping={{}}
        />,
      );
    const { unmount } = show();

    expect(screen.queryByTestId('hat-pedal-down')).toBeNull();
    unmount();
    show([{ start: 1, end: 1.25 }]);
    expect(screen.getByTestId('hat-pedal-down')).toHaveAttribute(
      'opacity',
      '0.00',
    );
  });
});
