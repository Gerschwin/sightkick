import {
  GRID_COUNT_HEIGHT,
  GRID_ROW_HEIGHT,
  gridRows,
} from '../../../chart-parser/grid';
import { STRENGTH_ROW_HEIGHT } from '../../../chart-parser/constants';
import { RenderData } from '../../../chart-parser/types';
import { KIT_ELEMENTS } from '../../constants';
import { InputElement } from '../../../types';

interface GridLabelsProps {
  renderData: RenderData[];
  enableColors: boolean;
}

/** Names the rows of the grid, which slides away behind them. */
export function GridLabels({ renderData, enableColors }: GridLabelsProps) {
  const rows = gridRows(renderData.map(({ measure }) => measure));

  return (
    <div
      data-testid="grid-labels"
      className="absolute top-0 left-0 z-2 pl-4 pr-8 font-ui text-[13px] pointer-events-none"
      style={{
        background:
          'linear-gradient(to right, var(--color-surface) 75%, transparent)',
        paddingTop: renderData[0]?.counts ? GRID_COUNT_HEIGHT : 0,
        paddingBottom: renderData[0]?.strengthRow ? STRENGTH_ROW_HEIGHT : 0,
      }}
    >
      {rows.map((row) => {
        const drum = KIT_ELEMENTS.get(row as InputElement);

        return (
          <div
            key={row}
            className="flex items-center"
            style={{
              height: GRID_ROW_HEIGHT,
              color: enableColors ? drum?.color : 'var(--color-text-body)',
            }}
          >
            {drum?.displayName}
          </div>
        );
      })}
    </div>
  );
}
