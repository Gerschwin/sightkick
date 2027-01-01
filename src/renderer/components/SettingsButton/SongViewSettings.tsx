import { ReactNode } from 'react';
import {
  Button,
  Collapse,
  ColorPicker,
  Divider,
  InputNumber,
  Switch,
} from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilePdf, faInfoCircle } from '@fortawesome/free-solid-svg-icons';
import {
  GameMode,
  PLAYHEAD_POSITIONS,
  PLAYHEAD_STYLES,
  isScrollingLayout,
  SHEET_LAYOUTS,
} from '../../types';
import { useSongViewSettings } from '../../context/SongViewSettingsContext';
import {
  DEFAULT_NOTE_COLORS,
  NOTE_COLOR_CONTROLS,
  useNoteColors,
} from '../../context/NoteColorsContext';
import { MAX_ZOOM_SETTING } from '../../hooks/useFitZoom';
import { popoverStyles } from '../../overlayStyles';
import { TimingFeedback } from '../../services/timing-feedback';
import { CalibrationSettings } from './CalibrationSettings';
import { SettingLabel } from './SettingLabel';
import { Tooltip } from '../Tooltip';
import { SupportButton } from '../SupportButton/SupportButton';
import { useApp } from '../../context/AppContext';
import themedark from '../../theme';
import { DISCORD_URL } from './constants';
import { faDiscord } from '@fortawesome/free-brands-svg-icons';

interface Props {
  onExportPdf?: () => void;
  isExporting?: boolean;
  gameMode?: GameMode;
  maxZoom?: number;
  timing?: TimingFeedback;
  volumeSliders?: ReactNode[];
  clickControls?: ReactNode;
  hasHitStrength?: boolean;
  masterVolumeControl?: ReactNode;
}

export function SongViewSettings({
  onExportPdf,
  isExporting,
  volumeSliders,
  gameMode,
  maxZoom = MAX_ZOOM_SETTING,
  timing,
  clickControls,
  hasHitStrength,
  masterVolumeControl,
}: Props) {
  const {
    sheetLayout,
    setSheetLayout,
    playheadPosition,
    setPlayheadPosition,
    playheadStyle,
    setPlayheadStyle,
    enableColors,
    setEnableColors,
    showBarNumbers,
    setShowBarNumbers,
    showTempo,
    setShowTempo,
    showCounts,
    setShowCounts,
    showTiming,
    setShowTiming,
    showHitStrength,
    setShowHitStrength,
    showDrumKit,
    setShowDrumKit,
    showReference,
    setShowReference,
    countIn,
    setCountIn,
    zoom,
    setZoom,
    stemDirection,
    setStemDirection,
    autoPlayPerform,
    setAutoPlayPerform,
    showLiveScore,
    setShowLiveScore,
  } = useSongViewSettings();
  const { noteColors, setNoteColor, resetNoteColors } = useNoteColors();
  const { isDev } = useApp();
  const isDefaultNoteColors = NOTE_COLOR_CONTROLS.every(
    ({ key }) =>
      noteColors[key].toLowerCase() === DEFAULT_NOTE_COLORS[key].toLowerCase(),
  );

  return (
    <>
      {onExportPdf && (
        <Tooltip
          title="Save the sheet music as a PDF you can print or share"
          placement="bottom"
        >
          <Button
            data-testid="export-pdf"
            icon={<FontAwesomeIcon icon={faFilePdf} />}
            loading={isExporting}
            onClick={onExportPdf}
          >
            Export PDF
          </Button>
        </Tooltip>
      )}

      <Divider />

      <div className="flex flex-col gap-3">
        <SettingLabel
          label="Sheet layout"
          tooltip="Read it like a page, or as one long staff that scrolls past a playhead that stays put. Grid scrolls too, with a row for each drum and the hand that plays it: R, L, or K for the kick."
        />

        <div className="flex gap-2">
          {SHEET_LAYOUTS.map((layout) => (
            <Button
              key={layout}
              data-testid={`layout-${layout}`}
              className="grow"
              type={sheetLayout === layout ? 'primary' : 'default'}
              onClick={() => setSheetLayout(layout)}
            >
              {layout}
            </Button>
          ))}
        </div>
      </div>

      {isScrollingLayout(sheetLayout) && (
        <div className="flex flex-col gap-3">
          <SettingLabel
            label="Playhead position"
            tooltip="Left shows more of what's coming. Middle shows as much of what you just played."
          />

          <div className="flex gap-2">
            {PLAYHEAD_POSITIONS.map((position) => (
              <Button
                key={position}
                data-testid={`playhead-position-${position}`}
                className="grow"
                type={playheadPosition === position ? 'primary' : 'default'}
                onClick={() => setPlayheadPosition(position)}
              >
                {position}
              </Button>
            ))}
          </div>
        </div>
      )}

      <CalibrationSettings timing={timing} />

      <Divider />

      {gameMode !== 'practice' && (
        <>
          <div className="flex flex-col gap-3">
            <SettingLabel
              label="Playhead style"
              tooltip="How you follow along: a cursor that glides through the notes, or just the current bar lit up."
            />

            <div className="flex gap-2">
              {PLAYHEAD_STYLES.map((s) => (
                <Button
                  key={s}
                  data-testid={`playhead-${s}`}
                  className="grow"
                  type={playheadStyle === s ? 'primary' : 'default'}
                  onClick={() => setPlayheadStyle(s)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>

          <Divider />
        </>
      )}

      {enableColors && (
        <Collapse
          size="small"
          items={[
            {
              key: 'colors',
              label: <span data-testid="colors-dropdown">Colors</span>,
              children: (
                <div className="flex flex-col gap-2" data-testid="note-colors">
                  {NOTE_COLOR_CONTROLS.map(({ key, label }) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3"
                      data-testid={`note-color-${key}`}
                    >
                      <div className="text-sm text-text-muted whitespace-nowrap">
                        {label}
                      </div>

                      <ColorPicker
                        size="small"
                        value={noteColors[key]}
                        onChange={(color) =>
                          setNoteColor(key, color.toHexString())
                        }
                        styles={{
                          popupOverlayInner: popoverStyles.container,
                        }}
                      />
                    </div>
                  ))}

                  <Button
                    size="small"
                    data-testid="reset-note-colors"
                    disabled={isDefaultNoteColors}
                    onClick={resetNoteColors}
                  >
                    Reset to defaults
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Collapse
        size="small"
        items={[
          {
            key: '1',
            label: <span data-testid="more-settings">More settings</span>,
            children: (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Enable colors"
                    tooltip="Color-code each drum so you can tell them apart at a glance."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-colors"
                    checked={enableColors}
                    onChange={setEnableColors}
                  />
                </div>

                {isDev && (
                  <>
                    <Divider />
                    <div className="flex items-center justify-between gap-3">
                      <SettingLabel
                        label="Show bar numbers"
                        tooltip="Slap a number on every bar so you can find your spot fast."
                      />
                      <Switch
                        size="small"
                        data-testid="setting-bar-numbers"
                        checked={showBarNumbers}
                        onChange={setShowBarNumbers}
                      />
                    </div>
                  </>
                )}

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Show tempo"
                    tooltip="Write the BPM into the sheet wherever the tempo changes."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-tempo"
                    checked={showTempo}
                    onChange={setShowTempo}
                  />
                </div>

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Show counts"
                    tooltip="Write the count (1 e & a) under the notes so you can say it as you play."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-counts"
                    aria-label="Show counts"
                    checked={showCounts}
                    onChange={setShowCounts}
                  />
                </div>

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Show timing"
                    tooltip="A dial in practice that shows whether you are rushing, dragging or on time, and a timing score after you perform."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-timing"
                    aria-label="Show timing"
                    checked={showTiming}
                    onChange={setShowTiming}
                  />
                </div>

                {gameMode !== 'practice' && (
                  <>
                    <Divider />

                    <div className="flex items-center justify-between gap-3">
                      <SettingLabel
                        label="Show live score"
                        tooltip="The stars you have earned so far and your accuracy, at the top while you perform. Changes once a bar."
                      />
                      <Switch
                        size="small"
                        data-testid="setting-live-score"
                        aria-label="Show live score"
                        checked={showLiveScore}
                        onChange={setShowLiveScore}
                      />
                    </div>
                  </>
                )}

                {hasHitStrength && (
                  <>
                    <Divider />

                    <div className="flex items-center justify-between gap-3">
                      <SettingLabel
                        label="Show hit strength"
                        tooltip="A bar under each note that is taller the harder you hit it. Accents have to reach the solid line, and ghost notes stay under the dotted one. A hollow bar didn't. When you stop, it says how even your hands were."
                      />
                      <Switch
                        size="small"
                        data-testid="setting-hit-strength"
                        aria-label="Show hit strength"
                        checked={showHitStrength}
                        onChange={setShowHitStrength}
                      />
                    </div>
                  </>
                )}

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Show drum kit"
                    tooltip="A kit in practice that plays along with sticks for each hand, and rings the drums you hit. Shows in the Scrolling and Grid layouts, as a page needs the room, and not for rudiments that stay on the snare."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-drum-kit"
                    aria-label="Show drum kit"
                    checked={showDrumKit}
                    disabled={!isScrollingLayout(sheetLayout)}
                    onChange={setShowDrumKit}
                  />
                </div>

                <Divider />

                {enableColors && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <SettingLabel
                        label="Show reference"
                        tooltip="Pop a little cheat sheet at the bottom showing which color is which drum. Hidden while the drum kit is showing, since that names them too."
                      />
                      <Switch
                        size="small"
                        data-testid="setting-reference"
                        checked={showReference}
                        onChange={setShowReference}
                      />
                    </div>

                    <Divider />
                  </>
                )}

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Count-in"
                    tooltip="A few clicks before the song starts so you're not caught off guard."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-count-in"
                    checked={countIn}
                    onChange={setCountIn}
                  />
                </div>

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Auto-play when performing"
                    tooltip="Start playing automatically when you open a song while performing."
                  />
                  <Switch
                    size="small"
                    data-testid="setting-auto-play-perform"
                    aria-label="Auto-play when performing"
                    checked={autoPlayPerform}
                    onChange={setAutoPlayPerform}
                  />
                </div>

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Zoom"
                    tooltip="Sheet music zoom, kept separately for each layout. On the scrolling staff and grid, which share theirs, 1 suits the window. Bigger can look less smooth, and it stops where things would go off the screen."
                  />
                  <InputNumber
                    mode="spinner"
                    size="small"
                    aria-label="Zoom"
                    min={0.5}
                    max={maxZoom}
                    step={0.1}
                    value={Math.min(zoom, maxZoom)}
                    onChange={(newValue) => {
                      if (newValue === null) {
                        return;
                      }

                      setZoom(newValue);
                    }}
                    styles={{
                      input: {
                        width: '5ch',
                      },
                    }}
                  />
                </div>

                <Divider />

                <div className="flex items-center justify-between gap-3">
                  <SettingLabel
                    label="Stem direction"
                    tooltip="Where note stems point"
                  />

                  <div className="flex items-center gap-1">
                    <Button
                      data-testid="stem-direction-up"
                      type={stemDirection === 1 ? 'primary' : 'default'}
                      onClick={() => setStemDirection(1)}
                    >
                      Up
                    </Button>

                    <Button
                      data-testid="stem-direction-down"
                      type={stemDirection === -1 ? 'primary' : 'default'}
                      onClick={() => setStemDirection(-1)}
                    >
                      Down
                    </Button>
                  </div>
                </div>
              </div>
            ),
          },
        ]}
      />

      {volumeSliders ? (
        <>
          <div className="flex items-center gap-3">
            <div
              className="grow h-px"
              style={{ background: 'var(--gradient-accent-fade-reverse)' }}
            />
            <div className="flex items-center gap-2">
              <div className="text-accent-text uppercase font-semibold text-[13px]">
                Mixer
              </div>

              <Tooltip
                title="Set how loud each track is. Mute the drums and play them yourself."
                placement="bottom"
              >
                <FontAwesomeIcon
                  icon={faInfoCircle}
                  color={themedark.color.accentText}
                />
              </Tooltip>
            </div>
            <div
              className="grow h-px"
              style={{ background: 'var(--gradient-accent-fade)' }}
            />
          </div>
          <div className="grid grid-cols-[max-content_1fr_max-content_max-content] items-center gap-x-2 gap-y-1">
            {masterVolumeControl}

            {volumeSliders}
          </div>
        </>
      ) : null}

      {clickControls}

      <Divider />

      <Tooltip title="Join the community" placement="bottom">
        <Button
          icon={<FontAwesomeIcon icon={faDiscord} />}
          onClick={() => window.open(DISCORD_URL)}
        >
          Discord
        </Button>
      </Tooltip>

      <SupportButton />
    </>
  );
}
