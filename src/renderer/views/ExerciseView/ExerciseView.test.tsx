import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { installIpcMock, installLocalStorage } from '../../hooks/test-support';
import {
  FakeAudioContext,
  installWebAudio,
} from '../../services/audio-player/test-support';

const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const bpm = () =>
  screen.getByTestId('exercise-bpm').querySelector('input') ??
  (screen.getByTestId('exercise-bpm') as HTMLInputElement);

function typeInto(testId: string, value: string) {
  const element = screen.getByTestId(testId);
  const input = element.querySelector('input') ?? element;

  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

const records = () =>
  JSON.parse(localStorage.getItem('exercises.records') ?? '{}');

describe('practising exercises', () => {
  let audio: FakeAudioContext;
  const openExercise = async (id: string) => {
    render(<App />);
    click('section-exercises');
    await act(async () => click(`exercise-${id}`));
  };
  /** In steps, as the sound is only handed over a little ahead. */
  const playFor = async (seconds: number) => {
    for (let passed = 0; passed < seconds; passed += 0.1) {
      await act(async () => {
        audio.currentTime += 0.1;
        await vi.advanceTimersByTimeAsync(100);
      });
    }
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

  it('goes from the list to an exercise and back', async () => {
    await openExercise('single-paradiddle');

    expect(screen.getAllByText('Single paradiddle')).not.toHaveLength(0);
    expect(bpm().value).toBe('75');
    expect(screen.getAllByTestId('measure-overlay')).toHaveLength(4);
    expect(document.querySelector('.vf-hands')?.textContent).toBe(
      'RLRRLRLLRLRRLRLL',
    );

    click('back-button');
    expect(screen.getByTestId('exercise-single-paradiddle')).toHaveAttribute(
      'data-focused',
      'true',
    );
    click('section-songs');
    expect(screen.getByTestId('song-search')).toBeInTheDocument();
  });

  it('keeps a page clear of the kit, with a small dial', async () => {
    localStorage.setItem('settings.showDrumKit', 'true');
    await openExercise('basic-rock');

    expect(screen.queryByTestId('drum-kit')).toBeNull();
    expect(screen.getByTestId('timing-dial')).toHaveAttribute('data-compact');
  });

  it('remembers the speed chosen for each exercise', async () => {
    await openExercise('basic-rock');
    typeInto('exercise-bpm', '120');
    expect(records()['basic-rock'].bpm).toBe(120);

    click('back-button');
    expect(screen.getByTestId('exercise-basic-rock')).toHaveTextContent(
      '120 BPM',
    );
    await act(async () => click('exercise-basic-rock'));
    expect(bpm().value).toBe('120');
  });

  it('speeds up as it goes round and keeps the fastest', async () => {
    localStorage.setItem(
      'exercises.speedBuilder',
      JSON.stringify({ isOn: true, stepBpm: 10, rounds: 1 }),
    );
    await openExercise('four-on-the-floor');
    typeInto('exercise-bpm', '240');
    typeInto('speed-builder-target', '255');
    await act(async () => click('play-toggle'));
    await playFor(0.3);
    expect(screen.getByTestId('speed-builder-progress')).toHaveTextContent(
      'Round 1 of 1, then 250 BPM',
    );

    // Sixteen beats at 240 take four seconds.
    await playFor(4);
    expect(bpm().value).toBe('250');
    expect(screen.getByTestId('exercise-best')).toHaveTextContent('240');

    await playFor(4);
    expect(bpm().value).toBe('255');
    expect(screen.getByTestId('speed-builder-progress')).toHaveTextContent(
      'At your target of 255',
    );
    // The choice stands, for starting again next time.
    expect(records()['four-on-the-floor'].bpm).toBe(240);
  });

  it('shows the way round on a scrolling staff, without looping it', async () => {
    localStorage.setItem('settings.sheetLayout', '"Scrolling"');
    await openExercise('basic-rock');

    const bars = screen.getAllByTestId('measure-overlay');

    expect(bars).toHaveLength(6);
    fireEvent.mouseDown(bars[5]);
    expect(screen.queryByText('Looping Section')).toBeNull();
    fireEvent.mouseDown(bars[3]);
    expect(screen.getByText('Looping Section')).toBeInTheDocument();
  });
});
