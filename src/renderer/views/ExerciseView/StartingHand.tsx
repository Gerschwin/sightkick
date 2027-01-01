import { Button, Divider } from 'antd';
import { Hand } from '../../../chart-parser/sticking';
import { Tooltip } from '../../components/Tooltip';

interface Props {
  hand: Hand;
  onChange: (hand: Hand) => void;
}

const HANDS: { hand: Hand; name: string }[] = [
  { hand: 'left', name: 'Left' },
  { hand: 'right', name: 'Right' },
];

export function StartingHand({ hand: chosen, onChange }: Props) {
  return (
    <>
      <Divider vertical />
      <div className="flex items-center gap-2">
        <Tooltip title="Which hand plays first. The other swaps to match.">
          <div>Start with</div>
        </Tooltip>
        {HANDS.map(({ hand, name }) => (
          <Button
            key={hand}
            size="small"
            data-testid={`starting-hand-${hand}`}
            aria-pressed={hand === chosen}
            type={hand === chosen ? 'primary' : 'default'}
            onClick={() => onChange(hand)}
          >
            {name}
          </Button>
        ))}
      </div>
    </>
  );
}
