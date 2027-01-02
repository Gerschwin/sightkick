import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ALL_ELEMENTS } from '../../constants';
import { elementIcon } from '../../helpers';
import {
  describeOffset,
  MIN_HITS_FOR_VERDICT,
  TimingResult,
} from '../../services/timing-feedback';

interface Props {
  timing: TimingResult;
  isCalibrated: boolean;
}

export function TimingResultSummary({ timing, isCalibrated }: Props) {
  const drums = [...ALL_ELEMENTS.values()].flatMap((drum) => {
    const result = timing.elements.find(
      ({ element, hits }) =>
        element === drum.value && hits >= MIN_HITS_FOR_VERDICT,
    );

    return result ? [{ drum, offsetMs: result.offsetMs }] : [];
  });

  return (
    <div
      data-testid="timing-result"
      className="flex flex-col gap-3 items-center w-full pt-5 border-0 border-t border-solid border-white/10"
    >
      <div className="text-text-muted text-[18px]">
        {Math.round(timing.score * 100)}% timing
      </div>

      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-text-muted">
        {drums.map(({ drum, offsetMs }) => (
          <div
            key={drum.value}
            data-testid={`timing-result-${drum.value}`}
            className="flex items-center gap-1.5 whitespace-nowrap"
          >
            <FontAwesomeIcon icon={elementIcon(drum.type)} color={drum.color} />
            <span>{drum.displayName}</span>
            <span className="text-text-body">
              {describeOffset(offsetMs, ' ms')}
            </span>
          </div>
        ))}
      </div>

      {!isCalibrated && (
        <div className="text-text-dim text-[13px]">
          Not calibrated, so this may read late. Calibrate in practice, from the
          settings menu.
        </div>
      )}
    </div>
  );
}
