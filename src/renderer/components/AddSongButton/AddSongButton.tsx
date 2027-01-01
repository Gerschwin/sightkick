import { Button } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { Tooltip } from '../Tooltip';

interface AddSongButtonProps {
  hasFolder: boolean;
  importing: boolean;
  onClick: () => void;
}

export function AddSongButton({
  hasFolder,
  importing,
  onClick,
}: AddSongButtonProps) {
  return (
    <Tooltip
      title={
        hasFolder
          ? "Add songs you've downloaded (.zip or .sng)"
          : 'Choose a folder for your songs in settings first'
      }
      placement="bottom"
    >
      <Button
        icon={<FontAwesomeIcon icon={faPlus} />}
        size="large"
        aria-label="Add songs"
        data-testid="add-songs"
        disabled={!hasFolder}
        loading={importing}
        onClick={(event) => {
          // Otherwise a drum mapped to Space or Enter would press it again.
          event.currentTarget.blur();
          onClick();
        }}
      />
    </Tooltip>
  );
}
