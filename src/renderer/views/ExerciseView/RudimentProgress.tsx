import { App, Button } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faCheck } from '@fortawesome/free-solid-svg-icons';
import { useNavigate } from 'react-router-dom';
import { Exercise, rudimentAfter } from '../../../exercises';
import { MasteryMeter } from '../../components/MasteryMeter';
import {
  LOOPS_TO_MASTER,
  MASTERY_ACCURACY,
  useMastery,
} from '../../hooks/useMastery';
import { Engine } from '../../services/engine';

interface Props {
  rudiment: Exercise;
  isCompleted: boolean;
  onComplete: () => void;
  engine: Engine | undefined;
  /** Whether the whole of it is looping, rather than some of its bars. */
  isWhole: boolean;
}

/** How close a rudiment is to opening the next one, and the way there. */
export function RudimentProgress({
  rudiment,
  isCompleted,
  onComplete,
  engine,
  isWhole,
}: Props) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const next = rudimentAfter(rudiment.id);
  const complete = () => {
    if (isCompleted) {
      return;
    }

    onComplete();
    message.success(
      next
        ? `Completed! ${next.name} is unlocked`
        : 'Completed! That was the last of them',
    );
  };
  const { lastAccuracy, streak } = useMastery(engine, complete, {
    isCounting: isWhole,
    forgivesExtraHits: rudiment.hasBounces,
  });

  return (
    <div className="ml-auto flex items-center gap-2">
      <MasteryMeter
        lastAccuracy={lastAccuracy}
        streak={streak}
        isDone={isCompleted}
        explanation={`Play ${LOOPS_TO_MASTER} loops in a row at ${
          rudiment.bpm
        } BPM or faster, each with ${MASTERY_ACCURACY * 100}% or more${
          next ? `, to unlock ${next.name}` : ''
        }.${
          rudiment.hasBounces ? '' : ' Extra hits count against you.'
        } Your kit can't tell which hand you use, so watch the letters.`}
      />
      {!isCompleted && (
        <Button
          data-testid="complete-rudiment"
          icon={<FontAwesomeIcon icon={faCheck} />}
          onClick={(event) => {
            // Otherwise a drum mapped to Space or Enter would press it again.
            event.currentTarget.blur();
            complete();
          }}
        >
          Mark as completed
        </Button>
      )}
      {isCompleted && next && (
        <Button
          type="primary"
          data-testid="next-rudiment"
          icon={<FontAwesomeIcon icon={faArrowRight} />}
          iconPlacement="end"
          onClick={() => navigate(`/exercises/${next.id}`)}
        >
          Next: {next.name}
        </Button>
      )}
    </div>
  );
}
