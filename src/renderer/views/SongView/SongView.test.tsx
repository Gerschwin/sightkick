import {
  cleanup,
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IpcSaveLineUpPayload } from '../../../types';
import { findBeats } from '../../services/beat-finder';
import { installAnimations } from '../../../__tests__/fake-animation';
import {
  BEAT_SECONDS,
  COUNT_IN_BEATS,
  GUITAR_ONLY_CHART,
  SINGLE_NOTE_CHART,
  makeSong,
  setupSongView,
} from '../test-support';

vi.mock('../../services/beat-finder', () => ({ findBeats: vi.fn() }));

let animations: ReturnType<typeof installAnimations> | undefined;
const MULTI_STEM = {
  audio: [
    { src: 'drums.ogg', name: 'drums' },
    { src: 'guitar.ogg', name: 'guitar' },
  ],
};

afterEach(() => {
  animations?.uninstall();
  animations = undefined;
  vi.unstubAllGlobals();
});

describe('opening a song', () => {
  it('shows the song header and real rendered sheet music', async () => {
    const view = setupSongView();

    await view.loadSong();

    expect(screen.getAllByText('Master of Puppets').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Metallica').length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(document.querySelectorAll('svg').length).toBeGreaterThan(0);
    });
  });

  it('prevents display sleep while open and releases it on leave', () => {
    const view = setupSongView();

    expect(view.sentChannels()).toContain('prevent-sleep');

    view.unmount();

    expect(view.sentChannels()).toContain('resume-sleep');
  });

  it('reports a load failure and returns to the library', async () => {
    const view = setupSongView();

    await act(async () => {
      view.ipc.emit('load-song', { error: 'missing' });
    });

    expect(screen.getByText("Couldn't open this song")).toBeInTheDocument();
    expect(screen.getByTestId('song-list-stub')).toBeInTheDocument();
  });

  it('reports a chart that has no parsable drum track', async () => {
    const view = setupSongView();

    await view.loadSong(makeSong(), GUITAR_ONLY_CHART);

    expect(screen.getByText('Chart parse failed')).toBeInTheDocument();
  });

  it('shows the difficulty selected in app settings', async () => {
    const view = setupSongView({ settings: { difficulty: 'hard' } });

    await view.loadSong();

    expect(screen.getByText('hard')).toBeInTheDocument();
  });
});

describe('playing with count-in', () => {
  it('counts a full measure in, schedules the music at the count-in end, then plays', async () => {
    vi.useFakeTimers();

    try {
      const view = setupSongView();

      await view.loadSong();
      view.clickPlay();

      expect(screen.getByText('1')).toBeInTheDocument();

      const songStart = COUNT_IN_BEATS * BEAT_SECONDS;
      const scheduled = view.audio.bufferSources.flatMap((s) => s.starts);

      expect(scheduled.some((start) => start.at === songStart)).toBe(true);

      await view.completeCountIn();

      expect(screen.queryByText('1')).not.toBeInTheDocument();
      expect(view.startedSources().length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels the count-in when the play button is pressed again', async () => {
    vi.useFakeTimers();

    try {
      const view = setupSongView();

      await view.loadSong();
      view.clickPlay();

      expect(screen.getByText('1')).toBeInTheDocument();

      view.clickPlay();
      await view.completeCountIn();

      expect(screen.queryByText('1')).not.toBeInTheDocument();
      expect(view.startedSources()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('disabling the count-in from settings', () => {
  it('starts playback immediately after the count-in switch is turned off', async () => {
    const view = setupSongView();

    await view.loadSong();

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('count-in');
    view.clickPlay();

    expect(screen.queryByText('1')).not.toBeInTheDocument();
    expect(view.startedSources().length).toBeGreaterThan(0);
  });

  it('pauses and resumes from the play button', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    view.clickPlay();
    expect(view.startedSources().length).toBeGreaterThan(0);

    view.clickPlay();
    expect(view.audio.state).toBe('suspended');
  });
});

describe('metronome', () => {
  it('unmuting the click track in settings makes the clicks audible on the beat grid', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    view.openSettings();
    view.clickTrackMuteToggle();
    view.clickPlay();

    const clickGainRaised = view.audio.gainNodes.some((node) =>
      node.gain.calls.some((call) => call.value === 0.8),
    );

    expect(clickGainRaised).toBe(true);
  });
});

describe('playhead', () => {
  it('shows a cursor over the sheet by default', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    expect(view.playheadCursor().style.display).not.toBe('none');

    view.clickPlay();

    expect(view.playheadCursor().style.display).not.toBe('none');
  });

  it('highlights the current measure instead when Measure style is chosen', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    view.openSettings();
    view.clickTestId('playhead-Measure');
    view.clickPlay();

    const [firstMeasure] = view.measureHighlights();

    expect(firstMeasure).toHaveAttribute('data-current');
    expect(view.playheadCursor().style.display).toBe('none');
  });
});

describe('scrolling layout', () => {
  it('keeps the playhead still and moves the music when chosen in settings', async () => {
    animations = installAnimations();

    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    expect(screen.queryByTestId('scrolling-track')).toBeNull();

    view.openSettings();
    view.clickTestId('layout-Scrolling');

    const track = screen.getByTestId('scrolling-track');
    const playhead = view.playheadCursor().style.transform;

    expect(track.querySelectorAll('svg').length).toBeGreaterThan(0);

    view.clickPlay();
    await view.advancePlayback(1.2);

    expect(animations.running().map(({ target }) => target)).toEqual([track]);
    expect(animations.running()[0].currentTime).toBeGreaterThan(1000);
    expect(view.playheadCursor().style.transform).toBe(playhead);
    expect(view.playheadCursor().style.display).not.toBe('none');
  });

  it('shifts the staff by the timing set, while playing', async () => {
    animations = installAnimations();

    const view = setupSongView({
      settings: { countIn: false, sheetLayout: 'Scrolling' },
    });

    await view.loadSong();
    view.clickPlay();
    await view.advancePlayback(1);
    view.openSettings();

    const [animation] = animations.running();
    const before = Number(animation.currentTime);
    const input = screen.getByLabelText('Staff timing in milliseconds');

    fireEvent.change(input, { target: { value: '-300' } });
    fireEvent.blur(input);

    // Only the setting can move it back.
    expect(Number(animation.currentTime)).toBeLessThan(before - 200);
    expect(window.localStorage.getItem('settings.staffOffsetMs')).toBe('-300');
  });

  it('moves the playhead and the music together between left and middle', async () => {
    const view = setupSongView({ settings: { sheetLayout: 'Scrolling' } });

    await view.loadSong();

    const track = screen.getByTestId('scrolling-track');

    expect(view.playheadCursor().style.left).toBe('30%');
    expect(track.style.left).toBe('30%');

    view.openSettings();
    view.clickTestId('playhead-position-Middle');

    expect(view.playheadCursor().style.left).toBe('50%');
    expect(track.style.left).toBe('50%');
    expect(view.playheadCursor().style.display).not.toBe('none');
  });

  it('scrolls the grid as it does the staff, and names its rows', async () => {
    animations = installAnimations();

    const view = setupSongView({
      settings: { countIn: false, sheetLayout: 'Scrolling' },
    });

    await view.loadSong();
    expect(screen.queryByTestId('grid-labels')).toBeNull();
    view.openSettings();
    view.clickTestId('layout-Grid');

    const track = screen.getByTestId('scrolling-track');

    expect(track.querySelectorAll('.grid-box').length).toBeGreaterThan(0);
    expect(screen.getByTestId('grid-labels').textContent).not.toBe('');
    expect(screen.getByText(/Suggested hands/)).toBeInTheDocument();
    expect(screen.queryByTestId('reference-legend')).toBeNull();

    view.clickPlay();
    await view.advancePlayback(1.2);

    expect(animations.running().map(({ target }) => target)).toEqual([track]);
    expect(animations.running()[0].currentTime).toBeGreaterThan(1000);
  });

  it('selects measures to loop in practice mode', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { sheetLayout: 'Scrolling' },
    });

    await view.loadSong();
    fireEvent.mouseDown(view.measureHighlights()[0]);

    expect(view.measureHighlights()[0]).toHaveAttribute('data-selected');
  });

  it('still exports the PDF laid out as pages', async () => {
    const exported = async (sheetLayout: string) => {
      const view = setupSongView({ settings: { sheetLayout } });

      await view.loadSong();
      view.openSettings();
      view.clickTestId('export-pdf');

      const request = view.ipc.sent.find((s) => s.channel === 'export-pdf');
      const { html } = request?.args[0] as { html: string };

      view.unmount();

      // Only the visible sheet marks the current note.
      return html.replace(/(vf-)?auto\d+| vf-note-active/g, '');
    };
    const page = await exported('Page');

    expect(await exported('Scrolling')).toBe(page);
    expect(await exported('Grid')).toBe(page);
  });
});

describe('settings menu', () => {
  it('scrolls within the window instead of stretching the app', async () => {
    const view = setupSongView();

    await view.loadSong();
    view.openSettings();

    const menu = screen
      .getByTestId('layout-Scrolling')
      .closest<HTMLElement>('.ant-popover-container');

    expect(menu?.style.overflowY).toBe('auto');
    expect(menu?.style.maxHeight).toContain('100vh');
  });
});

describe('timing dial', () => {
  it('shows in practice, unless timing is switched off', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();
    expect(screen.getByTestId('timing-dial')).toBeInTheDocument();

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('timing');
    expect(screen.queryByTestId('timing-dial')).toBeNull();
  });

  it('stays out of the way when performing', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=perform' });

    await view.loadSong();
    expect(screen.queryByTestId('timing-dial')).toBeNull();
  });
});

describe('drum kit', () => {
  it('leaves performing to the staff, with the key if it is on', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=perform',
      settings: { showDrumKit: true, showReference: true, enableColors: true },
    });

    await view.loadSong();

    expect(screen.queryByTestId('drum-kit')).toBeNull();
    expect(screen.getByTestId('reference-legend')).toBeInTheDocument();
  });

  it('is off until switched on in settings', async () => {
    animations = installAnimations();

    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { sheetLayout: 'Scrolling' },
    });

    await view.loadSong();
    expect(screen.queryByTestId('drum-kit')).toBeNull();

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('drum-kit');

    expect(screen.getByTestId('drum-kit')).toBeInTheDocument();
    expect(screen.getByText(/Suggested hands/)).toBeInTheDocument();
  });

  it('stands in for the key', async () => {
    animations = installAnimations();

    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: {
        sheetLayout: 'Scrolling',
        showReference: true,
        enableColors: true,
      },
    });

    await view.loadSong();
    expect(screen.getAllByTestId('reference-legend')).toHaveLength(1);

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('drum-kit');
    expect(screen.queryByTestId('reference-legend')).toBeNull();
  });

  it('sits above the scrolling staff', async () => {
    animations = installAnimations();

    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { sheetLayout: 'Scrolling', showDrumKit: true },
    });

    await view.loadSong();

    expect(
      screen
        .getByTestId('scrolling-sheet')
        .compareDocumentPosition(screen.getByTestId('drum-kit')),
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    expect(screen.getByTestId('timing-dial')).not.toHaveAttribute(
      'data-compact',
    );
  });

  it('leaves the pages their room, and comes back with the layout', async () => {
    animations = installAnimations();

    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { sheetLayout: 'Page', showDrumKit: true },
    });

    await view.loadSong();
    expect(screen.queryByTestId('drum-kit')).toBeNull();
    expect(screen.getByTestId('timing-dial')).toHaveAttribute('data-compact');

    view.openSettings();
    view.openMoreSettings();
    expect(screen.getByTestId('setting-drum-kit')).toBeDisabled();
    view.clickTestId('layout-Scrolling');
    expect(screen.getByTestId('drum-kit')).toBeInTheDocument();
    expect(screen.getByTestId('setting-drum-kit')).toBeEnabled();
  });

  it('lights drums as the chart plays them, and rings the ones you hit', async () => {
    animations = installAnimations();

    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: {
        sheetLayout: 'Scrolling',
        countIn: false,
        showDrumKit: true,
      },
      keyboard: {
        kit: { hihat: ['keyboard:KeyH'], snare: ['keyboard:KeyS'] },
      },
    });
    const played = () => animations!.running().map(({ target }) => target);

    await view.loadSong();
    view.clickPlay();
    await waitFor(() => {
      expect(view.startedSources().length).toBeGreaterThan(0);
    });
    // Practice starts its sound a tenth of a second after play is pressed.
    await view.advancePlayback(0.1);
    await view.advancePlayback(0.1);
    await view.advancePlayback(0.2);
    await view.advancePlayback(0.2);

    expect(played()).toContain(screen.getByTestId('kit-note-snare'));
    expect(played()).not.toContain(screen.getByTestId('kit-hit-hihat'));

    await view.pressKey('KeyH');

    expect(played()).toContain(screen.getByTestId('kit-hit-hihat'));
  });
});

describe('sheet appearance', () => {
  it('renders drum-colored noteheads until colors are switched off in settings', async () => {
    const view = setupSongView();

    await view.loadSong();

    expect(document.querySelectorAll('.vf-note-snare').length).toBeGreaterThan(
      0,
    );
    expect(document.querySelectorAll('.vf-note-uncolored')).toHaveLength(0);

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('colors');

    await waitFor(() => {
      expect(
        document.querySelectorAll('.vf-note-uncolored').length,
      ).toBeGreaterThan(0);
      expect(document.querySelectorAll('.vf-note-snare')).toHaveLength(0);
    });
  });
});

describe('auto-play in perform mode', () => {
  it('shows the pause icon during the automatic count-in', async () => {
    vi.useFakeTimers();

    try {
      const view = setupSongView({
        settings: { autoPlayPerform: true },
      });

      await view.loadSong();

      expect(screen.getByText('1')).toBeInTheDocument();
      expect(
        screen.getByTestId('play-toggle').querySelector('svg'),
      ).toHaveAttribute('data-icon', 'pause');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not auto-play when the drum chart cannot be parsed', async () => {
    const view = setupSongView({
      settings: { countIn: false, autoPlayPerform: true },
    });

    await view.loadSong(makeSong(), GUITAR_ONLY_CHART);

    expect(screen.getByText('Chart parse failed')).toBeInTheDocument();
    expect(view.startedSources()).toHaveLength(0);
  });

  it('does not start playback automatically by default when opening a song in perform mode', async () => {
    const view = setupSongView({
      settings: { countIn: false, autoPlayPerform: undefined },
    });

    await view.loadSong();

    expect(view.startedSources()).toHaveLength(0);
  });

  it('starts the count-in automatically before the song when enabled', async () => {
    vi.useFakeTimers();

    try {
      const view = setupSongView({
        settings: { autoPlayPerform: true },
      });

      await view.loadSong();

      expect(screen.getByText('1')).toBeInTheDocument();

      const scheduled = view.audio.bufferSources.flatMap((s) => s.starts);

      expect(
        scheduled.some((start) => start.at === COUNT_IN_BEATS * BEAT_SECONDS),
      ).toBe(true);

      await view.completeCountIn();

      expect(screen.queryByText('1')).not.toBeInTheDocument();
      expect(view.startedSources().length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not re-trigger auto-play after pausing', async () => {
    const view = setupSongView({
      settings: { countIn: false, autoPlayPerform: true },
    });

    await view.loadSong();

    await waitFor(() => {
      expect(view.startedSources().length).toBeGreaterThan(0);
    });

    view.clickPlay();
    expect(view.audio.state).toBe('suspended');
  });

  it('does not auto-play in practice mode even when enabled', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { countIn: false, autoPlayPerform: true },
    });

    await view.loadSong();

    expect(view.startedSources()).toHaveLength(0);
  });

  it('does not auto-play when toggled off in more settings and persists the preference', async () => {
    const view = setupSongView({
      settings: { countIn: false, autoPlayPerform: false },
    });

    await view.loadSong();

    expect(view.startedSources()).toHaveLength(0);

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('auto-play-perform');

    expect(localStorage.getItem('settings.autoPlayPerform')).toBe('true');
    expect(view.startedSources()).toHaveLength(0);
  });
});

describe('drumming and scoring', () => {
  it('persists a high score after a hit lands on a charted note', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { kit: { snare: ['keyboard:KeyJ'] } },
    });

    await view.loadSong();

    view.clickPlay();
    await view.pressKey('KeyJ');
    await view.finishSong();

    expect(screen.getByTestId('score-modal')).toBeInTheDocument();
    expect(view.updateSongPayloads()).toEqual([
      {
        id: 'song-1',
        scoreData: { expert: { hitNotes: 1, totalNotes: 8, falseHits: 0 } },
      },
    ]);
  });

  it('shows the score so far after each bar, and ends on the final one', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { kit: { snare: ['keyboard:KeyJ'] } },
    });
    const accuracy = () => screen.getByTestId('live-accuracy').textContent;
    const stars = () =>
      screen.getByTestId('live-score').querySelectorAll('[data-filled]').length;

    await view.loadSong();
    expect([accuracy(), stars()]).toEqual(['–', 0]);

    // Two of the four notes in the first of two bars, which takes two seconds.
    view.clickPlay();
    await view.pressKey('KeyJ');
    await view.advancePlayback(0.5);
    await view.pressKey('KeyJ');
    await view.advancePlayback(1.55);
    expect([accuracy(), stars()]).toEqual(['–', 0]);

    await view.advancePlayback(0.1);
    expect([accuracy(), stars()]).toEqual(['50%', 1]);

    await view.finishSong();
    expect([accuracy(), stars()]).toEqual(['25%', 1]);
    expect(screen.getByTestId('score-modal')).toHaveTextContent('25% accuracy');

    fireEvent.click(screen.getByTestId('score-retry'));
    await view.advancePlayback(0.2);
    expect([accuracy(), stars()]).toEqual(['–', 0]);
  });

  it('leaves the score out of practice, and out of performing if turned off', async () => {
    const practice = setupSongView({ route: '/song-1?gameMode=practice' });

    await practice.loadSong();
    expect(screen.queryByTestId('live-score')).toBeNull();
    practice.openSettings();
    practice.openMoreSettings();
    expect(screen.queryByTestId('setting-live-score')).toBeNull();
    cleanup();

    const perform = setupSongView();

    await perform.loadSong();
    expect(screen.getByTestId('live-score')).toBeInTheDocument();
    perform.openSettings();
    perform.openMoreSettings();
    fireEvent.click(screen.getByTestId('setting-live-score'));
    expect(screen.queryByTestId('live-score')).toBeNull();
  });

  it('counts a hit on the wrong drum against the score', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: {
        kit: { snare: ['keyboard:KeyJ'], kick: ['keyboard:KeyK'] },
      },
    });

    await view.loadSong();

    view.clickPlay();
    await view.pressKey('KeyJ');
    await view.pressKey('KeyK');
    await view.finishSong();

    expect(view.updateSongPayloads()).toEqual([
      {
        id: 'song-1',
        scoreData: { expert: { hitNotes: 1, totalNotes: 8, falseHits: 1 } },
      },
    ]);
  });

  it('shows the score modal but persists nothing for a run with no hits', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    view.clickPlay();
    await view.finishSong();

    expect(screen.getByTestId('score-modal')).toBeInTheDocument();
    expect(view.sentChannels()).not.toContain('update-song');
  });

  it('does not persist a run that fails to beat the previous high score', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { kit: { snare: ['keyboard:KeyJ'] } },
    });

    await view.loadSong(
      makeSong({
        scoreData: { expert: { hitNotes: 8, totalNotes: 8, falseHits: 0 } },
      }),
    );

    view.clickPlay();
    await view.pressKey('KeyJ');
    await view.finishSong();

    expect(screen.getByTestId('score-modal')).toBeInTheDocument();
    expect(view.sentChannels()).not.toContain('update-song');
  });

  it('treats a kit key that doubles as the pause control as a drum while playing', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: {
        kit: { snare: ['keyboard:KeyJ'] },
        controls: { pause: ['keyboard:KeyJ'] },
      },
    });

    await view.loadSong();

    view.clickPlay();
    await view.pressKey('KeyJ');

    expect(view.audio.state).toBe('running');

    await view.finishSong();

    expect(view.updateSongPayloads()).toEqual([
      {
        id: 'song-1',
        scoreData: { expert: { hitNotes: 1, totalNotes: 8, falseHits: 0 } },
      },
    ]);
  });

  it('restarts the song from the top on retry and stops the background audio', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    view.clickPlay();
    await view.finishSong();

    const [firstRunSource] = view.startedSources();

    expect(firstRunSource).toBeDefined();

    view.clickTestId('score-retry');

    expect(firstRunSource.stopped).toBe(true);
    expect(view.startedSources().length).toBeGreaterThan(0);
  });

  it('stops the background audio and returns to the library on next song', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong();

    view.clickPlay();
    await view.finishSong();

    expect(view.startedSources().length).toBeGreaterThan(0);

    view.clickTestId('score-next');

    expect(view.startedSources()).toHaveLength(0);
    expect(screen.getByTestId('song-list-stub')).toBeInTheDocument();
  });

  it('advances from the score modal to the library with the confirm control', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { controls: { confirm: ['keyboard:Enter'] } },
    });

    await view.loadSong();

    view.clickPlay();
    await view.finishSong();
    await view.pressKey('Enter');

    expect(screen.getByTestId('song-list-stub')).toBeInTheDocument();
  });

  it('waits for the hit tolerance window after the last measure before showing the score modal', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong(makeSong(), SINGLE_NOTE_CHART);

    view.clickPlay();
    await view.advancePlayback(2);

    expect(screen.queryByTestId('score-modal')).not.toBeInTheDocument();

    await view.advancePlayback(0.1);

    expect(screen.getByTestId('score-modal')).toBeInTheDocument();
  });

  it('continues updating the playback time in the background while the score modal is open', async () => {
    const view = setupSongView({ settings: { countIn: false } });

    await view.loadSong(makeSong(), SINGLE_NOTE_CHART);

    view.clickPlay();
    await view.advancePlayback(2.1);

    expect(screen.getByTestId('score-modal')).toBeInTheDocument();
    await waitFor(() => {
      expect(view.currentTimeText()).toBe('00:02');
    });

    await view.advancePlayback(1);

    await waitFor(() => {
      expect(view.currentTimeText()).toBe('00:03');
    });
  });
});

describe('transport controls', () => {
  it('starts and pauses playback from mapped keys', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: {
        controls: { confirm: ['keyboard:Enter'], pause: ['keyboard:Space'] },
      },
    });

    await view.loadSong();

    await view.pressKey('Enter');
    expect(view.startedSources().length).toBeGreaterThan(0);

    await view.pressKey('Space');
    expect(view.audio.state).toBe('suspended');
  });

  it('plays and pauses with space before anything has been clicked', async () => {
    const view = setupSongView({ settings: { countIn: false } });
    const pressSpace = async (target: Element, repeat = false) =>
      act(async () => {
        fireEvent.keyDown(target, { code: 'Space', repeat });
      });

    await view.loadSong();
    await pressSpace(screen.getByTestId('back-button'));
    expect(view.startedSources()).toHaveLength(0);

    await pressSpace(document.body);
    expect(view.startedSources().length).toBeGreaterThan(0);
    await pressSpace(document.body, true);
    expect(view.audio.state).toBe('running');

    await pressSpace(document.body);
    expect(view.audio.state).toBe('suspended');
  });

  it('leaves space to what it has been assigned to', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { controls: { faster: ['keyboard:Space'] } },
    });

    await view.loadSong();
    await act(async () => {
      fireEvent.keyDown(document.body, { code: 'Space' });
    });
    expect(view.startedSources()).toHaveLength(0);
  });

  it('returns to the library from the back control while stopped', async () => {
    const view = setupSongView({
      keyboard: { controls: { back: ['keyboard:Escape'] } },
    });

    await view.loadSong();
    await view.pressKey('Escape');

    expect(screen.getByTestId('song-list-stub')).toBeInTheDocument();
  });

  it('navigates back to the library from the back button', async () => {
    const view = setupSongView();

    await view.loadSong();
    view.clickTestId('back-button');

    expect(screen.getByTestId('song-list-stub')).toBeInTheDocument();
  });
});

describe('exporting a PDF', () => {
  it('sends the rendered sheet to main and reports success', async () => {
    const view = setupSongView();

    await view.loadSong();

    view.openSettings();
    view.clickTestId('export-pdf');

    const request = view.ipc.sent.find((s) => s.channel === 'export-pdf');

    expect(request?.args[0]).toMatchObject({
      fileName: 'Master of Puppets - Metallica.pdf',
    });

    await act(async () => {
      view.ipc.emit('export-pdf', { ok: true, filePath: '/tmp/out.pdf' });
    });

    expect(screen.getByText('PDF exported')).toBeInTheDocument();
  });
});

describe('practice mode', () => {
  it('offers speed and loop controls instead of scoring', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    expect(screen.getByText('Speed:')).toBeInTheDocument();
    expect(screen.getByText('Loop:')).toBeInTheDocument();
  });

  it('shows no speed or loop controls when performing', async () => {
    const view = setupSongView();

    await view.loadSong();

    expect(screen.queryByText('Speed:')).toBeNull();
    expect(screen.queryByText('Loop:')).toBeNull();
  });

  it('moves the measure focus with the mapped navigation keys', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      keyboard: {
        controls: { right: ['keyboard:ArrowRight'] },
      },
    });

    await view.loadSong();

    expect(
      view.measureHighlights().some((el) => el.hasAttribute('data-focused')),
    ).toBe(false);

    await view.pressKey('ArrowRight');

    expect(
      view.measureHighlights().some((el) => el.hasAttribute('data-focused')),
    ).toBe(true);
  });

  it('advances the measure focus with repeated navigation', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      keyboard: { controls: { right: ['keyboard:ArrowRight'] } },
    });

    await view.loadSong();

    await view.pressKey('ArrowRight');
    await view.pressKey('ArrowRight');

    const focused = view
      .measureHighlights()
      .find((el) => el.hasAttribute('data-focused'));

    expect(focused).toHaveAttribute('data-measure-index', '1');
  });

  it('locks a loop from the focused measure, extends it, and clears it', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      keyboard: {
        controls: {
          right: ['keyboard:ArrowRight'],
          confirm: ['keyboard:Enter'],
          back: ['keyboard:Escape'],
        },
      },
    });

    await view.loadSong();

    await view.pressKey('ArrowRight');
    await view.pressKey('Enter');

    expect(screen.getByText('Looping Section')).toBeInTheDocument();
    expect(screen.getByText('Measure 1')).toBeInTheDocument();

    await view.pressKey('ArrowRight');

    expect(screen.getByText('Measure 1 - 2')).toBeInTheDocument();

    await view.pressKey('Escape');

    expect(screen.queryByText('Looping Section')).not.toBeInTheDocument();
  });

  it('adjusts and clamps the practice speed', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      keyboard: {
        controls: {
          faster: ['keyboard:Equal'],
          slower: ['keyboard:Minus'],
        },
      },
    });

    await view.loadSong();

    const speed = () =>
      (screen.getByRole('spinbutton') as HTMLInputElement).value;

    expect(speed()).toBe('1.0');

    await view.pressKey('Equal');
    expect(speed()).toBe('1.1');

    for (let i = 0; i < 20; i += 1) {
      await view.pressKey('Equal');
    }

    expect(speed()).toBe('2.0');

    for (let i = 0; i < 30; i += 1) {
      await view.pressKey('Minus');
    }

    expect(speed()).toBe('0.3');
  });

  it('starts playback on confirm when no measure is selected', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { countIn: false },
      keyboard: { controls: { confirm: ['keyboard:Enter'] } },
    });

    await view.loadSong();

    await view.pressKey('Enter');

    expect(view.startedSources().length).toBeGreaterThan(0);
  });
});

describe('practice loop selection', () => {
  it('selects a loop range by dragging across measures', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    const [a, b] = view.measureHighlights();

    fireEvent.mouseDown(a);
    fireEvent.mouseEnter(b);

    expect(screen.getByText('Measure 1 - 2')).toBeInTheDocument();
    expect(a).toHaveAttribute('data-selected', 'true');
    expect(b).toHaveAttribute('data-selected', 'true');
  });

  it('normalizes a backward drag', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    const [a, b] = view.measureHighlights();

    fireEvent.mouseDown(b);
    fireEvent.mouseEnter(a);

    expect(screen.getByText('Measure 1 - 2')).toBeInTheDocument();
  });

  it('stops extending the range once the drag ends', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    const [a, b] = view.measureHighlights();

    fireEvent.mouseDown(a);
    fireEvent.mouseUp(document.body);
    fireEvent.mouseEnter(b);

    expect(screen.getByText('Measure 1')).toBeInTheDocument();
  });

  it('does not select while looping is off', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();
    view.clickTestId('loop-toggle');

    fireEvent.mouseDown(view.measureHighlights()[0]);

    expect(screen.queryByText('Looping Section')).not.toBeInTheDocument();
  });

  it('clears the selected range from the loop control', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    fireEvent.mouseDown(view.measureHighlights()[0]);
    expect(screen.getByText('Looping Section')).toBeInTheDocument();

    view.clickTestId('clear-loop');

    expect(screen.queryByText('Looping Section')).not.toBeInTheDocument();
  });

  it('plays from a clicked measure once looping is off', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { countIn: false },
    });

    await view.loadSong();
    view.clickTestId('loop-toggle');

    fireEvent.click(view.measureHighlights()[1]);

    await waitFor(() => {
      expect(view.startedSources().length).toBeGreaterThan(0);
    });
  });

  it('keeps playing past the last measure when looping is off', async () => {
    const view = setupSongView({
      route: '/song-1?gameMode=practice',
      settings: { countIn: false },
    });

    await view.loadSong(makeSong(), SINGLE_NOTE_CHART);
    view.clickTestId('loop-toggle');
    view.clickPlay();

    await waitFor(() => {
      expect(view.startedSources().length).toBeGreaterThan(0);
    });

    await view.advancePlayback(3.5);

    await waitFor(() => {
      expect(view.currentTimeText()).toBe('00:03');
    });
    expect(view.startedSources().length).toBeGreaterThan(0);
  });
});

describe('the stem mixer', () => {
  it('shows a volume control for each stem in the mix', async () => {
    const view = setupSongView();

    await view.loadSong(makeSong(MULTI_STEM));
    view.openSettings();

    await waitFor(() => {
      expect(screen.getByText('drums')).toBeInTheDocument();
    });
    expect(screen.getByText('guitar')).toBeInTheDocument();
  });

  it('soloing a stem silences the others at the audio boundary', async () => {
    const view = setupSongView();

    await view.loadSong(makeSong(MULTI_STEM));
    view.openSettings();

    await waitFor(() => {
      expect(screen.getByText('drums')).toBeInTheDocument();
    });

    const silentBefore = view.mutedGainCount();

    fireEvent.click(view.mixerControls('drums').solo);

    expect(view.mutedGainCount()).toBeGreaterThan(silentBefore);
    expect(view.mixerControls('guitar').mute).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('muting then unmuting a stem restores its previous level', async () => {
    const view = setupSongView();

    await view.loadSong(makeSong(MULTI_STEM));
    view.openSettings();

    await waitFor(() => {
      expect(screen.getByText('drums')).toBeInTheDocument();
    });

    const silentBefore = view.mutedGainCount();

    fireEvent.click(view.mixerControls('drums').mute);
    expect(view.mixerControls('drums').mute).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(view.mutedGainCount()).toBeGreaterThan(silentBefore);

    fireEvent.click(view.mixerControls('drums').mute);
    expect(view.mixerControls('drums').mute).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(view.mutedGainCount()).toBe(silentBefore);
  });

  it('mutes and unmutes the master output', async () => {
    const view = setupSongView();

    await view.loadSong(makeSong(MULTI_STEM));
    view.openSettings();

    await waitFor(() => {
      expect(screen.getByText('Master')).toBeInTheDocument();
    });

    const silentBefore = view.mutedGainCount();

    fireEvent.click(view.masterMuteButton());
    expect(view.masterMuteButton()).toHaveAttribute('aria-pressed', 'true');
    expect(view.mutedGainCount()).toBeGreaterThan(silentBefore);

    fireEvent.click(view.masterMuteButton());
    expect(view.masterMuteButton()).toHaveAttribute('aria-pressed', 'false');
    expect(view.mutedGainCount()).toBe(silentBefore);
  });
});

describe('the score summary', () => {
  it('reports the accuracy and note counts of a run', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { kit: { snare: ['keyboard:KeyJ'] } },
    });

    await view.loadSong();

    view.clickPlay();
    await view.pressKey('KeyJ');
    await view.finishSong();

    const modal = screen.getByTestId('score-modal');

    expect(within(modal).getByText('13% accuracy')).toBeInTheDocument();
    expect(within(modal).getByText('8 notes hit')).toBeInTheDocument();
    expect(within(modal).getByText('0 false hits')).toBeInTheDocument();
  });

  it('celebrates a flawless run with Perfect and five stars', async () => {
    const view = setupSongView({
      settings: { countIn: false },
      keyboard: { kit: { snare: ['keyboard:KeyJ'] } },
    });

    await view.loadSong(makeSong(), SINGLE_NOTE_CHART);

    view.clickPlay();
    await view.pressKey('KeyJ');
    await view.finishSong();

    const modal = screen.getByTestId('score-modal');

    expect(within(modal).getByText('Perfect')).toBeInTheDocument();
    expect(modal.querySelectorAll('[data-filled]')).toHaveLength(5);
  });
});

describe('the playback time display', () => {
  it('reflects a seek in the elapsed-time readout', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    expect(view.currentTimeText()).toBe('00:00');

    view.seekToEnd();

    await waitFor(() => {
      expect(view.currentTimeText()).toBe('00:04');
    });
  });
});

describe('the reference legend', () => {
  it('shows the drum reference and hides it when switched off', async () => {
    const view = setupSongView();

    await view.loadSong();

    const legend = screen.getByTestId('reference-legend');

    expect(within(legend).getByText('Snare')).toBeInTheDocument();
    expect(within(legend).getByText('Kick')).toBeInTheDocument();

    view.openSettings();
    view.openMoreSettings();
    view.toggleSetting('reference');

    await waitFor(() => {
      expect(screen.queryByTestId('reference-legend')).not.toBeInTheDocument();
    });
  });
});

describe('lining a score up with its recording', () => {
  const BARS = 6;
  const SCORE = `<score-partwise><part id="P1">${Array.from(
    { length: BARS },
    () =>
      `<measure><note><unpitched><display-step>C</display-step>
       <display-octave>5</display-octave></unpitched><duration>4</duration>
       </note></measure>`,
  ).join('')}</part></score-partwise>`;
  const song = makeSong({ format: 'musicxml' });
  const open = async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong(song, SCORE);

    return view;
  };
  const savedLineUp = (view: ReturnType<typeof setupSongView>) =>
    view.ipc.sent
      .filter(({ channel }) => channel === 'save-line-up')
      .map(({ args }) => args[0] as IpcSaveLineUpPayload);

  it('is not offered for a chart, which is lined up already', async () => {
    const view = setupSongView({ route: '/song-1?gameMode=practice' });

    await view.loadSong();

    expect(screen.queryByTestId('line-up')).not.toBeInTheDocument();
  });

  it('works the timing out from taps, and can move it', async () => {
    const view = await open();

    await waitFor(() => expect(screen.getByTestId('line-up')).toBeEnabled());
    await act(async () => view.clickTestId('line-up'));
    await act(async () => view.clickTestId('line-up-play'));

    const tapAt = async (seconds: number, startedAt: number) => {
      view.audio.currentTime = startedAt + seconds;
      await act(async () => {
        fireEvent.pointerDown(screen.getByTestId('line-up-tap'));
      });
    };
    const startedAt = view.audio.currentTime;

    for (let bar = 0; bar < BARS; bar += 1) {
      await tapAt(1 + bar * 2.5, startedAt);
    }

    expect(screen.getByTestId('line-up-count')).toHaveTextContent('6 taps');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use these taps' }));
    });

    const [{ id, lineUp }] = savedLineUp(view);

    expect(id).toBe('song-1');
    expect(lineUp[lineUp.length - 1].seconds - lineUp[0].seconds).toBeCloseTo(
      5 * 2.5,
    );

    await act(async () => view.clickTestId('line-up-later'));

    expect(
      savedLineUp(view)[1].lineUp[0].seconds - lineUp[0].seconds,
    ).toBeCloseTo(0.01);

    await act(async () => view.clickTestId('line-up-done'));

    expect(screen.queryByTestId('line-up-bar')).not.toBeInTheDocument();
  });

  it('needs only two taps once the beats are found', async () => {
    vi.mocked(findBeats).mockResolvedValue(
      Array.from({ length: 40 }, (_, beat) => 1 + beat * 0.6),
    );

    const view = await open();

    await waitFor(() => expect(screen.getByTestId('line-up')).toBeEnabled());
    await act(async () => view.clickTestId('line-up'));
    await act(async () => view.clickTestId('line-up-find'));

    expect(screen.getByTestId('line-up-finder')).toHaveTextContent(
      'Beats found',
    );

    await act(async () => view.clickTestId('line-up-play'));

    const startedAt = view.audio.currentTime;

    for (const seconds of [1.04, 3.37]) {
      view.audio.currentTime = startedAt + seconds;
      await act(async () => {
        fireEvent.pointerDown(screen.getByTestId('line-up-tap'));
      });
    }

    expect(screen.getByTestId('line-up-finder')).toHaveTextContent(
      'clear to the end',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use these beats' }));
    });

    const [{ lineUp }] = savedLineUp(view);

    expect(lineUp[0].seconds).toBeCloseTo(1);
    expect(lineUp[lineUp.length - 1]).toEqual({
      bar: BARS - 1,
      seconds: expect.closeTo(1 + (BARS - 1) * 2.4),
    });
  });

  it('still takes taps when the beats could not be found', async () => {
    vi.mocked(findBeats).mockRejectedValue(new Error('no memory'));

    const view = await open();

    await waitFor(() => expect(screen.getByTestId('line-up')).toBeEnabled());
    await act(async () => view.clickTestId('line-up'));
    await act(async () => view.clickTestId('line-up-find'));

    expect(screen.getByTestId('line-up-finder')).toHaveTextContent(
      'could not be found',
    );
    expect(screen.getByTestId('line-up-play')).toBeEnabled();
  });

  it('says so when the timing could not be saved', async () => {
    const view = await open();

    await act(async () => {
      view.ipc.emit('save-line-up', { error: 'read-only' });
    });

    expect(screen.getByText("Couldn't save the timing")).toBeInTheDocument();
  });
});
