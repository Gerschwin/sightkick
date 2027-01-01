import { useState } from 'react';
import { AddSongButton } from '../../components/AddSongButton';
import { FullScreenButton } from '../../components/FullScreenButton';
import { MoreSongs } from '../../components/MoreSongs';
import { ProfileButton } from '../../components/ProfileButton';
import { Spin } from 'antd';
import { Outlet, useNavigate, useOutlet } from 'react-router-dom';
import { SongFilter } from '../../components/SongFilter';
import { SectionTabs } from '../../components/SectionTabs';
import { SongList } from '../../components/SongList';
import { SettingsButton } from '../../components/SettingsButton';
import { SortButton } from '../../components/SortButton';
import { SplittingQueue } from '../../components/SplittingQueue';
import { EmptySongState } from '../../components/EmptySongState';
import { useApp } from '../../context/AppContext';
import { useInput } from '../../context/InputContext';
import { StemToolsProvider } from '../../context/StemToolsContext';
import { useStemTools } from '../../hooks/useStemTools';
import { useSongList } from '../../hooks/useSongList';
import { useDownload } from '../../hooks/useDownload';
import { useImportSongs } from '../../hooks/useImportSongs';
import { useSongFilter } from '../../hooks/useSongFilter';
import {
  InputControlHandlers,
  useInputControls,
} from '../../hooks/useInputControls';
import { usePersisted } from '../../hooks/usePersisted';
import { GAME_MODES } from '../../modes';
import { GameMode } from '../../types';
import {
  nextDifficulty,
  nextSongIndex,
  sortForFocusedIndex,
  sortIndexForKey,
  toggledSortForIndex,
  wrapSortIndex,
} from './helpers';

export function SongListView() {
  const { currentPath, difficulty, setDifficulty } = useApp();
  const { controlMapping } = useInput();
  const navigate = useNavigate();
  const songOpen = useOutlet() !== null;
  const stemTools = useStemTools();
  const {
    songList,
    splittingIds,
    splitProgress,
    scanProgress,
    handleSplit,
    handleLikeChange,
    addSong,
  } = useSongList();
  const scanPercent =
    scanProgress && scanProgress.total > 0
      ? Math.round((scanProgress.current / scanProgress.total) * 100)
      : undefined;
  const {
    nameFilter,
    setNameFilter,
    libraryMode,
    setLibraryMode,
    sort,
    setSort,
    filteredSongList,
    onlineResults,
    onlineTotal,
    onlineLoading,
    loadMore,
  } = useSongFilter(songList, difficulty);
  const { downloadingIds, handleDownload } = useDownload(
    onlineResults,
    addSong,
  );
  const { importing, importSongs } = useImportSongs(difficulty, addSong);
  const [focusedSongIndex, setFocusedSongIndex] = useState<number | undefined>(
    undefined,
  );
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [focusedSortIndex, setFocusedSortIndex] = useState(0);
  const sortAvailable = libraryMode !== 'online';
  const [prevNameFilter, setPrevNameFilter] = useState(nameFilter);
  const [prevLibraryMode, setPrevLibraryMode] = useState(libraryMode);
  const [prevSort, setPrevSort] = useState(sort);
  const [prevSortAvailable, setPrevSortAvailable] = useState(sortAvailable);
  const [lastMode, setLastMode] = usePersisted<GameMode>(
    'settings.gameMode',
    'perform',
  );
  // Which way to open the focused song, while choosing that from the kit.
  const [chosenMode, setChosenMode] = useState<GameMode>();

  if (
    nameFilter !== prevNameFilter ||
    libraryMode !== prevLibraryMode ||
    sort !== prevSort
  ) {
    setPrevNameFilter(nameFilter);
    setPrevLibraryMode(libraryMode);
    setPrevSort(sort);
    setFocusedSongIndex(undefined);
    setChosenMode(undefined);
  }

  if (sortAvailable !== prevSortAvailable) {
    setPrevSortAvailable(sortAvailable);

    if (!sortAvailable) {
      setIsSortOpen(false);
    }
  }

  const moveSortFocus = (delta: number) => {
    const next = wrapSortIndex(focusedSortIndex, delta);

    setFocusedSortIndex(next);
    setSort(sortForFocusedIndex(next, sort));
  };
  const toggleFocusedSortDirection = () => {
    const next = toggledSortForIndex(focusedSortIndex, sort);

    if (next) {
      setSort(next);
    }
  };
  const openSort = () => {
    if (!sortAvailable) {
      return;
    }

    setFocusedSortIndex(sortIndexForKey(sort.key));
    setIsSortOpen(true);
  };
  const searchCurrentList = (query: string) => {
    setNameFilter(query);
  };
  const openSong = (id: string, mode: GameMode = lastMode) => {
    setLastMode(mode);
    setChosenMode(undefined);
    navigate(`/${id}?gameMode=${mode}`);
  };
  const switchMode = () =>
    setChosenMode((mode) => GAME_MODES.find((other) => other !== mode));
  const choosingControls: InputControlHandlers = {
    up: switchMode,
    down: switchMode,
    left: switchMode,
    right: switchMode,
    confirm: () => {
      const song =
        focusedSongIndex !== undefined && filteredSongList[focusedSongIndex];

      if (song) {
        openSong(song.id, chosenMode);
      }
    },
    back: () => setChosenMode(undefined),
  };

  useInputControls(
    controlMapping,
    isSortOpen
      ? {
          up: () => moveSortFocus(-1),
          down: () => moveSortFocus(1),
          confirm: toggleFocusedSortDirection,
          back: () => setIsSortOpen(false),
        }
      : chosenMode
      ? choosingControls
      : {
          up: () =>
            setFocusedSongIndex((index) =>
              nextSongIndex(index, filteredSongList.length, -1),
            ),
          down: () =>
            setFocusedSongIndex((index) =>
              nextSongIndex(index, filteredSongList.length, 1),
            ),
          confirm: () => {
            if (focusedSongIndex === undefined) {
              return;
            }

            const song = filteredSongList[focusedSongIndex];

            if (!song) {
              return;
            }

            if (libraryMode === 'local') {
              setChosenMode(lastMode);
            } else if (
              libraryMode === 'online' &&
              !songList.find(({ id }) => song.id === id)
            ) {
              handleDownload(song.id);
            }
          },
          sort: openSort,
          library: () =>
            setLibraryMode(libraryMode === 'online' ? 'local' : 'online'),
          difficulty: () => setDifficulty(nextDifficulty(difficulty)),
        },
    !songOpen,
  );

  return (
    <StemToolsProvider value={stemTools}>
      <div className="h-screen flex flex-col bg-bg">
        <div
          className="border-b border-divider p-4 z-10 flex flex-col gap-4"
          style={{ background: 'var(--gradient-header)' }}
        >
          <div className="flex max-xl:flex-wrap gap-2 items-center">
            <SectionTabs section="songs" />
            {/* On a row of its own where there isn't room to type in it. */}
            <div className="grow min-w-0 flex max-xl:order-last max-xl:basis-full">
              <SongFilter
                nameFilter={nameFilter}
                onChangeFilter={setNameFilter}
                difficulty={difficulty}
                setDifficulty={setDifficulty}
                filteredSongsCount={
                  libraryMode === 'online' && onlineTotal !== undefined
                    ? onlineTotal
                    : filteredSongList.length
                }
                libraryMode={libraryMode}
                onChangeLibraryMode={setLibraryMode}
              />
            </div>
            <div className="grow xl:hidden" />
            <SortButton
              sort={sort}
              disabled={!sortAvailable}
              onSortChange={setSort}
              isOpen={isSortOpen}
              onOpenChange={setIsSortOpen}
              focusedIndex={isSortOpen ? focusedSortIndex : undefined}
            />
            <AddSongButton
              hasFolder={currentPath !== null}
              importing={importing}
              onClick={importSongs}
            />
            <ProfileButton />
            <FullScreenButton />
            <SettingsButton page="song-list" scanPercent={scanPercent} />
          </div>
          <SplittingQueue
            splittingIds={splittingIds}
            splitProgress={splitProgress}
            songList={songList}
          />
        </div>

        <div className="relative grow overflow-hidden w-full flex">
          <div className="relative w-full max-w-250 grow overflow-hidden mx-auto bg-bg flex flex-col">
            {libraryMode === 'online' && <MoreSongs search={nameFilter} />}
            {filteredSongList.length > 0 ||
            (libraryMode === 'online' && onlineLoading) ? (
              <SongList
                songList={filteredSongList}
                scrollKey={nameFilter}
                downloadingIds={downloadingIds}
                downloadingDisabled={currentPath === null}
                difficulty={difficulty}
                onOpenSong={(id, mode) => {
                  if (libraryMode === 'local') {
                    openSong(id, mode);
                  }
                }}
                gameMode={chosenMode ?? lastMode}
                isChoosingMode={chosenMode !== undefined}
                downloadedIds={
                  libraryMode === 'online'
                    ? new Set(songList.map((s) => s.id))
                    : undefined
                }
                splittingIds={splittingIds}
                onSplit={handleSplit}
                onDownload={handleDownload}
                onLikeChange={handleLikeChange}
                onLoadMore={libraryMode === 'online' ? loadMore : undefined}
                onCharterClick={searchCurrentList}
                onArtistClick={searchCurrentList}
                focusedIndex={!isSortOpen ? focusedSongIndex : undefined}
              />
            ) : (
              <EmptySongState
                libraryMode={libraryMode}
                hasFolder={currentPath !== null}
                hasSongs={songList.length > 0}
              />
            )}
          </div>

          {libraryMode === 'online' && onlineLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/10 pointer-events-none z-10">
              <Spin size="large" />
            </div>
          )}
        </div>

        <div className="fixed inset-0 pointer-events-none z-100">
          <Outlet />
        </div>
      </div>
    </StemToolsProvider>
  );
}
