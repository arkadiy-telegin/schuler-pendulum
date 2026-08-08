import { useEffect, useMemo, useRef, useState } from 'react';
import { Plot, type PlotHandle } from '../components/Plot';
import { PlayBar } from '../components/PlayBar';
import { Eq, M } from '../components/MathTex';
import {
  Callout,
  Card,
  CheckLine,
  Legend,
  Segmented,
  Slider,
  Stat,
  Stats,
  ViewHead,
} from '../components/ui';
import { ARCMIN, DEG, G0, R_EARTH, SCHULER_PERIOD } from '../lib/constants';
import {
  DRIVE_BLURBS,
  DRIVE_LABELS,
  DRIVE_SHORT,
  DEFAULT_DRIVE,
  type DriveConfig,
  type DriveKind,
} from '../lib/drive';
import { fmtAngle, fmtDuration, fmtLength, fmtNumber, fmtSpeed } from '../lib/format';
import { COLORS, dot, labelAt, paintEarth } from '../lib/palette';
import {
  accelSensitivity,
  naturalPeriod,
  PendulumWorld,
  steadyTilt,
  type PendulumSpec,
} from '../lib/pendulum';
import { clamp, displayLengthRatio, isCompressed, logSlider, logSliderInverse } from '../lib/scale';
import { Series } from '../lib/series';
import { prepareCanvas, useAnimationFrame } from '../lib/useAnimationFrame';

const LEN_MIN = 0.05;
const LEN_MAX = 4 * R_EARTH;

const SPEEDS = [
  { value: 1, label: '1\u00d7' },
  { value: 20, label: '20\u00d7' },
  { value: 100, label: '100\u00d7' },
  { value: 400, label: '400\u00d7' },
  { value: 1500, label: '1500\u00d7' },
];

const WINDOWS = [
  { value: '120', label: '2 min' },
  { value: '900', label: '15 min' },
  { value: '3600', label: '1 h' },
  { value: '14400', label: '4 h' },
];

interface Snapshot {
  t: number;
  speed: number;
  accel: number;
  ground: number;
  thetas: number[];
}

export function PendulumLab() {
  const [customRatio, setCustomRatio] = useState(1.6);
  const [damping, setDamping] = useState(0.04);
  const [on, setOn] = useState<[boolean, boolean, boolean]>([true, true, true]);
  const [drive, setDrive] = useState<DriveConfig>(DEFAULT_DRIVE);
  const [speed, setSpeed] = useState(400);
  const [running, setRunning] = useState(true);
  const [plotWindow, setPlotWindow] = useState(3600);
  const [angleGain, setAngleGain] = useState(1);
  const [trueScale, setTrueScale] = useState(false);
  const [snap, setSnap] = useState<Snapshot>({
    t: 0,
    speed: 0,
    accel: 0,
    ground: 0,
    thetas: [0, 0, 0],
  });

  const specs = useMemo<PendulumSpec[]>(
    () => [
      {
        id: 'lab',
        label: 'Lab pendulum \u2014 1 m',
        color: COLORS.short,
        length: 1,
        damping,
        enabled: on[0],
      },
      {
        id: 'schuler',
        label: 'Schuler \u2014 l = R',
        color: COLORS.schuler,
        length: R_EARTH,
        damping,
        enabled: on[1],
      },
      {
        id: 'custom',
        label: `Tunable \u2014 l = ${fmtNumber(customRatio, 3)} R`,
        color: COLORS.long,
        length: customRatio * R_EARTH,
        damping,
        enabled: on[2],
      },
    ],
    [customRatio, damping, on],
  );

  const worldRef = useRef<PendulumWorld | null>(null);
  if (!worldRef.current) worldRef.current = new PendulumWorld(specs, drive);

  const seriesRef = useRef({
    theta: [new Series(8000), new Series(8000), new Series(8000)],
    accel: new Series(8000),
    schulerZoom: new Series(8000),
  });

  const globeRef = useRef<HTMLCanvasElement>(null);
  const gaugeRef = useRef<HTMLCanvasElement>(null);
  const tiltPlot = useRef<PlotHandle>(null);
  const zoomPlot = useRef<PlotHandle>(null);
  const accelPlot = useRef<PlotHandle>(null);
  const snapAcc = useRef(0);

  useEffect(() => {
    worldRef.current?.updateSpecs(specs);
  }, [specs]);

  useEffect(() => {
    worldRef.current?.updateDrive(drive);
  }, [drive]);

  const reset = () => {
    worldRef.current?.reset();
    const s = seriesRef.current;
    s.theta.forEach((x) => x.clear());
    s.accel.clear();
    s.schulerZoom.clear();
  };

  // A new manoeuvre type starts from a clean slate; amplitude tweaks do not.
  useEffect(reset, [drive.kind]);

  useAnimationFrame((dtWall) => {
    const world = worldRef.current!;
    const s = seriesRef.current;
    if (running) {
      world.advance(dtWall * speed);
      for (let i = 0; i < 3; i++) {
        if (specs[i].enabled) s.theta[i].push(world.t, world.thetaMin[i], world.thetaMax[i]);
      }
      if (specs[1].enabled) s.schulerZoom.push(world.t, world.thetaMin[1], world.thetaMax[1]);
      s.accel.push(world.t, world.accel);
    }

    if (globeRef.current) {
      drawGlobe(globeRef.current, world, specs, angleGain, trueScale);
    }
    if (gaugeRef.current) {
      drawGauge(gaugeRef.current, world, specs);
    }
    tiltPlot.current?.draw(world.t);
    zoomPlot.current?.draw(world.t);
    accelPlot.current?.draw(world.t);

    snapAcc.current += dtWall;
    if (snapAcc.current > 0.09) {
      snapAcc.current = 0;
      setSnap({
        t: world.t,
        speed: world.speed,
        accel: world.accel,
        ground: world.groundTrack,
        thetas: [world.theta(0), world.theta(1), world.theta(2)],
      });
    }
  });

  const anyCompressed = !trueScale && specs.some((s) => s.enabled && isCompressed(s.length / R_EARTH));

  return (
    <>
      <ViewHead eyebrow="Module 1" title="A pendulum riding on a round Earth">
        Three pendulums hang from the same vehicle as it accelerates along the surface. They differ
        only in length. Watch which ones get thrown off the local vertical &mdash; and which one
        simply does not care.
      </ViewHead>

      <div className="grid two">
        <div className="stack">
          <Card
            title="Earth-centred view"
            note={
              <>
                pivot travels {fmtLength(snap.ground)} &middot; {fmtSpeed(snap.speed)}
              </>
            }
            bodyClass="flush"
            footer={
              <Legend
                items={specs
                  .filter((s) => s.enabled)
                  .map((s) => ({ color: s.color, label: s.label }))}
              />
            }
          >
            <div style={{ display: 'flex' }}>
              <div className="canvas-wrap" style={{ flex: 1, minWidth: 0 }}>
                <canvas ref={globeRef} style={{ height: 430 }} />
                {anyCompressed && (
                  <div className="canvas-badge">
                    rods under 0.25 R drawn on a compressed radial scale
                  </div>
                )}
                {angleGain > 1 && (
                  <div className="canvas-badge right">
                    tilt drawn {angleGain}
                    {'\u00d7'} exaggerated
                  </div>
                )}
              </div>
              <div
                style={{
                  width: 208,
                  flex: 'none',
                  borderLeft: '1px solid var(--line-soft)',
                  background: 'var(--bg-soft)',
                }}
              >
                <canvas ref={gaugeRef} style={{ height: 430 }} />
              </div>
            </div>
          </Card>

          <Card
            title="Tilt away from the local vertical"
            note={<>shaded bands are the full swing envelope</>}
            bodyClass="tight"
          >
            <Plot
              ref={tiltPlot}
              height={190}
              window={plotWindow}
              unitScale={DEG}
              unit="degrees"
              label={'\u03b8'}
              symmetric
              minSpan={0.02}
              schulerMarks={plotWindow >= 3600}
              series={specs
                .map((s, i) => ({ s, i }))
                .filter(({ s }) => s.enabled)
                .map(({ s, i }) => ({
                  color: s.color,
                  series: seriesRef.current.theta[i],
                  band: true,
                }))}
            />
          </Card>

          <div className="grid halves">
            <Card title="Schuler channel, magnified" note="same trace, arcsecond scale" bodyClass="tight">
              <Plot
                ref={zoomPlot}
                height={150}
                window={plotWindow}
                unitScale={ARCMIN / 60}
                unit="arcseconds"
                label={'\u03b8 for l = R'}
                symmetric
                minSpan={2}
                series={[{ color: COLORS.schuler, series: seriesRef.current.schulerZoom }]}
              />
            </Card>
            <Card title="Vehicle forcing" note={DRIVE_LABELS[drive.kind]} bodyClass="tight">
              <Plot
                ref={accelPlot}
                height={150}
                window={plotWindow}
                unit={'m/s\u00b2'}
                label="horizontal acceleration"
                symmetric
                minSpan={0.2}
                series={[{ color: COLORS.info, series: seriesRef.current.accel, band: false }]}
              />
            </Card>
          </div>
        </div>

        <div className="stack">
          <Card title="Run">
            <PlayBar
              running={running}
              onToggle={() => setRunning((r) => !r)}
              onReset={reset}
              speed={speed}
              speeds={SPEEDS}
              onSpeed={setSpeed}
              simTime={snap.t}
            />
            <Segmented
              label="Plot window"
              value={String(plotWindow)}
              options={WINDOWS}
              onChange={(v) => setPlotWindow(Number(v))}
              hint={
                <>
                  One Schuler period is {fmtDuration(SCHULER_PERIOD)}. At {speed}&times; replay that
                  takes {fmtDuration(SCHULER_PERIOD / speed)} of real time.
                </>
              }
            />
          </Card>

          <Card title="Pendulums">
            {specs.map((s, i) => (
              <CheckLine
                key={s.id}
                checked={s.enabled}
                onChange={(v) => {
                  if (!v) {
                    seriesRef.current.theta[i].clear();
                    if (i === 1) seriesRef.current.schulerZoom.clear();
                  }
                  setOn((prev) => prev.map((p, j) => (j === i ? v : p)) as typeof prev);
                }}
                color={s.color}
                name={s.label}
                meta={`T = ${fmtDuration(naturalPeriod(s.length))}`}
              />
            ))}
            <Slider
              label="Tunable length"
              value={logSliderInverse(customRatio * R_EARTH, LEN_MIN, LEN_MAX)}
              display={`${fmtNumber(customRatio, 4)} R`}
              min={0}
              max={1}
              step={0.0005}
              onChange={(u) => setCustomRatio(logSlider(u, LEN_MIN, LEN_MAX) / R_EARTH)}
              hint={
                <>
                  {fmtLength(customRatio * R_EARTH)} &middot; drag towards 1.000 R and watch its
                  trace flatten onto the Schuler line.
                </>
              }
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4 }}>
              {[
                ['1 m', 1 / R_EARTH],
                ['100 km', 100_000 / R_EARTH],
                ['0.5 R', 0.5],
                ['0.99 R', 0.99],
                ['R', 1],
                ['1.6 R', 1.6],
              ].map(([label, ratio]) => (
                <button
                  key={label as string}
                  type="button"
                  className="btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setCustomRatio(ratio as number)}
                >
                  {label}
                </button>
              ))}
            </div>
            <Slider
              label={'Pivot damping \u03b6'}
              value={damping}
              display={fmtNumber(damping, 2)}
              min={0}
              max={0.4}
              step={0.005}
              onChange={setDamping}
              hint="A little friction lets the short pendulum settle so its steady tilt is readable. It does not affect the Schuler condition."
            />
          </Card>

          <Card title="Vehicle manoeuvre">
            <Segmented
              value={drive.kind}
              options={(Object.keys(DRIVE_SHORT) as DriveKind[]).map((k) => ({
                value: k,
                label: DRIVE_SHORT[k],
              }))}
              onChange={(kind) => setDrive((d) => ({ ...d, kind }))}
              hint={DRIVE_BLURBS[drive.kind]}
            />
            <Slider
              label="Peak acceleration"
              value={drive.amplitude}
              display={`${fmtNumber(drive.amplitude, 2)} m/s\u00b2`}
              min={0}
              max={5}
              step={0.05}
              onChange={(v) => setDrive((d) => ({ ...d, amplitude: v }))}
              hint={`${fmtNumber(drive.amplitude / G0, 2)} g \u2014 a brisk car is about 3 m/s\u00b2.`}
            />
            {(drive.kind === 'sine' || drive.kind === 'turbulence') && (
              <Slider
                label="Forcing period"
                value={logSliderInverse(drive.period, 5, 20000)}
                display={fmtDuration(drive.period)}
                min={0}
                max={1}
                step={0.002}
                onChange={(u) => setDrive((d) => ({ ...d, period: logSlider(u, 5, 20000) }))}
                hint={
                  drive.kind === 'sine' ? (
                    <>
                      Try {fmtDuration(SCHULER_PERIOD)} to drive the Schuler pendulum at its own
                      resonance &mdash; the one frequency it cannot ignore.
                    </>
                  ) : undefined
                }
              />
            )}
            {(drive.kind === 'step' || drive.kind === 'pulse') && (
              <Slider
                label="Manoeuvre length"
                value={logSliderInverse(drive.duration, 20, 20000)}
                display={fmtDuration(drive.duration)}
                min={0}
                max={1}
                step={0.002}
                onChange={(u) => setDrive((d) => ({ ...d, duration: logSlider(u, 20, 20000) }))}
              />
            )}
          </Card>

          <Card title="Display">
            <Segmented
              label="Rod scale"
              value={trueScale ? 'true' : 'compressed'}
              options={[
                { value: 'compressed', label: 'Compressed' },
                { value: 'true', label: 'True scale' },
              ]}
              onChange={(v) => setTrueScale(v === 'true')}
              hint="True scale is honest but a 1 m rod on a 6371 km Earth is a single pixel."
            />
            <Slider
              label="Tilt exaggeration"
              value={Math.log10(angleGain)}
              display={`${fmtNumber(angleGain, 3)}\u00d7`}
              min={0}
              max={3}
              step={0.02}
              onChange={(v) => setAngleGain(Math.round(Math.pow(10, v)))}
              hint="Only affects the drawn rod angle in the globe view, not the physics or the plots."
            />
          </Card>

          <Card title="Right now">
            <Stats cols={2}>
              {specs.map((s, i) => (
                <Stat
                  key={s.id}
                  label={s.id === 'custom' ? `l = ${fmtNumber(customRatio, 3)} R` : s.label.split('\u2014')[0]}
                  value={fmtAngle(snap.thetas[i])}
                  note={`steady ${fmtAngle(steadyTilt(s.length, drive.amplitude))} at peak a`}
                  color={s.color}
                />
              ))}
              <Stat
                label="Sensitivity, tunable"
                value={`${fmtNumber(accelSensitivity(customRatio * R_EARTH) / ARCMIN, 3)}\u2032`}
                note={'tilt per 1 m/s\u00b2'}
                color={COLORS.long}
              />
            </Stats>
          </Card>
        </div>
      </div>

      <div className="grid halves" style={{ marginTop: 16 }}>
        <Card title="What you are looking at">
          <div className="prose">
            <p>
              The pivot rides the surface, so as the vehicle travels the <em>local vertical</em>{' '}
              itself rotates. Write <M>{'\\theta'}</M> for the rod&rsquo;s tilt away from that
              rotating vertical and <M>{'\\lambda'}</M> for the pivot&rsquo;s angular position about
              the Earth&rsquo;s centre. The exact equation of motion is
            </p>
            <Eq>
              {
                'l\\,\\ddot\\theta = (R\\cos\\theta - l)\\,\\ddot\\lambda + R\\,\\dot\\lambda^{2}\\sin\\theta - g\\sin\\theta'
              }
            </Eq>
            <p>and for small tilts it collapses to a single line:</p>
            <Eq>{'l\\,\\ddot\\theta + g\\,\\theta = (R - l)\\,\\ddot\\lambda'}</Eq>
            <p>
              Everything the vehicle does enters on the right, multiplied by{' '}
              <M>{'(R - l)'}</M>. Set <M>{'l = R'}</M> and that term is identically zero: the
              pendulum is <strong>deaf to acceleration</strong>, at any amplitude, at any frequency,
              forever.
            </p>
          </div>
        </Card>

        <Card title="Things worth trying">
          <div className="prose">
            <ul>
              <li>
                Hold a <strong>step</strong> acceleration. The 1 m pendulum swings out and parks at{' '}
                <M>{'\\theta \\approx a/g'}</M> &mdash; it is behaving as an accelerometer, not as a
                vertical reference. The Schuler pendulum stays put.
              </li>
              <li>
                Slide the tunable length from 1 m up to <strong>1.000 R</strong> and watch its
                response collapse, then grow again with the opposite sign past R.
              </li>
              <li>
                Switch to <strong>sinusoidal</strong> forcing and set the period to{' '}
                {fmtDuration(SCHULER_PERIOD)}. This is the one input the Schuler pendulum answers
                to, and it answers by resonating &mdash; the null is against acceleration, not
                against being pushed at its own natural frequency.
              </li>
              <li>
                Turn damping to zero and use a <strong>pulse</strong>. The energy handed to each
                pendulum is proportional to <M>{'(1 - l/R)'}</M>.
              </li>
            </ul>
          </div>
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Callout>
          <b>The number to remember.</b> A pendulum of length R has period{' '}
          <M>{'T = 2\\pi\\sqrt{R/g}'}</M> = {fmtDuration(SCHULER_PERIOD)}. Any device tuned to that
          period &mdash; a pendulum, a gyrocompass, or a feedback loop inside an inertial navigator
          &mdash; will hold the local vertical no matter how its carrier moves.
        </Callout>
      </div>
    </>
  );
}

/* ---------------- canvas drawing ---------------- */

function drawGlobe(
  canvas: HTMLCanvasElement,
  world: PendulumWorld,
  specs: PendulumSpec[],
  angleGain: number,
  trueScale: boolean,
) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const { ctx, w, h } = prepared;

  const ratios = specs.map((s) => {
    const r = s.length / R_EARTH;
    return trueScale ? r : displayLengthRatio(r);
  });

  // Leave room above the surface for the "local vertical" caption.
  let extent = 1.26;
  specs.forEach((s, i) => {
    if (s.enabled) extent = Math.max(extent, Math.abs(1 - ratios[i]) + 0.2);
  });

  const scale = (Math.min(w, h) / 2 - 14) / extent;
  const cx = w / 2;
  const cy = h / 2;
  const sx = (X: number) => cx + (X / R_EARTH) * scale;
  const sy = (Y: number) => cy - (Y / R_EARTH) * scale;

  paintEarth(ctx, cx, cy, scale);
  labelAt(ctx, cx + 9, cy + 11, "Earth's centre", 'rgba(190, 215, 255, 0.5)');

  const lambda = world.lambda;

  // ground track already covered
  ctx.beginPath();
  ctx.arc(cx, cy, scale, -Math.PI / 2, lambda - Math.PI / 2, lambda < 0);
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const pivotX = R_EARTH * Math.sin(lambda);
  const pivotY = R_EARTH * Math.cos(lambda);
  const px = sx(pivotX);
  const py = sy(pivotY);

  // local vertical, drawn all the way through the centre
  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(sx(pivotX * 1.13), sy(pivotY * 1.13));
  ctx.lineTo(sx(-pivotX * 0.35), sy(-pivotY * 0.35));
  ctx.strokeStyle = 'rgba(190, 215, 255, 0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  labelAt(
    ctx,
    sx(pivotX * 1.16),
    sy(pivotY * 1.16),
    'local vertical',
    'rgba(190, 215, 255, 0.45)',
    'center',
  );

  // acceleration arrow, tangent to the surface
  const a = world.accel;
  if (Math.abs(a) > 1e-4) {
    const tx = Math.cos(lambda);
    const ty = -Math.sin(lambda);
    const len = clamp(Math.abs(a) / 3, 0.08, 0.36) * scale * Math.sign(a);
    const ex = px + tx * len;
    const ey = py - ty * len;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = COLORS.info;
    ctx.lineWidth = 2;
    ctx.stroke();
    const ang = Math.atan2(ey - py, ex - px);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - 8 * Math.cos(ang - 0.4), ey - 8 * Math.sin(ang - 0.4));
    ctx.lineTo(ex - 8 * Math.cos(ang + 0.4), ey - 8 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fillStyle = COLORS.info;
    ctx.fill();
    labelAt(ctx, ex + Math.sign(len) * 8, ey - 10, 'a', COLORS.info, len > 0 ? 'left' : 'right');
  }

  // rods
  specs.forEach((s, i) => {
    if (!s.enabled) return;
    const shown = clamp(world.theta(i) * angleGain, -0.52, 0.52);
    const phi = lambda + shown;
    const l = ratios[i] * R_EARTH;
    const bx = sx(pivotX - l * Math.sin(phi));
    const by = sy(pivotY - l * Math.cos(phi));

    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.95;
    ctx.stroke();
    ctx.globalAlpha = 1;
    dot(ctx, bx, by, 5.5, s.color, 'rgba(7, 11, 20, 0.9)');
  });

  dot(ctx, px, py, 4.5, '#e3eaf9');
}

function drawGauge(canvas: HTMLCanvasElement, world: PendulumWorld, specs: PendulumSpec[]) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const { ctx, w, h } = prepared;

  const active = specs.map((s, i) => ({ s, i })).filter(({ s }) => s.enabled);
  let peak = 0;
  for (const { i } of active) peak = Math.max(peak, Math.abs(world.theta(i)));
  if (peak < 1e-12) peak = 1e-12;

  const fullScale = 0.38;
  const ox = w / 2;
  const oy = 34;
  // Keep the widest possible needle inside the panel rather than off its edge.
  const len = Math.min(h - 88, (w / 2 - 14) / Math.sin(fullScale));

  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox, oy + len);
  ctx.strokeStyle = 'rgba(190, 215, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  labelAt(ctx, ox, oy - 15, 'local vertical', 'rgba(190, 215, 255, 0.5)', 'center');

  for (const { s, i } of active) {
    const shown = (world.theta(i) / peak) * fullScale;
    const ex = ox + len * Math.sin(shown);
    const ey = oy + len * Math.cos(shown);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    dot(ctx, ex, ey, 4.5, s.color);
  }

  dot(ctx, ox, oy, 4, '#e3eaf9');
  labelAt(ctx, ox, oy + len + 26, `full scale \u00b1${fmtAngle(peak, 2)}`, COLORS.muted, 'center');
  labelAt(ctx, ox, oy + len + 42, 'auto-ranged', COLORS.dim, 'center');
}
