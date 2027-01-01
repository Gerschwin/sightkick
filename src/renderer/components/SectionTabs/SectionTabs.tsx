import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';

export type Section = 'songs' | 'exercises';

const SECTIONS: { value: Section; label: string; path: string }[] = [
  { value: 'songs', label: 'Songs', path: '/' },
  { value: 'exercises', label: 'Practice', path: '/exercises' },
];

/** Switches between playing songs and practising exercises. */
export function SectionTabs({ section }: { section: Section }) {
  const navigate = useNavigate();

  return (
    <div role="tablist" aria-label="Sections" className="flex gap-2">
      {SECTIONS.map(({ value, label, path }) => (
        <Button
          key={value}
          size="large"
          type={value === section ? 'primary' : 'default'}
          role="tab"
          aria-selected={value === section}
          data-testid={`section-${value}`}
          onClick={() => navigate(path)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
