import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Companions, SheetFill } from './PracticeStage';

const show = (kit?: string, dial?: string) => {
  render(<Companions ref={null} zoom={1} kit={kit} dial={dial} />);

  return screen.getByTestId('companions');
};

describe('Companions', () => {
  it('keeps the kit in the middle, with or without the dial', () => {
    expect(show('kit')).toHaveClass('grid-cols-[1fr_auto_1fr]');
    expect(screen.getByText('kit')).toHaveClass('col-start-2');
  });

  it('puts the dial after the kit, and alone if there is no kit', () => {
    expect(show('kit', 'dial')).toHaveTextContent('kitdial');
  });

  it('keeps to one size, but always smaller than the music', () => {
    const scaleAt = (zoom: number) => {
      const { unmount } = render(
        <Companions ref={null} zoom={zoom} kit="kit" />,
      );
      const scale = Number(screen.getByText('kit').style.zoom);

      unmount();

      return scale;
    };

    expect(scaleAt(1.25)).toBeCloseTo(0.8);
    expect(scaleAt(0.7)).toBe(0.9);
    expect(scaleAt(2)).toBe(0.6);
  });

  it('needs no columns for the dial alone', () => {
    expect(show(undefined, 'dial')).not.toHaveClass('grid');
  });
});

describe('SheetFill', () => {
  it('matches the sheet above it', () => {
    const { rerender } = render(<SheetFill zoom={1} isGrid={false} />);

    expect(screen.getByTestId('sheet-fill')).toHaveClass('bg-paper');
    rerender(<SheetFill zoom={1} isGrid />);
    expect(screen.getByTestId('sheet-fill')).toHaveClass('bg-surface');
  });
});
