import type { ReactNode } from 'react';

export function Chips<T>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          className={`chip${o.value === value ? ' active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function Check({ checked, round, onClick }: { checked: boolean; round?: boolean; onClick?: () => void }) {
  return (
    <span
      role="checkbox"
      aria-checked={checked}
      className={`check${checked ? ' on' : ''}${round ? ' round' : ''}`}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      {checked ? '✓' : ''}
    </span>
  );
}
