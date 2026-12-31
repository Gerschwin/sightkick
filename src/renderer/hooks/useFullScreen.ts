import { useEffect, useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  document.addEventListener('fullscreenchange', onChange);

  return () => document.removeEventListener('fullscreenchange', onChange);
}

function isFullScreen(): boolean {
  return Boolean(document.fullscreenElement);
}

export function toggleFullScreen(): void {
  const change = isFullScreen()
    ? document.exitFullscreen()
    : // The whole page, so that menus and messages stay visible.
      document.documentElement.requestFullscreen();

  change.catch((error: unknown) => {
    console.warn('Could not change full screen', error);
  });
}

export function useIsFullScreen(): boolean {
  return useSyncExternalStore(subscribe, isFullScreen);
}

export function useFullScreenShortcut(): void {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'F11' && !event.repeat) {
        event.preventDefault();
        toggleFullScreen();
      }
    };

    window.addEventListener('keydown', handle);

    return () => window.removeEventListener('keydown', handle);
  }, []);
}
