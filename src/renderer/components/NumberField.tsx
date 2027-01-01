import { InputNumber } from 'antd';

interface NumberFieldProps {
  name: string;
  testId: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

export function NumberField({
  name,
  testId,
  value,
  min,
  max,
  step,
  onChange,
}: NumberFieldProps) {
  return (
    <InputNumber
      mode="spinner"
      min={min}
      max={max}
      step={step}
      precision={0}
      aria-label={name}
      data-testid={testId}
      value={value}
      // Typing "120" shouldn't pass through 1 and 12 on the way.
      changeOnBlur
      onChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
      styles={{ input: { width: '7ch' } }}
    />
  );
}
