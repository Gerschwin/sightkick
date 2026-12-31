import { describe, expect, it } from 'vitest';
import { PAD_ELEMENTS, KIT_ELEMENTS } from '../../constants';
import { ELEMENT_TO_KEYS } from './constants';
import { elementOf } from './helpers';

describe('a second crash pad', () => {
  it('plays the same note as the first, and is reported as a crash', () => {
    expect(ELEMENT_TO_KEYS.crash2).toEqual(ELEMENT_TO_KEYS.crash);
    expect(elementOf('a/5')).toBe('crash');
  });

  it('can be assigned, without becoming a drum of its own elsewhere', () => {
    expect(PAD_ELEMENTS.map(({ value }) => value)).toContain('crash2');
    expect(KIT_ELEMENTS.has('crash2')).toBe(false);
  });
});
