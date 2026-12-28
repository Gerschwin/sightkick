import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimingResult } from '../../services/timing-feedback';
import { ScoreSummary } from './ScoreSummary';

const TIMING: TimingResult = {
  score: 0.684,
  elements: [
    { element: 'kick', hits: 20, offsetMs: 34 },
    { element: 'crash', hits: 1, offsetMs: 80 },
  ],
};

function show(timing?: TimingResult, isTimingCalibrated = true) {
  render(
    <ScoreSummary
      isOpen
      onRetry={vi.fn()}
      onNextSong={vi.fn()}
      songData={undefined}
      difficulty="expert"
      scoreData={{ hitNotes: 80, totalNotes: 100, falseHits: 0 }}
      timing={timing}
      isTimingCalibrated={isTimingCalibrated}
    />,
  );
}

describe('ScoreSummary timing', () => {
  it('leaves timing out when there is none', () => {
    show();

    expect(screen.queryByTestId('timing-result')).toBeNull();
  });

  it('adds timing beside an unchanged accuracy', () => {
    show(TIMING);

    expect(screen.getByText(/80%/)).toBeTruthy();
    expect(screen.getByText('68% timing')).toBeTruthy();
    expect(screen.getByTestId('timing-result-kick').textContent).toContain(
      '34 ms late',
    );
    expect(screen.queryByTestId('timing-result-crash')).toBeNull();
    expect(screen.queryByText(/Not calibrated/)).toBeNull();
  });

  it('warns when timing has not been calibrated', () => {
    show(TIMING, false);

    expect(screen.getByText(/Not calibrated/)).toBeTruthy();
  });
});
