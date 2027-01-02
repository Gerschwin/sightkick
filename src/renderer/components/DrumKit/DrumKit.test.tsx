import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Stroke } from '../../../chart-parser/sticking';
import { InputMapping } from '../../../types';
import { inputBus } from '../../input';
import { Engine } from '../../services/engine';
import { piecesWithPads, strokesOnPieces } from './constants';
import { DrumKit } from './DrumKit';

const crash = (time: number, isSecondCrash?: boolean): Stroke => ({
  time,
  element: 'crash',
  hand: 'right',
  isAccent: false,
  isGhost: false,
  isSecondCrash,
});

function setup(strokes: Stroke[], mapping: InputMapping) {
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
          timeStore: { get: () => 1, subscribe: () => () => {} },
          displayLead: 0,
        } as unknown as Engine
      }
      sticking={{ strokes, isGuess: false }}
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

  it('draws one crash with one pad for it, whatever the chart uses', () => {
    const strokes = [crash(1), crash(2, true)];

    expect(setup(strokes, { crash: ['midi:49'] })).toEqual(['kit-hit-crash']);
    expect(screen.queryByTestId('kit-note-crash2')).toBeNull();
  });

  it('draws two with a pad for each, and rings the one that was hit', () => {
    const own = { crash: ['midi:49'], crash2: ['midi:57'] };
    const swapped = { crash: ['midi:57'], crash2: ['midi:49'] };

    expect(setup([crash(1)], own)).toEqual(['kit-hit-crash']);
    expect(setup([crash(1)], swapped)).toEqual(['kit-hit-crash2']);
  });

  it('rings the only crash when its pad is set up as the second', () => {
    expect(setup([crash(1)], { crash2: ['midi:49'] })).toEqual([
      'kit-hit-crash',
    ]);
  });
});

describe('the pieces of the kit', () => {
  const ids = (mapping: InputMapping) =>
    piecesWithPads(mapping)
      .map(({ id }) => id)
      .sort();

  it('are those in the drum mapping', () => {
    expect(ids({ snare: ['midi:38'], kick: ['midi:36'], ride: [] })).toEqual([
      'kick',
      'snare',
    ]);
  });

  it('are one of each when nothing is mapped', () => {
    expect(ids({})).toEqual([
      'crash',
      'hihat',
      'kick',
      'ride',
      'snare',
      'tom1',
      'tom2',
      'tom3',
    ]);
  });

  it('leave out what has no pad, and share one crash', () => {
    const ride = { ...crash(3), element: 'ride' };
    const played = strokesOnPieces(
      [crash(1), crash(2, true), ride],
      piecesWithPads({ crash: ['midi:49'] }),
    );

    expect(played.map(({ time }) => time)).toEqual([1, 2]);
    expect(played.some(({ isSecondCrash }) => isSecondCrash)).toBe(false);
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
