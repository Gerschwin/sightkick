import { RefObject, useEffect, useRef } from 'react';
import { useInput } from '../context/InputContext';

const SPACE = 'keyboard:Space';

/**
 * Space presses the play button while nothing else is selected. Otherwise it
 * is for whatever is, such as a switch, or for what it has been assigned to.
 */
export function useSpaceToPlay(buttonRef: RefObject<HTMLButtonElement | null>) {
  const { inputMapping, controlMapping } = useInput();
  const isAssigned = [inputMapping, controlMapping].some((mapping) =>
    Object.values(mapping).some((controlIds) => controlIds?.includes(SPACE)),
  );
  const isAssignedRef = useRef(isAssigned);

  useEffect(() => {
    isAssignedRef.current = isAssigned;
  }, [isAssigned]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.code !== 'Space' ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.target !== document.body ||
        isAssignedRef.current
      ) {
        return;
      }

      // It would scroll the page.
      event.preventDefault();

      if (!event.repeat) {
        buttonRef.current?.click();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, [buttonRef]);
}
