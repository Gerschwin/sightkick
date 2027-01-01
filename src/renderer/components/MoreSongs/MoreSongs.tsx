import { App, Button } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowUpRightFromSquare,
  faPlus,
} from '@fortawesome/free-solid-svg-icons';

const RHYTHMVERSE_URL = 'https://rhythmverse.co/songfiles/game/ch';

interface MoreSongsProps {
  search: string;
}

/** The way to RhythmVerse, whose songs can't be searched from in here. */
export function MoreSongs({ search }: MoreSongsProps) {
  const { notification } = App.useApp();
  const query = search.trim();
  const open = async () => {
    // No link of theirs opens a search, so it is left ready to paste.
    if (query) {
      try {
        await navigator.clipboard.writeText(query);
        notification.info({
          title: `Copied "${query}"`,
          description: 'Paste it into Quick Search on RhythmVerse.',
          placement: 'bottomRight',
        });
      } catch {
        // It can still be typed there.
      }
    }

    window.open(RHYTHMVERSE_URL);
  };

  return (
    <div
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 border-b border-divider text-text-faint text-[13.5px]"
      data-testid="more-songs"
    >
      <span>Can&apos;t find it here?</span>
      <Button
        size="small"
        icon={<FontAwesomeIcon icon={faArrowUpRightFromSquare} />}
        data-testid="search-rhythmverse"
        onClick={(event) => {
          event.currentTarget.blur();
          open();
        }}
      >
        Search RhythmVerse
      </Button>
      <span>
        Then add what you download with{' '}
        <FontAwesomeIcon icon={faPlus} aria-label="Add songs" /> above.
      </span>
    </div>
  );
}
