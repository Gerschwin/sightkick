import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Measure } from '../../../chart-parser/types';
import { Reference } from './Reference';

describe('Reference', () => {
  it('adds only the extra symbols that are in the music', () => {
    const measures = [
      {
        notes: [{ notes: ['e/5/tu'] }, { notes: ['g/5/x2'], hatMark: 'open' }],
      },
    ] as unknown as Measure[];

    render(<Reference measures={measures} />);

    expect(screen.getByText('Cowbell')).toBeInTheDocument();
    expect(screen.getByText('Open hi-hat')).toBeInTheDocument();
    expect(screen.queryByText('China')).not.toBeInTheDocument();
  });
});
