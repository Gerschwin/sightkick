import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimingFeedback } from '../../services/timing-feedback';
import { TimingDial } from './TimingDial';

function setup() {
  const timing = new TimingFeedback();
  const onCalibrationChange = vi.fn();

  render(
    <TimingDial
      timing={timing}
      calibrationMs={0}
      onCalibrationChange={onCalibrationChange}
    />,
  );

  return {
    onCalibrationChange,
    play: (element: string, ms: number, hits = 12) =>
      act(() => {
        for (let i = 0; i < hits; i += 1) {
          timing.record(element, ms);
        }
      }),
    verdict: () => screen.getByTestId('timing-verdict').textContent,
    angle: () =>
      parseFloat(
        screen
          .getByTestId('timing-needle')
          .style.transform.replace('rotate(', ''),
      ),
  };
}

describe('TimingDial', () => {
  it('waits for a few hits before judging', () => {
    const { play, verdict, angle } = setup();

    play('kick', 50, 3);
    expect(verdict()).toBe('Play along');
    expect(angle()).toBe(0);
  });

  it('leans left when dragging and right when rushing', () => {
    const { play, verdict, angle } = setup();

    play('kick', 30);
    expect(verdict()).toBe('Dragging 30 ms');
    expect(angle()).toBe(-37.5);

    play('kick', -30);
    expect(verdict()).toBe('Rushing 30 ms');
    expect(angle()).toBe(37.5);
  });

  it('stands near 12 when on time, and stops at the ends', () => {
    const { play, verdict, angle } = setup();

    play('snare', 0);
    expect(verdict()).toBe('On time');
    expect(angle()).toBeCloseTo(0);

    play('snare', 500);
    expect(angle()).toBe(-75);
  });

  it('gives one reading for the whole kit', () => {
    const { play, verdict } = setup();

    play('kick', 20, 4);
    play('snare', 30, 4);
    play('hihat', 40, 4);

    expect(verdict()).toBe('Dragging 30 ms');
  });

  it('calibrates to the typical offset once there are enough hits', () => {
    const { play, onCalibrationChange } = setup();
    const button = screen.getByTestId<HTMLButtonElement>('timing-calibrate');

    play('kick', 40, 8);
    expect(button.disabled).toBe(true);

    play('snare', 40, 8);
    fireEvent.click(button);
    expect(onCalibrationChange).toHaveBeenCalledWith(40);
  });
});
