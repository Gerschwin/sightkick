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
    // Practised before, so they are open.
    localStorage.setItem(
      'exercises.records',
      JSON.stringify({ 'single-paradiddle': {}, flam: {} }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('goes from the list to an exercise and back', async () => {
    await openExercise('single-paradiddle');

    expect(screen.getAllByText('Single paradiddle')).not.toHaveLength(0);
    expect(bpm().value).toBe('75');
    expect(screen.getAllByTestId('measure-overlay')).toHaveLength(2);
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

  describe('one limb at a time', () => {
    const pressed = () =>
      ['rightHand', 'leftHand', 'kick'].filter(
        (limb) =>
          screen.getByTestId(`limb-${limb}`).getAttribute('aria-pressed') ===
          'true',
      );
    const noteCount = () => document.querySelectorAll('.vf-notehead').length;
    const rounds = () => screen.getByTestId('limbs-progress').textContent;
    // Basic rock is four bars of four beats, at 80 BPM.
    const ROUND_SECONDS = 12;
    const saveSettings = (settings: object) =>
      localStorage.setItem('exercises.limbBuilder', JSON.stringify(settings));

    it('is not offered on a single drum', async () => {
      await openExercise('single-paradiddle');

      expect(screen.queryByTestId('limbs-toggle')).toBeNull();
    });

    it('adds them while playing, and only then remembers the speed', async () => {
      saveSettings({ addNext: 'rounds', rounds: 1 });
      await openExercise('basic-rock');

      const whole = noteCount();

      await act(async () => click('limbs-toggle'));
      expect(pressed()).toEqual(['rightHand']);
      expect(noteCount()).toBeLessThan(whole);
      expect(screen.getAllByTestId('measure-overlay')).toHaveLength(4);

      await act(async () => click('play-toggle'));
      await playFor(1);
      expect(rounds()).toBe('Round 1 of 1, then left hand');

      await playFor(ROUND_SECONDS);
      expect(pressed()).toEqual(['rightHand', 'leftHand']);
      await playFor(ROUND_SECONDS);
      expect(pressed()).toEqual(['rightHand', 'leftHand', 'kick']);
      expect(rounds()).toBe('All together');
      expect(noteCount()).toBe(whole);
      expect(records()['basic-rock']?.bestBpm).toBeUndefined();

      await playFor(ROUND_SECONDS);
      expect(records()['basic-rock'].bestBpm).toBe(80);
    });

    it('lets any of them be picked, but not none', async () => {
      saveSettings({ addNext: 'byHand' });
      await openExercise('basic-rock');

      const whole = noteCount();

      await act(async () => click('limbs-toggle'));
      await act(async () => click('limb-rightHand'));
      expect(pressed()).toEqual(['rightHand']);

      await act(async () => click('limb-kick'));
      await act(async () => click('limb-rightHand'));
      expect(pressed()).toEqual(['kick']);

      await act(async () => click('limbs-toggle'));
      expect(noteCount()).toBe(whole);
    });

    it('adds them in the order that was chosen', async () => {
      saveSettings({
        addNext: 'rounds',
        rounds: 1,
        order: ['kick', 'leftHand', 'rightHand'],
      });
      await openExercise('basic-rock');
      await act(async () => click('limbs-toggle'));

      expect(pressed()).toEqual(['kick']);

      await act(async () => click('play-toggle'));
      await playFor(ROUND_SECONDS + 1);
      expect(pressed()).toEqual(['leftHand', 'kick']);
    });

    describe('when played well', () => {
      const clean = () =>
        screen
          .getByRole('img', { name: /clean loops/ })
          .getAttribute('aria-label');
      const press = async (code: string) =>
        act(async () => {
          fireEvent.keyDown(window, { code });
          fireEvent.keyUp(window, { code });
        });
      /** At 150 an eighth is two steps, and a round is 32 of them. */
      const playRound = async (hands: { left?: boolean; isHit?: boolean }) => {
        for (let eighth = 0; eighth < 32; eighth += 1) {
          if (hands.isHit !== false) {
            await press('KeyH');

            if (hands.left && eighth % 4 === 2) {
              await press('KeyS');
            }
          }

          await playFor(0.2);
        }
      };

      beforeEach(() => {
        localStorage.setItem(
          'settings.selectedDevice',
          JSON.stringify({ id: 'keyboard', name: 'K', sourceId: 'keyboard' }),
        );
        localStorage.setItem(
          'settings.inputMappings',
          JSON.stringify({
            keyboard: {
              hihat: ['keyboard:KeyH'],
              snare: ['keyboard:KeyS'],
              kick: ['keyboard:KeyK'],
            },
          }),
        );
      });

      it('waits for two clean rounds, and then one to see it coming', async () => {
        await openExercise('basic-rock');
        typeInto('exercise-bpm', '150');
        await act(async () => click('limbs-toggle'));
        await act(async () => click('play-toggle'));
        await playFor(0.1);

        await playRound({});
        expect(clean()).toBe('1 of 2 clean loops');

        await playRound({ isHit: false });
        expect(clean()).toBe('0 of 2 clean loops');

        await playRound({});
        await playRound({});
        expect(rounds()).toBe('Left hand joins next round');
        expect(pressed()).toEqual(['rightHand']);

        await playRound({});
        expect(pressed()).toEqual(['rightHand', 'leftHand']);
        expect(clean()).toBe('0 of 2 clean loops');

        // The very first round with the new one counts.
        await playRound({ left: true });
        expect(clean()).toBe('1 of 2 clean loops');
      }, 15_000);
    });
  });

  it('keeps a page clear of the kit, with a small dial', async () => {
    localStorage.setItem('settings.showDrumKit', 'true');
    await openExercise('basic-rock');

    expect(screen.queryByTestId('drum-kit')).toBeNull();
    expect(screen.getByTestId('timing-dial')).toHaveAttribute('data-compact');
  });

  it('shows the kit only for exercises that move around it', async () => {
    localStorage.setItem('settings.showDrumKit', 'true');
    localStorage.setItem('settings.sheetLayout', '"Scrolling"');
    await openExercise('single-paradiddle');
    expect(screen.queryByTestId('drum-kit')).toBeNull();
    expect(screen.getByTestId('timing-dial')).toBeInTheDocument();

    for (const id of ['paradiddle-toms', 'basic-rock']) {
      click('back-button');
      await act(async () => click(`exercise-${id}`));
      expect(screen.getByTestId('drum-kit')).toBeInTheDocument();
    }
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

  it.each(['Scrolling', 'Grid'])(
    'keeps a rudiment in place in the %s layout, with nothing past the end',
    async (layout) => {
      // The cursor is evened out by this clock, so it has to keep to the sound.
      vi.spyOn(performance, 'now').mockImplementation(
        () => audio.currentTime * 1000,
      );
      localStorage.setItem('settings.sheetLayout', `"${layout}"`);
      await openExercise('single-paradiddle');
      expect(screen.getAllByTestId('measure-overlay')).toHaveLength(2);

      const track = screen.getByTestId('scrolling-track');
      const cursor = screen.getByTestId('playhead-cursor');
      const cursorX = () =>
        Number(/translate3d\((-?[\d.]+)px/.exec(cursor.style.transform)?.[1]);

      typeInto('exercise-bpm', '120');
      await act(async () => click('play-toggle'));

      // Two bars at 120 take four seconds.
      const seen: number[] = [];

      for (let i = 0; i < 60; i++) {
        await playFor(0.1);
        seen.push(cursorX());
      }

      expect(track.style.transform).toBe('');

      const turns = seen.flatMap((x, i) =>
        i > 0 && x < seen[i - 1] ? [i] : [],
      );
      const perStep = seen[11] - seen[10];
      const width = seen[turns[0] - 1] - seen[turns[0]];

      expect(turns).toHaveLength(1);
      // It gets to within a step of the end before it goes back to the start.
      expect(width).toBeGreaterThan(perStep * 38);
    },
  );

  it('starts with space as soon as it opens', async () => {
    await openExercise('four-on-the-floor');
    await act(async () => {
      fireEvent.keyDown(document.body, { code: 'Space' });
    });
    expect(screen.getByTestId('play-toggle')).toHaveAccessibleName('Pause');
  });

  it('swaps the hands to start with the left, without stopping', async () => {
    await openExercise('single-paradiddle');
    await act(async () => click('play-toggle'));
    await playFor(0.3);
    await act(async () => click('starting-hand-left'));

    expect(document.querySelector('.vf-hands')?.textContent).toBe(
      'LRLLRLRRLRLLRLRR',
    );
    expect(screen.getByTestId('play-toggle')).toHaveAccessibleName('Pause');

    click('back-button');
    await act(async () => click('exercise-flam'));
    expect(document.querySelector('.vf-hands')?.textContent).toBe('rLlRrLlR');
    click('back-button');
    await act(async () => click('exercise-basic-rock'));
    expect(screen.queryByTestId('starting-hand-left')).toBeNull();
  });

  it('counts a short exercise twice for a round', async () => {
    localStorage.setItem(
      'exercises.speedBuilder',
      JSON.stringify({ isOn: true, stepBpm: 10, rounds: 1 }),
    );
    await openExercise('single-stroke-roll');
    typeInto('exercise-bpm', '240');
    typeInto('speed-builder-target', '260');
    await act(async () => click('play-toggle'));
    await playFor(3);
    expect(bpm().value).toBe('240');
    await playFor(1.3);
    expect(bpm().value).toBe('250');
  });

  it('stops when the timer runs out', async () => {
    let now = 0;

    vi.spyOn(performance, 'now').mockImplementation(() => now);
    localStorage.setItem(
      'exercises.timer',
      JSON.stringify({ isOn: true, minutes: 1 }),
    );
    await openExercise('basic-rock');
    expect(screen.getByTestId('timer-left')).toHaveTextContent('1:00 left');

    await act(async () => click('play-toggle'));
    await playFor(0.3);
    now += 50_000;
    await playFor(0.3);
    expect(screen.getByTestId('timer-left')).toHaveTextContent('0:10 left');

    now += 11_000;
    await playFor(0.3);
    expect(screen.getByTestId('timer-left')).toHaveTextContent("Time's up");
    expect(screen.getByTestId('play-toggle')).toHaveAccessibleName('Play');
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

  it('shows how hard each note was hit, with a switch for it', async () => {
    localStorage.setItem(
      'settings.selectedDevice',
      JSON.stringify({ id: 'keyboard', name: 'K', sourceId: 'keyboard' }),
    );
    localStorage.setItem(
      'settings.inputMappings',
      JSON.stringify({ keyboard: { snare: ['keyboard:KeyS'] } }),
    );
    await openExercise('single-paradiddle');

    const bars = () => screen.getAllByTestId('strength-bar');

    expect(bars()).toHaveLength(32);
    expect(bars()[0]).not.toHaveAttribute('data-value');

    await act(async () => click('play-toggle'));
    await playFor(0.2);
    await act(async () => {
      fireEvent.keyDown(window, { code: 'KeyS' });
    });
    expect(bars().filter((bar) => bar.dataset.value === '127')).toHaveLength(1);

    await act(async () => click('settings-trigger'));
    await act(async () => click('more-settings'));
    await act(async () => click('setting-hit-strength'));
    expect(screen.queryByTestId('hit-strength')).toBeNull();
    expect(localStorage.getItem('settings.showHitStrength')).toBe('false');
  });

  describe('of rudiments', () => {
    const mastery = () =>
      screen
        .getByRole('img', { name: /clean loops/ })
        .getAttribute('aria-label');
    const useKeyboard = () => {
      localStorage.setItem(
        'settings.selectedDevice',
        JSON.stringify({
          id: 'keyboard',
          name: 'Keyboard',
          sourceId: 'keyboard',
        }),
      );
      localStorage.setItem(
        'settings.inputMappings',
        JSON.stringify({ keyboard: { snare: ['keyboard:KeyS'] } }),
      );
    };
    /** At 150 a sixteenth is as long as one step. */
    const drum = async (strokes: number, isHit = true) => {
      for (let i = 0; i < strokes; i += 1) {
        if (isHit) {
          await act(async () => {
            fireEvent.keyDown(window, { code: 'KeyS' });
            fireEvent.keyUp(window, { code: 'KeyS' });
          });
        }

        await playFor(0.1);
      }
    };

    it('unlocks the next after three clean loops in a row', async () => {
      useKeyboard();
      localStorage.removeItem('exercises.records');
      await openExercise('single-stroke-roll');
      typeInto('exercise-bpm', '150');
      await act(async () => click('play-toggle'));
      // The sound starts half a step in, so this is just after the beat.
      await act(async () => {
        audio.currentTime += 0.06;
        await vi.advanceTimersByTimeAsync(50);
      });

      await drum(33);
      expect(mastery()).toBe('1 of 3 clean loops');
      await drum(8, false);
      await drum(24);
      expect(mastery()).toBe('0 of 3 clean loops');
      await drum(64);
      expect(mastery()).toBe('2 of 3 clean loops');
      expect(records()['single-stroke-roll'].isCompleted).toBeUndefined();
      await drum(32);
      expect(records()['single-stroke-roll'].isCompleted).toBe(true);

      await act(async () => click('next-rudiment'));
      expect(screen.getAllByText('Double stroke roll')).not.toHaveLength(0);
      expect(bpm().value).toBe('70');
      expect(mastery()).toBe('0 of 3 clean loops');
    });

    it('only counts them at the speed it starts at, or faster', async () => {
      useKeyboard();
      await openExercise('single-stroke-roll');
      typeInto('exercise-bpm', '75');
      await act(async () => click('play-toggle'));
      await playFor(0.1);

      for (let i = 0; i < 33; i += 1) {
        await drum(1);
        await playFor(0.1);
      }

      expect(mastery()).toBe('0 of 3 clean loops');
      expect(screen.getByTestId('mastery')).toHaveTextContent('100%');
    });

    it('can be marked as completed by hand', async () => {
      localStorage.removeItem('exercises.records');
      await openExercise('single-stroke-roll');
      await act(async () => click('complete-rudiment'));

      expect(screen.queryByTestId('complete-rudiment')).toBeNull();
      click('back-button');
      expect(screen.getByTestId('exercise-double-stroke-roll')).toBeEnabled();
      expect(screen.getByTestId('exercise-single-paradiddle')).toBeDisabled();
    });

    it('has none of this for anything else', async () => {
      await openExercise('paradiddle-toms');
      expect(screen.queryByTestId('mastery')).toBeNull();
    });
  });
});
