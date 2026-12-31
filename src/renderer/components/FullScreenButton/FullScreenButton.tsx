import { Button } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCompress, faExpand } from '@fortawesome/free-solid-svg-icons';
import { toggleFullScreen, useIsFullScreen } from '../../hooks/useFullScreen';
import { Tooltip } from '../Tooltip';

export function FullScreenButton() {
  const isFullScreen = useIsFullScreen();
  const label = isFullScreen ? 'Leave full screen' : 'Full screen';

  return (
    <Tooltip title={`${label} (F11)`} placement="bottom">
      <Button
        icon={<FontAwesomeIcon icon={isFullScreen ? faCompress : faExpand} />}
        size="large"
        aria-label={label}
        data-testid="full-screen-toggle"
        onClick={(event) => {
          // Otherwise a drum mapped to Space or Enter would press it again.
          event.currentTarget.blur();
          toggleFullScreen();
        }}
      />
    </Tooltip>
  );
}
