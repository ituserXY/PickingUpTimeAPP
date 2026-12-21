import { Check } from 'lucide-react';
import { COLOR_PALETTE } from '../lib/constants';

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  colors?: { name: string; value: string }[];
}

export function ColorPicker({ value, onChange, colors = COLOR_PALETTE }: ColorPickerProps) {
  return (
    <div className="color-picker">
      {colors.map((c) => (
        <button
          key={c.value}
          type="button"
          className={`color-dot ${value.toLowerCase() === c.value.toLowerCase() ? 'active' : ''}`}
          style={{ background: c.value, color: c.value }}
          onClick={() => onChange(c.value)}
          title={c.name}
          aria-label={c.name}
        >
          {value.toLowerCase() === c.value.toLowerCase() && <Check size={13} strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}
