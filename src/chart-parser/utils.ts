import { noteTypes, noteFlags } from 'scan-chart';

const KEY_LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'b'];

function keyPitch(key: string) {
  const [letter, octave] = key.split('/');

  return Number(octave) * 7 + KEY_LETTERS.indexOf(letter);
}

export function sortKeys(keys: string[]) {
  return [...new Set(keys)].sort((a, b) => keyPitch(a) - keyPitch(b));
}

export function noteToKey(
  type: number,
  flags: number,
  isFiveLane: boolean,
): string | null {
  switch (type) {
    case noteTypes.kick:
      return flags & noteFlags.doubleKick ? 'e/4' : 'f/4';

    case noteTypes.redDrum:
      return 'c/5';

    case noteTypes.yellowDrum:
      if (isFiveLane) {
        return 'g/5/x2';
      }

      return flags & noteFlags.cymbal ? 'g/5/x2' : 'e/5';

    case noteTypes.blueDrum:
      if (isFiveLane) {
        return 'd/5';
      }

      return flags & noteFlags.cymbal ? 'f/5/x2' : 'd/5';

    case noteTypes.greenDrum:
      return flags & noteFlags.cymbal ? 'a/5/x2' : 'a/4';

    default:
      return null;
  }
}
