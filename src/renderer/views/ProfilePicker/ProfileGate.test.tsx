import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileListing } from '../../../types';
import { ProfileButton } from '../../components/ProfileButton';
import {
  installIpcMock,
  installLocalStorage,
  IpcMock,
} from '../../hooks/test-support';
import { usePersisted } from '../../hooks/usePersisted';
import { ProfileGate } from './ProfileGate';

const NEIL = { id: 'n', name: 'Neil' };
const ALEXANDER = { id: 'a', name: 'Alexander' };

function Game() {
  const [zoom, setZoom] = usePersisted('settings.zoom', 1);
  const [volume, setVolume] = usePersisted('settings.masterVolume', 100);

  return (
    <>
      <ProfileButton />
      <button
        type="button"
        data-testid="zoom"
        onClick={() => setZoom(zoom + 1)}
      >
        {zoom}
      </button>
      <button
        type="button"
        data-testid="volume"
        onClick={() => setVolume(volume - 1)}
      >
        {volume}
      </button>
    </>
  );
}

describe('choosing who is playing', () => {
  let ipc: IpcMock;
  const sent = (channel: string) =>
    ipc.sent.filter((item) => item.channel === channel).map(({ args }) => args);
  const click = (testId: string) =>
    act(async () => {
      fireEvent.click(screen.getByTestId(testId));
    });
  const list = (over: Partial<ProfileListing> = {}) =>
    act(async () =>
      ipc.emit('profiles', { profiles: [], isFolderMissing: false, ...over }),
    );
  const opened = (profile: typeof NEIL, values = {}) =>
    act(async () => ipc.emit('open-profile', { ...profile, values }));
  const typeName = (name: string) =>
    act(async () => {
      fireEvent.change(screen.getByTestId('profile-name'), {
        target: { value: name },
      });
      fireEvent.keyDown(screen.getByTestId('profile-name'), { key: 'Enter' });
      fireEvent.keyUp(screen.getByTestId('profile-name'), { key: 'Enter' });
    });

  beforeEach(() => {
    installLocalStorage();
    ipc = installIpcMock();
  });

  afterEach(() => vi.unstubAllGlobals());

  const start = () =>
    render(
      <ProfileGate>
        <Game />
      </ProfileGate>,
    );

  it('goes straight in when there is only one', async () => {
    start();
    await list({ profiles: [NEIL] });
    expect(sent('open-profile')).toEqual([['n']]);
    await opened(NEIL, { 'settings.zoom': 3 });
    expect(screen.getByTestId('zoom')).toHaveTextContent('3');

    // But not when they have just asked to change.
    await click('profile-button');
    await list({ profiles: [NEIL] });
    expect(sent('open-profile')).toHaveLength(1);
    expect(screen.getByTestId('profile-Neil')).toBeInTheDocument();
  });

  it("gives each their own, and doesn't mix them", async () => {
    start();
    await list({ profiles: [ALEXANDER, NEIL] });
    await click('profile-Neil');
    await opened(NEIL, { 'settings.zoom': 3 });
    await click('zoom');
    await click('volume');

    // The volume is the computer's, so it isn't saved with anybody.
    expect(sent('save-profile-value')).toEqual([['settings.zoom', 4]]);

    await click('profile-button');
    await list({ profiles: [ALEXANDER, NEIL] });
    await click('profile-Alexander');
    await opened(ALEXANDER);
    expect(screen.getByTestId('zoom')).toHaveTextContent('1');
    expect(screen.getByTestId('volume')).toHaveTextContent('99');
    // Nor is what nobody has chosen.
    expect(sent('save-profile-value')).toHaveLength(1);
  });

  it('gives what was there before to the first, and only once', async () => {
    localStorage.setItem('settings.zoom', '5');
    localStorage.setItem('settings.masterVolume', '40');
    start();
    await list();
    // Right up to the moment it is taken.
    localStorage.setItem('settings.countIn', 'false');
    await click('add-profile');
    await typeName('  Neil ');
    expect(sent('create-profile')).toEqual([
      ['Neil', { 'settings.zoom': 5, 'settings.countIn': false }],
    ]);

    await list({ profiles: [NEIL] });
    await click('add-profile');
    expect(screen.queryByTestId('takes-existing')).toBeNull();
    await typeName('neil');
    expect(screen.getByText(/already somebody/)).toBeInTheDocument();
    await typeName('Alexander');
    expect(sent('create-profile')[1]).toEqual(['Alexander', undefined]);
  });

  it('keeps what was there before when somebody else goes first', async () => {
    localStorage.setItem('settings.zoom', '5');
    start();
    await list({ profiles: [NEIL] });
    await opened(NEIL, { 'settings.zoom': 2 });
    await click('profile-button');
    await list({ profiles: [NEIL] });
    await click('add-profile');
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox'));
    });
    await typeName('Alexander');

    expect(sent('create-profile')).toEqual([
      ['Alexander', { 'settings.zoom': 5 }],
    ]);
  });

  it('says what is wrong and lets them go on', async () => {
    start();
    await list({
      isFolderMissing: true,
      syncedFolder: '/home/neil/Dropbox/SightKick profiles',
    });
    expect(screen.getByRole('alert')).toHaveTextContent('/home/neil/Dropbox');
    expect(screen.queryByTestId('add-profile')).toBeNull();
    await click('retry-profiles');
    expect(sent('list-profiles')).toHaveLength(2);
    await click('keep-profiles-here');
    expect(sent('keep-profiles-here')).toEqual([[false]]);

    await act(async () => ipc.emit('profiles', { error: 'No room left.' }));
    await list({ profiles: [NEIL] });
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => ipc.emit('open-profile', { error: 'It is broken.' }));
    expect(screen.getByRole('alert')).toHaveTextContent('It is broken.');
  });
});
