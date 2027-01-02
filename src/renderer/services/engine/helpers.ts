import {
  EXTRA_ELEMENTS,
  KEY_TO_ELEMENT,
} from '../../../chart-parser/constants';
import { DrawnNote, Note } from '../../../chart-parser/types';
import { InputMapping } from '../../../types';
import { ELEMENT_TO_KEYS } from './constants';
import { NotePos } from './types';

/** Whether a note is for a piece that few kits have. */
export function isExtraPiece(prefix: string): boolean {
  return EXTRA_ELEMENTS.has(KEY_TO_ELEMENT[prefix]);
}

/**
 * What tells one piece's notes from another's. The extra pieces keep their
 * whole key, as a cowbell is written in the same place as a tom.
 */
export function keyPrefix(key: string): string {
  const [pitch, octave] = key.split('/');

  return KEY_TO_ELEMENT[key] && !isExtraPiece(key) ? `${pitch}/${octave}` : key;
}

export function elementOf(prefix: string): string | undefined {
  return Object.keys(ELEMENT_TO_KEYS).find((element) =>
    ELEMENT_TO_KEYS[element].includes(prefix),
  );
}

/** Extra pieces only count once there is a pad for them. */
export function isScored(prefix: string, mapping: InputMapping): boolean {
  const element = elementOf(prefix);

  return (
    element !== undefined &&
    (!isExtraPiece(prefix) || !!mapping[element as keyof InputMapping]?.length)
  );
}

/** The parts of a note that there are pads for, which are all that count. */
export function scoredPrefixes(note: Note, mapping: InputMapping): string[] {
  return note.isRest
    ? []
    : [...new Set(note.notes.map(keyPrefix))].filter((prefix) =>
        isScored(prefix, mapping),
      );
}

/**
 * The shortest way round a loop: a hit just before the loop restarts is early
 * for its first note, not almost a whole loop late.
 */
export function loopedOffset(offset: number, loopLength: number): number {
  return loopLength > 0
    ? offset - Math.round(offset / loopLength) * loopLength
    : offset;
}

export function samePos(
  a: NotePos | undefined,
  b: NotePos | undefined,
): boolean {
  if (!a || !b) {
    return a === b;
  }

  return a.measureIdx === b.measureIdx && a.noteIdx === b.noteIdx;
}

export function flashClass(el: SVGElement, cls: string): void {
  if (el.classList.contains(cls)) {
    return;
  }

  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), {
    once: true,
  });
}

export function forEachNoteHead(
  note: DrawnNote,
  cb: (el: SVGElement, prefix: string) => void,
): void {
  note.getKeys().forEach((key, i) => {
    const el = note.noteHeads[i]?.getSVGElement();

    if (el) {
      cb(el, keyPrefix(key));
    }
  });
}

export function getScrollParent(
  node: HTMLElement | undefined,
): HTMLElement | undefined {
  let el = node?.parentElement ?? undefined;

  while (el) {
    const { overflowY } = getComputedStyle(el);

    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight
    ) {
      return el;
    }

    el = el.parentElement ?? undefined;
  }

  return undefined;
}
