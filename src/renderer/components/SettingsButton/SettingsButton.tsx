import { ReactNode, memo, useEffect, useState } from 'react';
import { Button, Popover } from 'antd';
import { useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCog } from '@fortawesome/free-solid-svg-icons';
import { popoverOpenChange, popoverStyles } from '../../overlayStyles';
import { InputConfig, useInputConfig } from '../InputConfig';
import { SongListSettings } from './SongListSettings';
import { SongViewSettings } from './SongViewSettings';
import { TimingFeedback } from '../../services/timing-feedback';
import { GameMode } from '../../types';

// The menu scrolls by itself. If it were taller than the window, the whole app
// would get a scrollbar and shift as the menu opens.
const menuStyles = {
  ...popoverStyles,
  container: {
    ...popoverStyles.container,
    maxHeight: 'calc(100vh - 96px)',
    overflowY: 'auto' as const,
  },
};

interface Props {
  volumeSliders?: ReactNode[];
  clickControls?: ReactNode;
  /** Whether there is a switch for it, as only exercises show it. */
  hasHitStrength?: boolean;
  masterVolumeControl?: ReactNode;
  page: 'song-list' | 'song-view';
  gameMode?: GameMode;
  maxZoom?: number;
  timing?: TimingFeedback;
  scanPercent?: number;
  onExportPdf?: () => void;
  isExporting?: boolean;
}

export const SettingsButton = memo(function Settings({
  volumeSliders,
  clickControls,
  hasHitStrength,
  masterVolumeControl,
  page,
  scanPercent,
  gameMode,
  maxZoom,
  timing,
  onExportPdf,
  isExporting,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputConfigOpen, setInputConfigOpen] = useState(false);
  const inputConfig = useInputConfig(inputConfigOpen);
  const currentInputName = inputConfig.selectedDeviceName;
  const { pathname } = useLocation();

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  const openInput = () => setInputConfigOpen(true);

  return (
    <>
      <InputConfig
        isOpen={inputConfigOpen}
        onClose={() => setInputConfigOpen(false)}
        {...inputConfig}
      />

      <Popover
        open={isOpen}
        onOpenChange={popoverOpenChange(setIsOpen)}
        trigger="click"
        placement="bottomRight"
        styles={menuStyles}
        content={
          <div className="min-w-90 flex flex-col gap-3">
            {page === 'song-list' ? (
              <SongListSettings
                scanPercent={scanPercent}
                onSetupInput={openInput}
                currentInputName={currentInputName}
              />
            ) : (
              <SongViewSettings
                onExportPdf={onExportPdf}
                isExporting={isExporting}
                gameMode={gameMode}
                maxZoom={maxZoom}
                timing={timing}
                masterVolumeControl={masterVolumeControl}
                volumeSliders={volumeSliders}
                clickControls={clickControls}
                hasHitStrength={hasHitStrength}
              />
            )}
          </div>
        }
      >
        <Button
          icon={<FontAwesomeIcon icon={faCog} />}
          size="large"
          data-testid="settings-trigger"
        />
      </Popover>
    </>
  );
});
