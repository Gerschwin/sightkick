import { useCallback, useEffect, useRef, useState } from 'react';
import { App } from 'antd';
import { Difficulty } from 'scan-chart';
import { IpcImportSongsResponse, Song, SongImportProblem } from '../../types';

const PROBLEMS: Record<SongImportProblem, string> = {
  'already-exists': 'already in your library',
  'no-drums': 'has no drum part',
  'no-song': 'no Clone Hero song in it',
  packed: 'unpack it first, then add it as a .zip',
  failed: "couldn't be read",
};
const MOST_LISTED = 5;

function describeAdded(added: Song[], difficulty: Difficulty) {
  if (added.length > 1) {
    return { title: `Added ${added.length} songs` };
  }

  const [{ name, drumDifficulties = [] }] = added;

  return {
    title: `Added "${name}"`,
    description: drumDifficulties.includes(difficulty)
      ? undefined
      : `To see it, choose ${drumDifficulties.join(' or ')} at the top.`,
  };
}

/** Adds songs that were downloaded elsewhere, from their `.zip` or `.sng`. */
export function useImportSongs(
  difficulty: Difficulty,
  onSongAdded: (song: Song) => void,
) {
  const { notification } = App.useApp();
  const [importing, setImporting] = useState(false);
  const latest = useRef({ difficulty, onSongAdded });

  useEffect(() => {
    latest.current = { difficulty, onSongAdded };
  }, [difficulty, onSongAdded]);

  useEffect(
    () =>
      window.electron.ipcRenderer.on<IpcImportSongsResponse>(
        'import-songs',
        ({ added, skipped }) => {
          setImporting(false);
          added.forEach((song) => latest.current.onSongAdded(song));

          if (added.length > 0) {
            notification.success({
              ...describeAdded(added, latest.current.difficulty),
              placement: 'bottomRight',
            });
          }

          if (skipped.length > 0) {
            notification.warning({
              title:
                skipped.length === 1
                  ? "One song wasn't added"
                  : `${skipped.length} songs weren't added`,
              description: (
                <ul className="wrap-anywhere">
                  {skipped.slice(0, MOST_LISTED).map(({ name, problem }, i) => (
                    <li key={i}>
                      {name}: {PROBLEMS[problem]}
                    </li>
                  ))}
                  {skipped.length > MOST_LISTED && (
                    <li>and {skipped.length - MOST_LISTED} more</li>
                  )}
                </ul>
              ),
              placement: 'bottomRight',
            });
          }
        },
      ),
    [notification],
  );

  const importSongs = useCallback(() => {
    setImporting(true);
    window.electron.ipcRenderer.sendMessage('import-songs');
  }, []);

  return { importing, importSongs };
}
