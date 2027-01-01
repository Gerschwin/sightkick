import { Button } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { useProfile } from '../../context/ProfileContext';
import { Tooltip } from '../Tooltip';

/** Shows who is playing, and lets somebody else take over. */
export function ProfileButton() {
  const context = useProfile();

  if (!context) {
    return undefined;
  }

  const { profile, switchProfile } = context;

  return (
    <Tooltip title="Change who's playing" placement="bottom">
      <Button
        size="large"
        icon={<FontAwesomeIcon icon={faUser} />}
        aria-label={`${profile.name}: change who's playing`}
        data-testid="profile-button"
        onClick={switchProfile}
      >
        <span className="max-w-32 truncate">{profile.name}</span>
      </Button>
    </Tooltip>
  );
}
