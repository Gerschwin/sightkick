import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newExercise, OwnExercise } from '../../../exercises';
import App from '../../App';
import { HardPart } from '../../hooks/useHardParts';
import { installIpcMock, installLocalStorage } from '../../hooks/test-support';
import { installWebAudio } from '../../services/audio-player/test-support';

const click = async (testId: string) => {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
};
const sectionOf = (testId: string) =>
  screen.getByTestId(testId).closest('section')?.querySelector('h2')
    ?.textContent;
const openList = () => {
  render(<App />);

  return click('section-exercises');
};

describe('favourite exercises', () => {
  beforeEach(() => {
    (SVGElement.prototype as unknown as { getBBox: () => DOMRect }).getBBox =
      () => ({ x: 0, y: 0, width: 0, height: 0 }) as DOMRect;
    installLocalStorage();
    installIpcMock();
    installWebAudio();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('are listed with your own too, and stay where they were', async () => {
    await openList();
    await click('star-half-time');

    expect(sectionOf('exercise-half-time')).toBe('Grooves');
    expect(sectionOf('exercise-half-time-favourite')).toBe('My exercises');
    expect(screen.getByTestId('star-half-time')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(JSON.parse(localStorage.getItem('exercises.favourites')!)).toEqual([
      'half-time',
    ]);

    await click('star-half-time-favourite');
    expect(screen.queryByTestId('exercise-half-time-favourite')).toBeNull();
    expect(screen.getByTestId('exercise-half-time')).toBeInTheDocument();
  });

  it('can be chosen while practising, and go back to where you were', async () => {
    await openList();
    await click('exercise-half-time');
    await click('favourite-toggle');
    await click('back-button');

    expect(screen.getByTestId('exercise-half-time')).toHaveAttribute(
      'data-focused',
    );

    await click('exercise-half-time-favourite');
    expect(screen.getByTestId('favourite-toggle')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await click('back-button');

    expect(screen.getByTestId('exercise-half-time-favourite')).toHaveAttribute(
      'data-focused',
    );
    expect(screen.getByTestId('exercise-half-time')).not.toHaveAttribute(
      'data-focused',
    );
  });

  it('keep the focus on the same one when the list changes', async () => {
    await openList();
    await click('exercise-half-time');
    await click('back-button');
    await click('star-shuffle');

    expect(screen.getByTestId('exercise-half-time')).toHaveAttribute(
      'data-focused',
    );
  });

  it('can be your own, unless they are in that section already', async () => {
    const own: OwnExercise[] = [
      { ...newExercise(), id: 'own-1' },
      { ...newExercise(), id: 'own-2', group: 'Fills' },
    ];

    localStorage.setItem('exercises.own', JSON.stringify(own));
    await openList();
    expect(screen.queryByTestId('star-own-1')).toBeNull();

    await click('star-own-2');
    expect(sectionOf('exercise-own-2-favourite')).toBe('My exercises');
  });
});

describe('rudiments', () => {
  const progress = (records: Record<string, object>) =>
    localStorage.setItem('exercises.records', JSON.stringify(records));

  beforeEach(() => {
    installLocalStorage();
    installIpcMock();
    installWebAudio();
  });

  it('are locked until the one before is completed', async () => {
    await openList();

    expect(screen.getByTestId('exercise-single-stroke-roll')).toBeEnabled();
    expect(screen.getByTestId('exercise-double-stroke-roll')).toBeDisabled();
    expect(screen.getByTestId('exercise-double-stroke-roll')).toHaveTextContent(
      'Complete Single stroke roll first',
    );
    // The rest of the practice section is as open as ever.
    expect(screen.getByTestId('exercise-singles-around-the-kit')).toBeEnabled();
    expect(screen.getByTestId('exercise-basic-rock')).toBeEnabled();
  });

  it('count what is completed, and keep open what was practised', async () => {
    progress({
      'single-stroke-roll': { isCompleted: true },
      'five-stroke-roll': { bestBpm: 60 },
      'flam-drag': { bpm: 40 },
    });
    await openList();

    expect(screen.getByTestId('level-The first five')).toHaveTextContent(
      '1 of 5 completed',
    );
    expect(screen.getByTestId('exercise-double-stroke-roll')).toBeEnabled();
    expect(screen.getByTestId('exercise-single-paradiddle')).toBeDisabled();
    expect(screen.getByTestId('exercise-five-stroke-roll')).toBeEnabled();
    expect(screen.getByTestId('exercise-flam-drag')).toBeEnabled();
    expect(screen.getByTestId('exercise-multiple-bounce-roll')).toBeDisabled();
  });

  it('are passed over by the pads while they are locked', async () => {
    localStorage.setItem(
      'settings.selectedDevice',
      JSON.stringify({ id: 'keyboard', name: 'K', sourceId: 'keyboard' }),
    );
    localStorage.setItem(
      'settings.controlMappings',
      JSON.stringify({ keyboard: { down: ['keyboard:ArrowDown'] } }),
    );
    await openList();

    const down = () =>
      act(async () => {
        fireEvent.keyDown(window, { code: 'ArrowDown' });
      });

    await down();
    expect(screen.getByTestId('exercise-single-stroke-roll')).toHaveAttribute(
      'data-focused',
    );
    await down();
    expect(
      screen.getByTestId('exercise-singles-around-the-kit'),
    ).toHaveAttribute('data-focused');
  });
});

describe('hard parts', () => {
  const part = (id: string, song: string, isMastered?: boolean): HardPart => ({
    id,
    name: id,
    song,
    difficulty: 'expert',
    start: 32,
    end: 35,
    isMastered,
  });

  it('are listed with your own, apart once mastered, and open their song', async () => {
    installLocalStorage();

    const ipc = installIpcMock();

    installWebAudio();
    localStorage.setItem(
      'exercises.hardParts',
      JSON.stringify([
        part('fill', 'here'),
        part('gone', 'elsewhere'),
        part('solo', 'here', true),
      ]),
    );
    await openList();
    await act(async () =>
      ipc.emit('load-song-list', {
        songs: [{ id: 'song-1', key: 'here', name: 'Here' }],
        lastOpenedPath: null,
      }),
    );

    expect(screen.getByTestId('parts-Hard parts')).toHaveTextContent(
      'expert · bars 33–36',
    );
    expect(screen.getByTestId('parts-Mastered')).toContainElement(
      screen.getByTestId('hard-part-solo'),
    );
    expect(screen.getByTestId('hard-part-gone')).toBeDisabled();

    await click('hard-part-fill');
    expect(ipc.sent).toContainEqual({ channel: 'load-song', args: ['song-1'] });
  });
});
