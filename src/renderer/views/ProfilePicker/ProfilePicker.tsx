import { useState } from 'react';
import { App, Button, Checkbox, Dropdown, Input, Modal } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faEllipsisVertical,
  faFolder,
  faPlus,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { Profile, ProfileListing } from '../../../types';
import { FullScreenButton } from '../../components/FullScreenButton';
import { claimValues, unclaimedValues } from '../../services/personal-storage';

interface Props {
  listing: ProfileListing | undefined;
  error: string | undefined;
  onOpen: (id: string) => void;
}

const MAX_NAME_LENGTH = 30;
const COLORS = ['snare', 'hihat', 'ride', 'crash', 'kick'];
const colorOf = (name: string) =>
  COLORS[
    [...name].reduce((sum, letter) => sum + (letter.codePointAt(0) ?? 0), 0) %
      COLORS.length
  ];
const send = (
  ...args: Parameters<typeof window.electron.ipcRenderer.sendMessage>
) => window.electron.ipcRenderer.sendMessage(...args);

/** Asks who is playing, and looks after the list of them. */
export function ProfilePicker({ listing, error, onOpen }: Props) {
  const { modal } = App.useApp();
  const profiles = listing?.profiles ?? [];
  const isFolderMissing = listing?.isFolderMissing ?? false;
  const isFirst = profiles.length === 0;
  /** Nobody while a new one is being added. */
  const [edited, setEdited] = useState<Profile>();
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [takesExisting, setTakesExisting] = useState(false);
  const hasExisting = Object.keys(unclaimedValues() ?? {}).length > 0;
  const trimmed = name.trim();
  const isTaken = profiles.some(
    (item) =>
      item.id !== edited?.id &&
      item.name.toLowerCase() === trimmed.toLowerCase(),
  );
  const startAdding = () => {
    setName('');
    setTakesExisting(isFirst);
    setIsAdding(true);
  };
  const close = () => {
    setIsAdding(false);
    setEdited(undefined);
  };
  const submit = () => {
    if (!trimmed || isTaken) {
      return;
    }

    if (edited) {
      send('rename-profile', edited.id, trimmed);
    } else {
      const existing =
        takesExisting || (isFirst && !hasExisting)
          ? unclaimedValues() ?? {}
          : undefined;

      send('create-profile', trimmed, existing);

      if (existing) {
        claimValues();
      }
    }

    close();
  };
  const remove = (profile: Profile) =>
    modal.confirm({
      title: `Delete ${profile.name}?`,
      content: `Their scores, favourites and exercises go to the bin${
        listing?.syncedFolder ? ', on every computer that uses this folder' : ''
      }.`,
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: () => send('delete-profile', profile.id),
    });

  return (
    <div className="h-screen overflow-auto bg-bg font-ui flex flex-col">
      <div className="p-4 flex justify-end">
        <FullScreenButton />
      </div>
      <div className="grow flex flex-col items-center justify-center gap-8 p-6">
        <h1 className="m-0 text-text-body text-3xl font-semibold">
          Who&apos;s playing?
        </h1>

        {(error !== undefined || isFolderMissing) && (
          <div
            role="alert"
            className="max-w-150 flex items-start gap-3 rounded-[11px] border border-accent-soft-border bg-accent-medium-bg p-4 text-text-body"
          >
            <FontAwesomeIcon
              icon={faTriangleExclamation}
              className="mt-1 text-accent-bright"
            />
            <div className="min-w-0 wrap-break-word">
              {isFolderMissing
                ? `The folder profiles are kept in can't be found: ${listing?.syncedFolder}. Check that it is connected, then try again.`
                : `That didn't work. ${error}`}
            </div>
          </div>
        )}

        {isFolderMissing ? (
          <Button
            type="primary"
            size="large"
            data-testid="retry-profiles"
            onClick={() => send('list-profiles')}
          >
            Try again
          </Button>
        ) : (
          <div className="flex flex-wrap justify-center gap-4 max-w-225">
            {profiles.map((profile) => (
              <div key={profile.id} className="relative">
                <button
                  type="button"
                  data-testid={`profile-${profile.name}`}
                  autoFocus={profile.id === listing?.lastId}
                  onClick={() => onOpen(profile.id)}
                  className="w-44 h-48 flex flex-col items-center justify-center gap-4 rounded-[11px] p-4 cursor-pointer bg-surface border border-divider text-text-body hover:bg-accent-medium-bg hover:border-accent-soft-border focus-visible:bg-accent-medium-bg focus-visible:border-accent-soft-border"
                >
                  <span
                    className="size-20 rounded-full flex items-center justify-center text-white text-3xl font-semibold"
                    style={{
                      background: `var(--color-${colorOf(profile.name)})`,
                    }}
                  >
                    {[...profile.name][0]?.toUpperCase()}
                  </span>
                  <span className="max-w-full truncate text-[17px]">
                    {profile.name}
                  </span>
                </button>
                <Dropdown
                  trigger={['click']}
                  menu={{
                    items: [
                      { key: 'rename', label: 'Rename' },
                      { key: 'delete', label: 'Delete', danger: true },
                    ],
                    onClick: ({ key }) => {
                      if (key === 'delete') {
                        remove(profile);
                      } else {
                        setName(profile.name);
                        setEdited(profile);
                      }
                    },
                  }}
                >
                  <Button
                    type="text"
                    icon={<FontAwesomeIcon icon={faEllipsisVertical} />}
                    aria-label={`More for ${profile.name}`}
                    data-testid={`profile-menu-${profile.name}`}
                    className="absolute! top-1 right-1"
                  />
                </Dropdown>
              </div>
            ))}
            <button
              type="button"
              data-testid="add-profile"
              onClick={startAdding}
              className="w-44 h-48 flex flex-col items-center justify-center gap-4 rounded-[11px] p-4 cursor-pointer bg-transparent border border-dashed border-divider text-text-body text-[17px] hover:bg-accent-medium-bg hover:border-accent-soft-border"
            >
              <FontAwesomeIcon icon={faPlus} className="text-2xl" />
              {isFirst ? 'Add yourself' : 'Add someone'}
            </button>
          </div>
        )}

        <div className="max-w-150 text-center text-text-muted flex flex-col items-center gap-3">
          <div className="wrap-break-word max-w-full">
            {listing?.syncedFolder ? (
              <>Profiles are kept in {listing.syncedFolder}</>
            ) : (
              <>
                Profiles are kept on this computer. To have them on your other
                computers too, keep them in a folder that Dropbox, Google Drive
                or similar keeps in sync, and choose the same folder there.
              </>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              icon={<FontAwesomeIcon icon={faFolder} />}
              data-testid="choose-profiles-folder"
              onClick={() => send('choose-profiles-folder')}
            >
              {listing?.syncedFolder
                ? 'Use another folder'
                : 'Use a synced folder'}
            </Button>
            {listing?.syncedFolder && (
              <Button
                data-testid="keep-profiles-here"
                onClick={() => send('keep-profiles-here', !isFolderMissing)}
              >
                Only on this computer
              </Button>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={isAdding || edited !== undefined}
        title={edited ? `Rename ${edited.name}` : 'New profile'}
        okText={edited ? 'Rename' : 'Add'}
        okButtonProps={{ disabled: !trimmed || isTaken }}
        onOk={submit}
        onCancel={close}
        destroyOnHidden
      >
        <Input
          autoFocus
          aria-label="Name"
          placeholder="Name"
          data-testid="profile-name"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={({ target }) => setName(target.value)}
          onPressEnter={submit}
        />
        {isTaken && (
          <div className="mt-2 text-accent-bright">
            There is already somebody called that.
          </div>
        )}
        {!edited && hasExisting && (
          <Checkbox
            className="mt-4!"
            data-testid="takes-existing"
            checked={takesExisting}
            onChange={({ target }) => setTakesExisting(target.checked)}
          >
            Start with the scores, favourites and settings already on this
            computer
          </Checkbox>
        )}
      </Modal>
    </div>
  );
}
