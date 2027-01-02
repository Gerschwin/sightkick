import { useMemo } from 'react';
import { Divider } from 'antd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { cn } from '../../cn';
import { Measure } from '../../../chart-parser/types';
import { KIT_ELEMENTS } from '../../constants';
import { elementIcon } from '../../helpers';
import { faCircle, faGreaterThan } from '@fortawesome/free-solid-svg-icons';
import themedark from '../../theme';
import { EXTRA_SYMBOLS } from './extraSymbols';

interface ReferenceProps {
  className?: string;
  /** Adds the less usual symbols that are in this music. */
  measures?: Measure[];
}

export function Reference({ className, measures }: ReferenceProps) {
  const extras = useMemo(() => {
    const notes = (measures ?? []).flatMap((measure) => measure.notes);

    return EXTRA_SYMBOLS.filter(({ isIn }) => notes.some(isIn));
  }, [measures]);

  return (
    <div
      data-testid="reference-legend"
      className={cn(
        'bg-paper-light px-2 py-1 rounded-xl border border-ink/13 text-ink shadow-paper-strong flex flex-wrap justify-center items-center w-max max-w-[min(1160px,96vw)]',
        className,
      )}
    >
      {[...KIT_ELEMENTS.values()].map((element, index) => {
        return (
          <div key={element.value} className="flex items-center">
            {index > 0 && <Divider vertical className="bg-ink/13" />}
            <div className="px-2 py-0.2 flex items-center gap-2 text-nowrap">
              <FontAwesomeIcon
                icon={elementIcon(element.type)}
                color={element.color}
                size="lg"
              />
              <div className="font-ui font-semibold">{element.displayName}</div>
            </div>
          </div>
        );
      })}
      <div className="flex items-center">
        <Divider vertical className="bg-ink/13" />
        <div className="px-2 py-0.2 flex items-center gap-2 text-nowrap">
          <FontAwesomeIcon
            icon={faGreaterThan}
            color={themedark.color.ink}
            size="lg"
          />
          <div className="font-ui font-semibold">Hit hard</div>
        </div>
      </div>

      <div className="flex items-center">
        <Divider vertical className="bg-ink/13" />
        <div className="px-2 py-0.2 flex items-center gap-2 text-nowrap">
          <div className="font-display flex items-center">
            <div className="text-xl mt-0.75">(</div>
            <FontAwesomeIcon icon={faCircle} color={themedark.color.ink} />
            <div className="text-xl mt-0.75">)</div>
          </div>
          <div className="font-ui font-semibold">Hit softly</div>
        </div>
      </div>
      {extras.length > 0 && (
        <div className="basis-full flex flex-wrap justify-center gap-x-4">
          {extras.map(({ label, color, shape }) => (
            <div
              key={label}
              className="px-2 py-0.2 flex items-center gap-2 text-nowrap"
            >
              <svg
                viewBox="0 0 16 16"
                className="size-4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                style={{ color }}
              >
                {shape}
              </svg>
              <div className="font-ui font-semibold">{label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
