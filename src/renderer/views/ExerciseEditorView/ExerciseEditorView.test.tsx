import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnExercise } from '../../../exercises';
import App from '../../App';
import { installIpcMock, installLocalStorage } from '../../hooks/test-support';
import {
  FakeAudioContext,
  installWebAudio,
} from '../../services/audio-player/test-support';

const click = async (testId: string) => {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
};
const saved = (): OwnExercise[] =>
  JSON.parse(localStorage.getItem('exercises.own') ?? '[]');
const rename = (name: string) =>
  fireEvent.change(screen.getByTestId('exercise-name'), {
    target: { value: name },
  });
const choose = async (testId: string, item: string) => {
  await act(async () => {
    fireEvent.contextMenu(screen.getByTestId(testId));
    await vi.advanceTimersByTimeAsync(500);
  });
  await act(async () => {
    fireEvent.click(screen.getByText(item));
    await vi.advanceTimersByTimeAsync(500);
  });
};
const pick = async (testId: string, name: string) => {
  await act(async () => {
    fireEvent.mouseDown(
      screen.getByTestId(testId).querySelector('input') ??
        screen.getByTestId(testId),
    );
    await vi.advanceTimersByTimeAsync(500);
  });
  await act(async () => {
    const options = [
      ...document.querySelectorAll(
        '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option',
      ),
    ];

    fireEvent.click(options.filter((item) => item.textContent === name).pop()!);
    await vi.advanceTimersByTimeAsync(500);
  });
};

describe('the exercise editor', () => {
  let audio: FakeAudioContext;
  const openList = () => {
    render(<App />);

    return click('section-exercises');
  };
  const openNew = async () => {
    await openList();
    await click('new-exercise');
  };

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
      ],
    });
    (SVGElement.prototype as unknown as { getBBox: () => DOMRect }).getBBox =
      () => ({ x: 0, y: 0, width: 0, height: 0 }) as DOMRect;
    installLocalStorage();
    installIpcMock();
    audio = installWebAudio();
    localStorage.setItem('settings.countIn', 'false');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('makes an exercise that can be practised straight away', async () => {
    await openNew();
    expect(screen.getByTestId('practise')).toBeDisabled();

    await click('cell-0-snare-0');
    await click('cell-0-snare-1');
    await click('cell-0-snare-1');
    rename('Warm up');

    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({
      name: 'Warm up',
      bars: [{ snare: 'xX--------------' }],
    });
    expect(
      screen.getByTestId('staff-preview').querySelector('.vf-hands')
        ?.textContent,
    ).toBe('RL');

    await click('practise');
    expect(screen.getAllByText('Warm up')).not.toHaveLength(0);
    expect(screen.getAllByTestId('measure-overlay')).toHaveLength(1);

    await click('edit-exercise');
    expect(screen.getByTestId('exercise-name')).toHaveValue('Warm up');
    await click('back-button');
    expect(screen.getByTestId(`exercise-${saved()[0].id}`)).toHaveTextContent(
      'Warm up',
    );
  }, 15_000);

  it('leaves nothing behind when nothing was added', async () => {
    await openNew();
    await click('back-button');
    await click('exercise-paradiddle-toms');
    await click('copy-exercise');
    expect(screen.getByTestId('exercise-name')).toHaveValue(
      'Paradiddle, accents on the toms (copy)',
    );
    await click('back-button');

    expect(saved()).toEqual([]);
  });

  it('copies a built-in fill without its groove, and keeps the original', async () => {
    await openList();
    await click('exercise-sixteenths-down-the-kit');
    await click('copy-exercise');

    expect(screen.getAllByTestId(/^bar-/)).toHaveLength(1);
    expect(screen.getByTestId('groove-toggle')).toBeChecked();

    await click('cell-0-kick-0');
    expect(saved()[0].bars[0].kick?.[0]).toBe('x');
    await click('practise');
    expect(screen.getAllByTestId('measure-overlay')).toHaveLength(4);
  });

  it('lists an exercise in the section it is put in, marked as your own', async () => {
    const sectionOf = (id: string) =>
      screen
        .getByTestId(`exercise-${id}`)
        .closest('section')
        ?.querySelector('h2')?.textContent;

    await openNew();
    await click('cell-0-snare-0');
    await click('cell-0-tom1-1');
    await click('back-button');

    const [{ id }] = saved();

    expect(sectionOf(id)).toBe('My exercises');
    expect(screen.queryByText('Yours')).toBeNull();

    await click(`exercise-${id}`);
    await click('edit-exercise');
    await pick('exercise-group', 'Fills');
    expect(saved()[0].group).toBe('Fills');

    // It can still be edited, and comes before the built-in ones.
    await click('practise');
    expect(screen.getByTestId('edit-exercise')).toHaveTextContent('Edit');
    await click('back-button');
    expect(sectionOf(id)).toBe('Fills');
    expect(screen.getByTestId(`exercise-${id}`)).toHaveTextContent('Yours');
    expect(
      screen
        .getByTestId(`exercise-${id}`)
        .closest('section')
        ?.querySelector('button'),
    ).toBe(screen.getByTestId(`exercise-${id}`));
    expect(screen.getByTestId(`exercise-${id}`)).toHaveAttribute(
      'data-focused',
      'true',
    );
  });

  it('puts in flams from the menu, and turns down a third hand', async () => {
    await openNew();
    await choose('cell-0-snare-4', 'Flam');
    expect(saved()[0].bars[0].snare?.[4]).toBe('f');

    await click('cell-0-hihat-4');
    expect(screen.getByText(/three hands/)).toBeInTheDocument();
    expect(saved()[0].bars[0].hihat).toBeUndefined();

    await choose('cell-0-snare-4', 'No snare');
    expect(saved()[0].bars[0].snare?.[4]).toBe('-');
  });

  it('swaps hands, and undoes one change at a time', async () => {
    await openNew();
    await click('cell-0-tom1-0');
    await click('hand-0-0');
    expect(screen.getByTestId('hand-0-0')).toHaveTextContent('L');

    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    expect(screen.getByTestId('hand-0-0')).toHaveTextContent('R');
    await click('undo');
    expect(screen.queryByTestId('hand-0-0')).toBeNull();
    expect(screen.getByTestId('undo')).toBeDisabled();
  });

  it('adds, repeats, clears and removes bars, up to four', async () => {
    await openNew();
    await click('cell-0-snare-0');
    await click('repeat-0');
    await click('add-bar');
    await click('add-bar');
    expect(saved()[0].bars.map(({ snare }) => snare?.[0])).toEqual([
      'x',
      'x',
      undefined,
      undefined,
    ]);
    expect(screen.getByTestId('add-bar')).toBeDisabled();

    await click('clear-0');
    await click('remove-3');
    expect(saved()[0].bars.map(({ snare }) => snare?.[0])).toEqual([
      undefined,
      'x',
      undefined,
    ]);
  });

  it('splits one beat differently from the rest', async () => {
    await openNew();
    await click('cell-0-snare-0');
    await pick('division-0-2', 'Triplets');

    expect(saved()[0].bars[0].beats).toEqual([4, 4, 3, 4]);
    expect(screen.getAllByTestId(/^cell-0-snare-/)).toHaveLength(15);
    expect(screen.getByTestId('division-0')).toHaveTextContent('Mixed');
    expect(screen.getByTestId('cell-0-snare-9')).toHaveAccessibleName(
      'Snare, 3 trip: nothing',
    );

    await click('add-bar');
    expect(saved()[0].bars[1].beats).toEqual([4, 4, 3, 4]);

    await pick('division-0', 'Sextuplets');
    expect(saved()[0].bars[0]).toEqual({
      hands: '-'.repeat(24),
      snare: `x${'-'.repeat(23)}`,
    });
  });

  it('takes in changes while it plays', async () => {
    const run = async (seconds: number) => {
      for (let passed = 0; passed < seconds; passed += 0.05) {
        await act(async () => {
          audio.currentTime += 0.05;
          await vi.advanceTimersByTimeAsync(50);
        });
      }
    };

    await openNew();
    await click('cell-0-snare-0');
    await click('listen-toggle');
    await run(0.5);

    const before = audio.bufferSources.length;

    expect(before).toBeGreaterThan(0);
    expect(screen.getByTestId('playhead-0').style.display).toBe('');
    await click('cell-0-tom1-8');
    await run(1.3);
    expect(audio.bufferSources.length).toBe(before + 1);

    await click('listen-toggle');
    expect(screen.getByTestId('playhead-0').style.display).toBe('none');
  });

  it('deletes only after asking', async () => {
    await openNew();
    await click('cell-0-snare-0');
    await click('delete-exercise');
    expect(saved()).toHaveLength(1);

    await act(async () => {
      fireEvent.click(screen.getByText('Delete'));
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(saved()).toEqual([]);
    expect(screen.getByTestId('new-exercise')).toBeInTheDocument();
  });

  it('ignores saved exercises it cannot read', async () => {
    localStorage.setItem('exercises.own', '[{"id":"x"},5]');
    await openList();
    expect(screen.queryByTestId('exercise-x')).toBeNull();
    expect(screen.getByTestId('new-exercise')).toBeInTheDocument();
  });
});
