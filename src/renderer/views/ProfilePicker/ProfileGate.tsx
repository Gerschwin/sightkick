import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import {
  IpcResult,
  isIpcError,
  OpenProfile,
  Profile,
  ProfileListing,
} from '../../../types';
import { antdTheme } from '../../antdTheme';
import { ProfileContext } from '../../context/ProfileContext';
import {
  closePersonalValues,
  openPersonalValues,
} from '../../services/personal-storage';
import { ProfilePicker } from './ProfilePicker';

function SaveWarning() {
  const { notification } = AntdApp.useApp();

  useEffect(
    () =>
      window.electron.ipcRenderer.on('profile-not-saved', () =>
        notification.error({
          key: 'profile-not-saved',
          title: "Couldn't save your progress",
          description:
            "The folder your profile is kept in can't be reached. It will be saved with your next change once it can.",
          placement: 'bottomRight',
        }),
      ),
    [notification],
  );

  return undefined;
}

/**
 * Finds out who is playing before anything else starts, as what they have saved
 * is read from the first moment.
 */
export function ProfileGate({ children }: { children: ReactNode }) {
  const [listing, setListing] = useState<ProfileListing>();
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState<string>();
  const open = useCallback(
    (id: string) => window.electron.ipcRenderer.sendMessage('open-profile', id),
    [],
  );

  useEffect(() => {
    // Nobody has been found yet, whether from starting up or from being new.
    let isNobody = true;
    const { on, sendMessage } = window.electron.ipcRenderer;
    const stopListing = on<IpcResult<ProfileListing>>('profiles', (payload) => {
      if (isIpcError(payload)) {
        setError(payload.error);

        return;
      }

      setError(undefined);
      setListing(payload);

      if (isNobody && payload.profiles.length === 1) {
        sendMessage('open-profile', payload.profiles[0].id);
      }

      isNobody = payload.profiles.length === 0;
    });
    const stopOpening = on<IpcResult<OpenProfile>>(
      'open-profile',
      (payload) => {
        if (isIpcError(payload)) {
          setError(payload.error);

          return;
        }

        openPersonalValues(payload.values);
        setError(undefined);
        setProfile({ id: payload.id, name: payload.name });
      },
    );

    sendMessage('list-profiles');

    return () => {
      stopListing();
      stopOpening();
    };
  }, []);

  const switchProfile = useCallback(() => {
    closePersonalValues();
    setProfile(undefined);
    window.electron.ipcRenderer.sendMessage('list-profiles');
  }, []);
  const context = useMemo(
    () => profile && { profile, switchProfile },
    [profile, switchProfile],
  );

  return (
    <ConfigProvider theme={antdTheme}>
      <AntdApp>
        <SaveWarning />
        {context ? (
          <ProfileContext.Provider value={context}>
            {children}
          </ProfileContext.Provider>
        ) : (
          (listing ?? error) && (
            <ProfilePicker listing={listing} error={error} onOpen={open} />
          )
        )}
      </AntdApp>
    </ConfigProvider>
  );
}
