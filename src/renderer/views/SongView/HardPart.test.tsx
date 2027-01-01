import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HardPart } from '../../hooks/useHardParts';
import { makeSong, setupSongView } from '../test-support';

const SONG = makeSong({ key: 'master of puppets|metallica|charter' });
const PART: HardPart = {
  id: 'p1',
  name: 'The fast bit',
  song: SONG.key!,
  difficulty: 'expert',
  start: 1,
  end: 1,
};
const saved = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null');
const openPart = async (part: Partial<HardPart> = {}, bpm = 70) => {
  const view = setupSongView({
    route: '/song-1?gameMode=practice&part=p1',
    exercises: {
      hardParts: [{ ...PART, ...part }],
      records: { p1: { bpm } },
      speedBuilder: { isOn: true, stepBpm: 10, rounds: 1 },
    },
    settings: { countIn: false },
    keyboard: { kit: { snare: ['keyboard:KeyS'] } },
  });

  await view.loadSong(SONG);

  return view;
};

describe('hard parts', () => {
  it('are added from the bars chosen in practice', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong(SONG);
    fireEvent.mouseDown(view.measureHighlights()[1]);
    await act(async () => view.clickTestId('add-hard-part'));

    const name = screen.getByTestId('hard-part-name');

    expect(name).toHaveValue('Master of Puppets, bar 2');
    fireEvent.change(name, { target: { value: ' The fast bit ' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    });

    const [{ id, ...part }] = saved('exercises.hardParts');
    const { id: _, ...expected } = PART;

    expect(part).toEqual(expected);
    expect(saved('exercises.records')).toEqual({ [id]: { bpm: 100 } });
    // The same bars aren't added twice.
    expect(screen.getByTestId('add-hard-part')).toBeDisabled();
  });

  it('open at their bars and speed, and can only loop those', async () => {
    const view = await openPart();

    expect(screen.getByText('The fast bit')).toBeInTheDocument();
    expect(screen.getByTestId('part-speed')).toHaveValue('70');
    expect(screen.queryByTestId('loop-toggle')).toBeNull();

    const bars = view.measureHighlights();

    fireEvent.mouseDown(bars[0]);
    expect(bars.map((bar) => bar.dataset.selected)).toEqual([
      undefined,
      'true',
    ]);
    // The second bar starts two seconds in.
    expect(view.currentTimeText()).toContain('0:02');
  });

  it('can be mastered, renamed and removed', async () => {
    const view = await openPart();

    await act(async () => view.clickTestId('mastered-toggle'));
    expect(saved('exercises.hardParts')[0].isMastered).toBe(true);

    await act(async () => view.clickTestId('rename-part'));
    fireEvent.change(screen.getByTestId('hard-part-name'), {
      target: { value: 'The solo' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    expect(screen.getByText('The solo')).toBeInTheDocument();

    await act(async () => view.clickTestId('remove-part'));
    await act(async () => view.clickTestId('confirm-remove-part'));
    await waitFor(() => expect(saved('exercises.hardParts')).toEqual([]));
  });

  it('say so when the chart no longer has the bars', async () => {
    await openPart({ start: 40, end: 44 });

    expect(screen.getByRole('alert')).toHaveTextContent('has changed');
  });

  // The bar has a snare on each beat, and lasts two seconds at full speed.
  const playLoop = async (
    view: Awaited<ReturnType<typeof openPart>>,
    beats: number,
    speed = 1,
  ) => {
    for (let beat = 0; beat < 4; beat += 1) {
      await view.advancePlayback(0.05 / speed);

      if (beat < beats) {
        await view.pressKey('KeyS');
      }

      await view.advancePlayback(0.45 / speed);
    }
  };
  const mastery = () =>
    screen.getByRole('img', { name: /clean loops/ }).getAttribute('aria-label');

  it('are mastered by three clean loops in a row at full speed', async () => {
    const view = await openPart({}, 100);

    await act(async () => view.clickPlay());
    await view.advancePlayback(0.1);
    await playLoop(view, 4);
    expect(mastery()).toBe('1 of 3 clean loops');
    await playLoop(view, 3);
    expect(mastery()).toBe('0 of 3 clean loops');
    expect(screen.getByTestId('mastery')).toHaveTextContent('75%');

    await playLoop(view, 4);
    await playLoop(view, 4);
    expect(saved('exercises.hardParts')[0].isMastered).toBeUndefined();
    await playLoop(view, 4);
    expect(saved('exercises.hardParts')[0].isMastered).toBe(true);
    expect(screen.queryByRole('img', { name: /clean loops/ })).toBeNull();
  });
});
