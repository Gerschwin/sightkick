import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { SongViewSettingsProvider } from '../../context/SongViewSettingsContext';
import { TimingFeedback } from '../../services/timing-feedback';
import { CalibrationSettings } from './CalibrationSettings';

function setup(settings: Record<string, unknown> = {}, isPractice = true) {
  const timing = new TimingFeedback();

  Object.entries(settings).forEach(([key, value]) =>
    localStorage.setItem(`settings.${key}`, JSON.stringify(value)),
  );
  render(
    <SongViewSettingsProvider>
      <CalibrationSettings timing={isPractice ? timing : undefined} />
    </SongViewSettingsProvider>,
  );

  return (ms: number, hits: number) =>
    act(() => {
      for (let i = 0; i < hits; i += 1) {
        timing.record('snare', ms);
      }
    });
}

const hitTiming = () =>
  screen.getByRole('spinbutton', { name: 'Hit timing in milliseconds' });

describe('CalibrationSettings', () => {
  beforeEach(() => localStorage.clear());

  it('measures hit timing from what was played, given enough hits', () => {
    const play = setup();
    const button = screen.getByTestId('timing-calibrate');

    play(40, 15);
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Play 1 more hit to calibrate');

    play(40, 1);
    fireEvent.click(button);
    expect(hitTiming()).toHaveValue('40');
    expect(localStorage.getItem('settings.timingCalibrationMs')).toBe('40');
  });

  it('can be set by hand anywhere, and measured only in practice', () => {
    setup({ timingCalibrationMs: 25 }, false);

    expect(screen.queryByTestId('timing-calibrate')).toBeNull();
    fireEvent.change(hitTiming(), { target: { value: '0' } });
    expect(localStorage.getItem('settings.timingCalibrationMs')).toBe('0');
  });

  it('keeps staff timing beside it, for the staff that scrolls', () => {
    setup({ sheetLayout: 'Scrolling' });

    expect(screen.getByLabelText('Staff timing in milliseconds')).toBeVisible();
    expect(hitTiming()).toBeVisible();
  });

  it('goes away when there is nothing to line up', () => {
    setup({ sheetLayout: 'Page', showTiming: false });

    expect(screen.queryByTestId('calibration-settings')).toBeNull();
  });
});
