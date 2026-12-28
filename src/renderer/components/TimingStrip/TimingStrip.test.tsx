import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimingFeedback } from '../../services/timing-feedback';
import { TimingStrip } from './TimingStrip';

function play(timing: TimingFeedback, element: string, ms: number, hits = 8) {
  act(() => {
    for (let i = 0; i < hits; i += 1) {
      timing.record(element, ms);
    }
  });
}

describe('TimingStrip', () => {
  it('says which drums are late, early or on time', () => {
    const timing = new TimingFeedback();

    render(
      <TimingStrip
        timing={timing}
        calibrationMs={0}
        onCalibrationChange={vi.fn()}
      />,
    );
    play(timing, 'kick', 32);
    play(timing, 'snare', -21);
    play(timing, 'hihat', 6);
    play(timing, 'crash', 60, 1);

    expect(screen.getByTestId('timing-kick').textContent).toContain('32 late');
    expect(screen.getByTestId('timing-snare').textContent).toContain(
      '21 early',
    );
    expect(screen.getByTestId('timing-hihat').textContent).toContain('on time');
    expect(screen.getByTestId('timing-crash').textContent).not.toContain(
      'late',
    );
  });

  it('places early drums left of center and late ones right', () => {
    const timing = new TimingFeedback();
    const left = (element: string) =>
      parseFloat(screen.getByTestId(`timing-marker-${element}`).style.left);

    render(
      <TimingStrip
        timing={timing}
        calibrationMs={0}
        onCalibrationChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId('timing-kick')).toBeTruthy();
    expect(screen.queryByTestId('timing-marker-kick')).toBeNull();

    play(timing, 'kick', 30);
    play(timing, 'snare', -30);
    play(timing, 'hihat', 500);

    expect(left('kick')).toBe(75);
    expect(left('snare')).toBe(25);
    expect(left('hihat')).toBe(100);
  });

  it('calibrates to the typical offset once there are enough hits', () => {
    const timing = new TimingFeedback();
    const onCalibrationChange = vi.fn();

    render(
      <TimingStrip
        timing={timing}
        calibrationMs={0}
        onCalibrationChange={onCalibrationChange}
      />,
    );

    const button = screen.getByTestId<HTMLButtonElement>('timing-calibrate');

    play(timing, 'kick', 40);
    expect(button.disabled).toBe(true);

    play(timing, 'snare', 40);
    fireEvent.click(button);
    expect(onCalibrationChange).toHaveBeenCalledWith(40);
  });
});
