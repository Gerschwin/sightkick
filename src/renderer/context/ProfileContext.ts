import { createContext, useContext } from 'react';
import { Profile } from '../../types';

interface ProfileContextValue {
  profile: Profile;
  /** Goes back to choosing who is playing. */
  switchProfile: () => void;
}

export const ProfileContext = createContext<ProfileContextValue | undefined>(
  undefined,
);

export const useProfile = () => useContext(ProfileContext);
