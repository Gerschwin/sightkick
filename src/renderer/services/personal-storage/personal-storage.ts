/** What belongs to the computer and the kit, whoever is playing. */
const SHARED_KEYS = [
  'settings.selectedDevice',
  'settings.inputMappings',
  'settings.controlMappings',
  'settings.timingCalibrationMs',
  'settings.staffOffsetMs',
  'settings.masterVolume',
  'settings.mixerLevels',
  'settings.supportDismissed',
];
const UNCLAIMED_KEY = 'profiles.unclaimed';
let isProfileOpen = false;
const isPersonal = (key: string) =>
  /^(settings|exercises)\./.test(key) && !SHARED_KEYS.includes(key);
const personalKeys = () =>
  Array.from({ length: localStorage.length }, (_, index) =>
    localStorage.key(index),
  ).filter((key) => key !== null && isPersonal(key)) as string[];

function parse(text: string | null): unknown {
  try {
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Saves a value here, and with the profile if it goes with the player. */
export function saveValue(key: string, value: unknown): void {
  const text = JSON.stringify(value);

  if (localStorage.getItem(key) === text) {
    return;
  }

  localStorage.setItem(key, text);

  if (isProfileOpen && isPersonal(key)) {
    window.electron.ipcRenderer.sendMessage('save-profile-value', key, value);
  }
}

/** Saves what a value is until it is chosen, which is nobody's choice. */
export function saveDefault(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * What was saved before there were profiles, until somebody takes it. It is put
 * aside when a profile is opened, as that replaces it.
 */
export function unclaimedValues(): Record<string, unknown> | undefined {
  const saved = parse(localStorage.getItem(UNCLAIMED_KEY));

  if (saved !== undefined) {
    return (saved as Record<string, unknown> | null) ?? undefined;
  }

  return Object.fromEntries(
    personalKeys().flatMap((key) => {
      const value = parse(localStorage.getItem(key));

      return value === undefined || value === null ? [] : [[key, value]];
    }),
  );
}

export function claimValues(): void {
  localStorage.setItem(UNCLAIMED_KEY, 'null');
}

/** Puts what is remembered for a player where the rest of the app looks. */
export function openPersonalValues(values: Record<string, unknown>): void {
  // Only now, so that nothing saved up to this moment is missed.
  if (localStorage.getItem(UNCLAIMED_KEY) === null) {
    localStorage.setItem(UNCLAIMED_KEY, JSON.stringify(unclaimedValues()));
  }

  personalKeys().forEach((key) => localStorage.removeItem(key));
  Object.entries(values)
    .filter(([key]) => isPersonal(key))
    .forEach(([key, value]) =>
      localStorage.setItem(key, JSON.stringify(value)),
    );
  isProfileOpen = true;
}

export function closePersonalValues(): void {
  isProfileOpen = false;
}
