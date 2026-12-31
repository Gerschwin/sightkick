import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useFullScreenShortcut } from '../../hooks/useFullScreen';
import { FullScreenButton } from './FullScreenButton';

let element: Element | null;

function change(next: Element | null) {
  element = next;
  document.dispatchEvent(new Event('fullscreenchange'));

  return Promise.resolve();
}

function Page() {
  useFullScreenShortcut();

  return <FullScreenButton />;
}

describe('FullScreenButton', () => {
  beforeEach(() => {
    element = null;
    Object.defineProperties(document, {
      fullscreenElement: { configurable: true, get: () => element },
      exitFullscreen: { configurable: true, value: () => change(null) },
    });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: () => change(document.documentElement),
    });
    render(<Page />);
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement');
    Reflect.deleteProperty(document, 'exitFullscreen');
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    vi.restoreAllMocks();
  });

  it('goes to full screen and back', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(element).toBe(document.documentElement);

    fireEvent.click(screen.getByRole('button', { name: 'Leave full screen' }));
    expect(element).toBeNull();
  });

  it('answers to F11, once per press', () => {
    fireEvent.keyDown(window, { key: 'F11' });
    fireEvent.keyDown(window, { key: 'F11', repeat: true });
    expect(element).toBe(document.documentElement);

    fireEvent.keyDown(window, { key: 'F11' });
    expect(element).toBeNull();
  });

  it('notices when full screen is left another way, such as with Escape', () => {
    fireEvent.keyDown(window, { key: 'F11' });
    act(() => {
      change(null);
    });

    expect(screen.getByRole('button', { name: 'Full screen' })).toBeVisible();
  });
});
