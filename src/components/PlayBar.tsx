import { fmtClock } from '../lib/format';

export interface SpeedOption {
  value: number;
  label: string;
}

export function PlayBar({
  running,
  onToggle,
  onReset,
  speed,
  speeds,
  onSpeed,
  simTime,
}: {
  running: boolean;
  onToggle: () => void;
  onReset: () => void;
  speed: number;
  speeds: SpeedOption[];
  onSpeed: (v: number) => void;
  simTime: number;
}) {
  return (
    <div className="playbar">
      <button type="button" className="btn primary" onClick={onToggle} style={{ minWidth: 78 }}>
        {running ? 'Pause' : 'Play'}
      </button>
      <button type="button" className="btn" onClick={onReset}>
        Reset
      </button>
      <div className="clock mono">
        {fmtClock(simTime)}
        <small>elapsed</small>
      </div>
      <div className="seg" style={{ marginLeft: 'auto' }}>
        {speeds.map((s) => (
          <button
            key={s.value}
            type="button"
            className={s.value === speed ? 'on' : ''}
            onClick={() => onSpeed(s.value)}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
