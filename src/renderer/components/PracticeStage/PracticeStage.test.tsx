import { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Companions, SheetBed } from './PracticeStage';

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

describe('SheetBed', () => {
  const bed = (props: Partial<ComponentProps<typeof SheetBed>>) => (
    <SheetBed
      ref={null}
      zoom={1}
      isScrolling
      isGrid={false}
      isFilling
      hasCompanions
      {...props}
    >
      music
    </SheetBed>
  );

  it('takes its share of the window in the color of the sheet on it', () => {
    const { rerender } = render(bed({}));

    expect(screen.getByTestId('sheet-bed')).toHaveClass('bg-paper');
    expect(screen.getByTestId('sheet-bed')).toHaveStyle({ flexBasis: '51%' });
    rerender(bed({ isGrid: true }));
    expect(screen.getByTestId('sheet-bed')).toHaveStyle({ flexBasis: '51%' });
    expect(screen.getByTestId('sheet-bed')).toHaveClass('bg-surface');
  });

  it('holds the staff in the middle, whatever is shown around it', () => {
    const { rerender } = render(bed({ isStaffCentred: true }));
    const element = screen.getByTestId('sheet-bed');

    expect(element.children[0]).toHaveStyle({
      flexBasis: 'calc(50% - 106px)',
    });
    expect(element).not.toHaveClass('justify-center');
    rerender(bed({ isStaffCentred: true, isGrid: true }));
    expect(element.children).toHaveLength(1);
    expect(element).toHaveClass('justify-center');
  });

  it('keeps the element the music is drawn in through every layout', () => {
    const { rerender } = render(bed({ isStaffCentred: true }));
    const music = screen.getByText('music');

    rerender(bed({ isFilling: false }));
    expect(screen.getByText('music')).toBe(music);
    rerender(bed({ isScrolling: false }));
    expect(screen.getByText('music')).toBe(music);
  });
});
