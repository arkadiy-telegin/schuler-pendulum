import { useEffect, useRef, useState } from 'react';
import { G0, R_EARTH, SCHULER_OMEGA, SCHULER_PERIOD } from './lib/constants';
import { fmtDuration, fmtLength, fmtNumber } from './lib/format';
import { PendulumLab } from './views/PendulumLab';
import { CenterBob } from './views/CenterBob';
import { Sensitivity } from './views/Sensitivity';
import { InsLoop } from './views/InsLoop';
import { EightyFour } from './views/EightyFour';
import { Derivation } from './views/Derivation';

const VIEWS = [
  {
    id: 'lab',
    label: 'Pendulum on a round Earth',
    desc: 'See the effect happen',
    Component: PendulumLab,
  },
  {
    id: 'centre',
    label: 'Why the length is R',
    desc: 'The bob sits at the centre',
    Component: CenterBob,
  },
  {
    id: 'null',
    label: 'The null, measured',
    desc: 'Sensitivity against length',
    Component: Sensitivity,
  },
  {
    id: 'ins',
    label: 'Inside a real navigator',
    desc: 'Bounded against runaway error',
    Component: InsLoop,
  },
  {
    id: '84',
    label: '84.4 minutes everywhere',
    desc: 'Orbit, tunnel, pendulum',
    Component: EightyFour,
  },
  {
    id: 'math',
    label: 'The derivation',
    desc: 'Every step, no gaps',
    Component: Derivation,
  },
] as const;

type ViewId = (typeof VIEWS)[number]['id'];

function idFromHash(): ViewId | null {
  const raw = window.location.hash.replace(/^#\/?/, '');
  return VIEWS.some((v) => v.id === raw) ? (raw as ViewId) : null;
}

export default function App() {
  const [active, setActive] = useState<ViewId>(() => idFromHash() ?? 'lab');
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    if (idFromHash() !== active) window.location.hash = active;
  }, [active]);

  // Keeps the back button and hand-typed URLs working.
  useEffect(() => {
    const onHash = () => {
      const id = idFromHash();
      if (id) setActive(id);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const View = VIEWS.find((v) => v.id === active)!.Component;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <svg className="brand-mark" width="30" height="30" viewBox="0 0 30 30" fill="none">
            <circle cx="15" cy="15" r="11.5" stroke="#2b5c96" strokeWidth="1.4" />
            <circle cx="15" cy="15" r="11.5" fill="#12325e" fillOpacity="0.5" />
            <line x1="15" y1="3.5" x2="15" y2="15" stroke="#3ee0b0" strokeWidth="1.6" />
            <circle cx="15" cy="15" r="2.6" fill="#3ee0b0" />
            <circle cx="15" cy="3.5" r="1.9" fill="#e3eaf9" />
          </svg>
          <div>
            <div className="brand-title">Schuler Pendulum</div>
            <div className="brand-sub">First principles</div>
          </div>
        </div>

        <nav className="nav">
          {VIEWS.map((v, i) => (
            <button
              key={v.id}
              type="button"
              className={`nav-item ${v.id === active ? 'active' : ''}`}
              onClick={() => setActive(v.id)}
            >
              <span className="nav-index mono">{i + 1}</span>
              <span>
                <span className="nav-label">{v.label}</span>
                <span className="nav-desc" style={{ display: 'block' }}>
                  {v.desc}
                </span>
              </span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot mono">
          <div className="row">
            <span>R</span>
            <b>{fmtLength(R_EARTH, 4)}</b>
          </div>
          <div className="row">
            <span>g</span>
            <b>{fmtNumber(G0, 6)} m/s&sup2;</b>
          </div>
          <div className="row">
            <span>&omega;&#8339; = &radic;(g/R)</span>
            <b>{SCHULER_OMEGA.toExponential(4)} /s</b>
          </div>
          <div className="row">
            <span>T&#8339; = 2&pi;/&omega;&#8339;</span>
            <b style={{ color: 'var(--schuler)' }}>{fmtDuration(SCHULER_PERIOD, 4)}</b>
          </div>
        </div>
      </aside>

      <main className="main" ref={mainRef}>
        <View />
      </main>
    </div>
  );
}
