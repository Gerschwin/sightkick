import themedark from './theme';
import { ControlMapping, InputElement } from '../types';
import { ControlCategory, MappingElement } from './types';
import { SheetMusicColors } from '../chart-parser/renderer';
import { faCircle as faCircleRegular } from '@fortawesome/free-regular-svg-icons';
import { groupBy } from 'es-toolkit';
import {
  faAnglesRight,
  faArrowDown,
  faArrowLeft,
  faArrowRight,
  faArrowUp,
  faBell,
  faBook,
  faCheck,
  faChevronLeft,
  faCircle,
  faDumbbell,
  faPause,
  faShoePrints,
  faSnowflake,
  faSort,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';

const KIT_ELEMENT_LIST: MappingElement[] = [
  {
    value: 'hihat',
    displayName: 'Hi-Hat',
    color: 'var(--color-hihat)',
    icon: faXmark,
    type: 'cymbal',
  },
  {
    value: 'ride',
    displayName: 'Ride',
    color: 'var(--color-ride)',
    icon: faXmark,
    type: 'cymbal',
  },
  {
    value: 'crash',
    displayName: 'Crash',
    color: 'var(--color-crash)',
    icon: faXmark,
    type: 'cymbal',
  },
  {
    value: 'snare',
    displayName: 'Snare',
    color: 'var(--color-snare)',
    icon: faCircle,
    type: 'drum',
  },
  {
    value: 'tom1',
    displayName: 'Tom 1',
    icon: faCircle,
    color: 'var(--color-tom1)',
    type: 'drum',
  },
  {
    value: 'tom2',
    displayName: 'Tom 2',
    icon: faCircle,
    color: 'var(--color-tom2)',
    type: 'drum',
  },
  {
    value: 'tom3',
    displayName: 'Tom 3',
    icon: faCircle,
    color: 'var(--color-tom3)',
    type: 'drum',
  },
  {
    value: 'kick',
    displayName: 'Kick',
    icon: faCircle,
    color: 'var(--color-kick)',
    type: 'drum',
  },
];

export const SHEET_MUSIC_COLORS: SheetMusicColors = {
  note: themedark.color.ink,
  stave: themedark.color.textMuted,
};

export const KIT_ELEMENTS = new Map<InputElement, MappingElement>(
  KIT_ELEMENT_LIST.map((element): [InputElement, MappingElement] => [
    element.value,
    element,
  ]),
);

/** What pads can be assigned to: the kit, a second crash and the snare's rim. */
export const PAD_ELEMENTS: MappingElement[] = KIT_ELEMENT_LIST.flatMap(
  (element): MappingElement[] => {
    if (element.value === 'crash') {
      return [
        element,
        { ...element, value: 'crash2', displayName: 'Crash 2 (optional)' },
      ];
    }

    if (element.value === 'snare') {
      return [
        element,
        {
          ...element,
          value: 'snarerim',
          displayName: 'Snare Rim',
          icon: faCircleRegular,
          hint: 'Optional, and counts as the snare too. Once set, cross-sticks have to be hit here.',
        },
      ];
    }

    return [element];
  },
);

/** What only some songs have. */
export const EXTRA_PAD_ELEMENTS: MappingElement[] = [
  {
    value: 'splash',
    displayName: 'Splash',
    color: 'var(--color-splash)',
    icon: faXmark,
    type: 'cymbal',
  },
  {
    value: 'china',
    displayName: 'China',
    color: 'var(--color-china)',
    icon: faXmark,
    type: 'cymbal',
  },
  {
    value: 'cowbell',
    displayName: 'Cowbell',
    color: 'var(--color-cowbell)',
    icon: faBell,
    type: 'drum',
  },
  {
    value: 'tambourine',
    displayName: 'Tambourine',
    color: 'var(--color-tambourine)',
    icon: faCircle,
    type: 'drum',
  },
  {
    value: 'hatfoot',
    displayName: 'Hi-Hat Foot',
    color: 'var(--color-hatfoot)',
    icon: faShoePrints,
    type: 'cymbal',
  },
];

/** Everything a song can have, by name. */
export const ALL_ELEMENTS = new Map<InputElement, MappingElement>(
  [...KIT_ELEMENT_LIST, ...EXTRA_PAD_ELEMENTS].map((element) => [
    element.value,
    element,
  ]),
);

export const CONTROL_ELEMENTS: MappingElement[] = [
  {
    value: 'up',
    displayName: 'Up',
    color: themedark.color.textMuted,
    icon: faArrowUp,
    category: 'shared',
    type: 'control',
  },
  {
    value: 'down',
    displayName: 'Down',
    color: themedark.color.textMuted,
    icon: faArrowDown,
    category: 'shared',
    type: 'control',
  },
  {
    value: 'left',
    displayName: 'Left',
    color: themedark.color.textMuted,
    icon: faArrowLeft,
    category: 'game',
    type: 'control',
  },
  {
    value: 'right',
    displayName: 'Right',
    color: themedark.color.textMuted,
    icon: faArrowRight,
    category: 'game',
    type: 'control',
  },
  {
    value: 'confirm',
    displayName: 'Confirm',
    color: themedark.color.textMuted,
    icon: faCheck,
    category: 'shared',
    type: 'control',
  },
  {
    value: 'back',
    displayName: 'Back',
    color: themedark.color.textMuted,
    icon: faChevronLeft,
    category: 'shared',
    type: 'control',
  },
  {
    value: 'difficulty',
    displayName: 'Difficulty',
    color: themedark.color.textMuted,
    icon: faDumbbell,
    category: 'library',
    type: 'control',
  },
  {
    value: 'library',
    displayName: 'Library',
    color: themedark.color.textMuted,
    icon: faBook,
    category: 'library',
    type: 'control',
  },
  {
    value: 'sort',
    displayName: 'Sort',
    color: themedark.color.textMuted,
    icon: faSort,
    category: 'library',
    type: 'control',
  },
  {
    value: 'pause',
    displayName: 'Pause',
    color: themedark.color.textMuted,
    icon: faPause,
    category: 'game',
    type: 'control',
  },
  {
    value: 'faster',
    displayName: 'Faster',
    color: themedark.color.textMuted,
    icon: faAnglesRight,
    category: 'game',
    type: 'control',
  },
  {
    value: 'slower',
    displayName: 'Slower',
    color: themedark.color.textMuted,
    icon: faSnowflake,
    category: 'game',
    type: 'control',
  },
];

export const GROUPED_CONTROL_ELEMENTS = groupBy(
  CONTROL_ELEMENTS,
  (e) => e.category!,
);

export const CONTROL_CATEGORIES = new Map<
  keyof ControlMapping,
  ControlCategory
>(CONTROL_ELEMENTS.map((e) => [e.value as keyof ControlMapping, e.category!]));

export const CATEGORY_CONFLICTS: Record<ControlCategory, ControlCategory[]> = {
  shared: ['shared', 'library', 'game'],
  library: ['shared', 'library'],
  game: ['shared', 'game'],
};
