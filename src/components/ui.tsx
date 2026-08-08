import type { ReactNode } from 'react';

export function Card({
  title,
  note,
  children,
  bodyClass = '',
  footer,
}: {
  title?: string;
  note?: ReactNode;
  children: ReactNode;
  bodyClass?: string;
  footer?: ReactNode;
}) {
  return (
    <section className="card">
      {title && (
        <header className="card-head">
          <span className="card-title">{title}</span>
          {note && <span className="card-note">{note}</span>}
        </header>
      )}
      <div className={`card-body ${bodyClass}`}>{children}</div>
      {footer}
    </section>
  );
}

export function Slider({
  label,
  value,
  display,
  min,
  max,
  step = 0.001,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  display: ReactNode;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  hint?: ReactNode;
}) {
  return (
    <div className="control">
      <div className="control-head">
        <span className="control-label">{label}</span>
        <span className="control-value mono">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <div className="control-hint">{hint}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label?: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  hint?: ReactNode;
}) {
  return (
    <div className="control">
      {label && (
        <div className="control-head">
          <span className="control-label">{label}</span>
        </div>
      )}
      <div className="seg">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={o.value === value ? 'on' : ''}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <div className="control-hint">{hint}</div>}
    </div>
  );
}

export function CheckLine({
  checked,
  onChange,
  color,
  name,
  meta,
  locked = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  color: string;
  name: ReactNode;
  meta?: ReactNode;
  /** Always-on reference row: shown, but not togglable. */
  locked?: boolean;
}) {
  return (
    <label className={locked ? 'checkline locked' : 'checkline'}>
      <input
        type="checkbox"
        checked={checked}
        disabled={locked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="swatch" style={{ background: color }} />
      <span className="name">{name}</span>
      {meta && <span className="meta mono">{meta}</span>}
    </label>
  );
}

export function Stats({ cols = 2, children }: { cols?: 1 | 2 | 3; children: ReactNode }) {
  return <div className={`stats cols-${cols}`}>{children}</div>;
}

export function Stat({
  label,
  value,
  note,
  color,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  color?: string;
}) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value mono" style={color ? { color } : undefined}>
        {value}
      </div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

export function Legend({ items }: { items: Array<{ color: string; label: ReactNode }> }) {
  return (
    <div className="legend">
      {items.map((it, i) => (
        <span key={i}>
          <span className="swatch" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

export function Callout({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return <div className={warn ? 'callout warn' : 'callout'}>{children}</div>;
}

export function ViewHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <header className="view-head">
      <div className="view-eyebrow">{eyebrow}</div>
      <h1 className="view-title">{title}</h1>
      <p className="view-sub">{children}</p>
    </header>
  );
}
