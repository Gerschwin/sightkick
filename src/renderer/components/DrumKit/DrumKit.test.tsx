import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Stroke } from '../../../chart-parser/sticking';
import { InputMapping } from '../../../types';
import { inputBus } from '../../input';
import { Engine } from '../../services/engine';
import { pieceIdOf, piecesWithPads, strokesOnPieces } from './constants';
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

  it('rings the snare when its rim is hit, and lights the rim for it', () => {
    expect(setup([], { snarerim: ['midi:49'] })).toEqual(['kit-hit-snare']);
    expect(screen.getByTestId('kit-note-snarerim')).toBeInTheDocument();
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

describe('extra pieces', () => {
  const cowbell = { ...crash(1), element: 'cowbell' };
  const play = (mapping: InputMapping, strokes = [cowbell]) => {
    const pieces = piecesWithPads(
      mapping,
      new Set(strokes.map(({ element }) => element)),
    );

    return {
      isDrawn: pieces.some(({ id }) => id === 'cowbell'),
      played: strokesOnPieces(strokes, pieces, mapping).map(pieceIdOf),
    };
  };
  const tom2 = ['midi:45'];

  it('are drawn with a pad of their own, in songs that have them', () => {
    const mapping = { tom2, cowbell: ['midi:56'] };

    expect(play(mapping)).toEqual({ isDrawn: true, played: ['cowbell'] });
    expect(play(mapping, [crash(1)]).isDrawn).toBe(false);
  });

  it('are played on the drum that stands in for them', () => {
    expect(play({ tom2, cowbell: tom2 })).toEqual({
      isDrawn: false,
      played: ['tom2'],
    });
    expect(
      play({ crash: ['midi:49'], crash2: ['midi:57'], cowbell: ['midi:57'] })
        .played,
    ).toEqual(['crash2']);
  });

  it('can be played on the rim of the snare', () => {
    const rim = ['midi:40'];
    const pieces = piecesWithPads({ snarerim: rim });

    expect(pieces.map(({ id }) => id)).toEqual(['snare']);
    expect(
      strokesOnPieces([cowbell], pieces, { snarerim: rim, cowbell: rim }),
    ).toMatchObject([{ element: 'snare', isCrossStick: true }]);
  });

  it('are left out without a pad, but not when nothing is set up', () => {
    expect(play({ tom2 })).toEqual({ isDrawn: false, played: [] });
    expect(play({})).toEqual({ isDrawn: true, played: ['cowbell'] });
  });

  it('play the hi-hat foot on its pedal', () => {
    const foot = { ...cowbell, element: 'hatfoot', hand: undefined };

    expect(play({ hihat: ['midi:42'] }, [foot]).played).toEqual(['hatfoot']);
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
