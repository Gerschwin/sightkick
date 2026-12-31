import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SongViewSettingsProvider,
  useSongViewSettings,
} from './SongViewSettingsContext';

describe('zoom', () => {
  beforeEach(() => localStorage.clear());

  it('is kept separately for each layout', () => {
    const { result } = renderHook(useSongViewSettings, {
      wrapper: SongViewSettingsProvider,
    });

    act(() => result.current.setSheetLayout('Scrolling'));
    act(() => result.current.setZoom(1.6));
    expect(result.current.zoom).toBe(1.6);

    act(() => result.current.setSheetLayout('Page'));
    expect(result.current.zoom).toBe(1);

    act(() => result.current.setZoom(0.8));
    act(() => result.current.setSheetLayout('Scrolling'));
    expect(result.current.zoom).toBe(1.6);
  });
});
