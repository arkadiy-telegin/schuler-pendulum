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
import { ARCMIN, DEG_PER_HOUR, G0, MICRO_G, NAUTICAL_MILE, R_EARTH, SCHULER_PERIOD } from '../lib/constants';
import { DRIVE_SHORT, type DriveConfig, type DriveKind } from '../lib/drive';
import { fmtAngle, fmtDuration, fmtLength, fmtNumber } from '../lib/format';
import {
  accelLeak,
  InsWorld,
  loopPeriod,
  SCHULER_GAIN,
  tunedDriftRate,
  tunedPositionAmplitude,
  type InsChannel,
  type InsErrors,
} from '../lib/ins';
import { COLORS } from '../lib/palette';
import { logSlider, logSliderInverse } from '../lib/scale';
import { Series } from '../lib/series';
import { useAnimationFrame } from '../lib/useAnimationFrame';

const SPEEDS = [
  { value: 200, label: '200\u00d7' },
  { value: 1000, label: '1000\u00d7' },
  { value: 4000, label: '4000\u00d7' },
  { value: 15000, label: '15000\u00d7' },
];

const WINDOWS = [
  { value: '3600', label: '1 h' },
  { value: '10800', label: '3 h' },
  { value: '43200', label: '12 h' },
  { value: '172800', label: '48 h' },
];

const DRIVES: DriveKind[] = ['rest', 'step', 'commute', 'sine'];

export function InsLoop() {
  const [biasUg, setBiasUg] = useState(100);
  const [driftDegHr, setDriftDegHr] = useState(0.01);
  const [tiltArcmin, setTiltArcmin] = useState(1);
  const [radiusRatio, setRadiusRatio] = useState(2);
  const [showUser, setShowUser] = useState(true);
  const [showOpen, setShowOpen] = useState(true);
  const [drive, setDrive] = useState<DriveConfig>({
    kind: 'commute',
    amplitude: 2,
    period: 3600,
    duration: 1800,
    startTime: 60,
  });
  const [speed, setSpeed] = useState(4000);
  const [running, setRunning] = useState(true);
  const [plotWindow, setPlotWindow] = useState(43200);
  // Default to the tuned loop's own scale: an open-loop channel is thousands of
  // times bigger and would otherwise flatten the trace this module is about.
  const [posScale, setPosScale] = useState<'all' | 'schuler'>('schuler');
  const [snap, setSnap] = useState({ t: 0, pos: [0, 0, 0], tilt: [0, 0, 0], peak: [0, 0, 0] });

  const errors = useMemo<InsErrors>(
    () => ({
      accelBias: biasUg * MICRO_G,
      gyroDrift: driftDegHr * DEG_PER_HOUR,
      initialTilt: tiltArcmin * ARCMIN,
      initialVelError: 0,
    }),
    [biasUg, driftDegHr, tiltArcmin],
  );

  const channels = useMemo<InsChannel[]>(
    () => [
      {
        id: 'tuned',
        label: "Schuler-tuned \u2014 R' = R",
        color: COLORS.schuler,
        loopGain: SCHULER_GAIN,
        enabled: true,
      },
      {
        id: 'user',
        label: `Mistuned \u2014 R' = ${fmtNumber(radiusRatio, 3)} R`,
        color: COLORS.long,
        loopGain: SCHULER_GAIN / radiusRatio,
        enabled: showUser,
      },
      {
        id: 'open',
        label: 'No levelling feedback',
        color: COLORS.danger,
        loopGain: 0,
        enabled: showOpen,
      },
    ],
    [radiusRatio, showUser, showOpen],
  );

  const worldRef = useRef<InsWorld | null>(null);
  if (!worldRef.current) worldRef.current = new InsWorld(channels, errors, drive);

  const seriesRef = useRef({
    pos: [new Series(6000), new Series(6000), new Series(6000)],
    vel: [new Series(6000), new Series(6000), new Series(6000)],
    tilt: [new Series(6000), new Series(6000), new Series(6000)],
  });
  const peakRef = useRef([0, 0, 0]);

  const posPlot = useRef<PlotHandle>(null);
  const velPlot = useRef<PlotHandle>(null);
  const tiltPlot = useRef<PlotHandle>(null);
  const acc = useRef(0);

  const reset = () => {
    worldRef.current?.reset();
    const s = seriesRef.current;
    s.pos.forEach((x) => x.clear());
    s.vel.forEach((x) => x.clear());
    s.tilt.forEach((x) => x.clear());
    peakRef.current = [0, 0, 0];
  };

  /** Drop a hidden channel's history so re-enabling it does not splice a gap. */
  const clearChannel = (i: number) => {
    const s = seriesRef.current;
    s.pos[i].clear();
    s.vel[i].clear();
    s.tilt[i].clear();
    peakRef.current[i] = 0;
  };

  useEffect(() => {
    worldRef.current?.update(channels, errors, drive);
  }, [channels, errors, drive]);

  // Every knob here changes an initial condition or a coefficient of the error
  // model, so there is no meaningful way to continue a run across a change.
  useEffect(reset, [errors, radiusRatio, drive]);

  useAnimationFrame((dtWall) => {
    const world = worldRef.current!;
    const s = seriesRef.current;
    if (running) {
      world.advance(dtWall * speed);
      for (let i = 0; i < 3; i++) {
        if (!channels[i].enabled) continue;
        s.pos[i].push(world.t, world.posError(i));
        s.vel[i].push(world.t, world.velError(i));
        s.tilt[i].push(world.t, world.tilt(i));
        peakRef.current[i] = Math.max(peakRef.current[i], Math.abs(world.posError(i)));
      }
    }
    posPlot.current?.draw(world.t);
    velPlot.current?.draw(world.t);
    tiltPlot.current?.draw(world.t);

    acc.current += dtWall;
    if (acc.current > 0.1) {
      acc.current = 0;
      setSnap({
        t: world.t,
        pos: [world.posError(0), world.posError(1), world.posError(2)],
        tilt: [world.tilt(0), world.tilt(1), world.tilt(2)],
        peak: [...peakRef.current],
      });
    }
  });

  const boundedAmp = tunedPositionAmplitude(errors);
  const driftRate = tunedDriftRate(errors);
  const posFixed = useMemo<[number, number] | undefined>(() => {
    if (posScale === 'all') return undefined;
    const b = (boundedAmp + Math.abs(driftRate) * plotWindow) * 1.25;
    return [-b, b];
  }, [posScale, boundedAmp, driftRate, plotWindow]);

  const activeSeries = (key: 'pos' | 'vel' | 'tilt') =>
    channels
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.enabled)
      .map(({ c, i }) => ({ color: c.color, series: seriesRef.current[key][i], band: false }));

  return (
    <>
      <ViewHead eyebrow="Module 4" title="The same equation, inside a real navigator">
        No one bolts a 6371 km rod to an aircraft. An inertial platform gets the same behaviour from
        a feedback loop: integrate the accelerometers, and use the computed velocity to torque the
        platform level. Choose that gain to be 1/R and the loop becomes a Schuler pendulum made of
        electronics.
      </ViewHead>

      <div className="grid two">
        <div className="stack">
          <Card
            title="Position error"
            note={`after ${fmtDuration(snap.t)}`}
            bodyClass="tight"
            footer={
              <Legend
                items={channels.filter((c) => c.enabled).map((c) => ({ color: c.color, label: c.label }))}
              />
            }
          >
            <Plot
              ref={posPlot}
              height={230}
              window={plotWindow}
              unitScale={1000}
              unit="km"
              label={'\u03b4x'}
              symmetric
              minSpan={0.5}
              fixed={posFixed ? [posFixed[0] / 1000, posFixed[1] / 1000] : undefined}
              schulerMarks
              series={activeSeries('pos')}
            />
          </Card>

          <div className="grid halves">
            <Card title="Velocity error" bodyClass="tight">
              <Plot
                ref={velPlot}
                height={170}
                window={plotWindow}
                unit="m/s"
                label={'\u03b4v'}
                symmetric
                minSpan={0.2}
                series={activeSeries('vel')}
              />
            </Card>
            <Card title="Platform tilt error" bodyClass="tight">
              <Plot
                ref={tiltPlot}
                height={170}
                window={plotWindow}
                unitScale={ARCMIN}
                unit="arcmin"
                label={'\u03c6'}
                symmetric
                minSpan={0.5}
                series={activeSeries('tilt')}
              />
            </Card>
          </div>

          <Card title="The loop">
            <LoopDiagram />
            <div className="prose" style={{ marginTop: 14 }}>
              <p>
                Three states, three lines. Tilt lets gravity leak into the horizontal accelerometer;
                the accelerometer feeds the velocity integrator; the computed velocity torques the
                platform back towards level.
              </p>
              <Eq>
                {
                  '\\dot\\varphi = v\\left(\\tfrac{1}{R} - k\\right) - k\\,\\delta v + \\varepsilon, \\qquad \\dot{\\delta v} = g\\varphi + b, \\qquad \\dot{\\delta x} = \\delta v'
                }
              </Eq>
              <p>Eliminate the velocity error and the loop shows its true shape:</p>
              <Eq>
                {'\\ddot\\varphi + (g k)\\,\\varphi = a\\left(\\tfrac{1}{R} - k\\right) - b\\,k'}
              </Eq>
              <p>
                Compare with the pendulum from module 1, written the same way:{' '}
                <M>{'\\ddot\\theta + (g/l)\\,\\theta = a\\left(\\tfrac{1}{l} - \\tfrac{1}{R}\\right)'}</M>
                . The loop gain <M>{'k'}</M> is playing the part of <M>{'1/l'}</M>. Setting{' '}
                <M>{'k = 1/R'}</M> zeroes the acceleration term <em>and</em> fixes the natural period
                at {fmtDuration(SCHULER_PERIOD)} &mdash; one condition, both prizes.
              </p>
            </div>
          </Card>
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
            />
            <Segmented
              label="Position axis"
              value={posScale}
              options={[
                { value: 'all', label: 'Fit everything' },
                { value: 'schuler', label: 'Fit the tuned loop' },
              ]}
              onChange={(v) => setPosScale(v as 'all' | 'schuler')}
              hint="A runaway channel is millions of times larger, so it flattens everything else against the axis."
            />
          </Card>

          <Card title="Mechanisations">
            <CheckLine
              locked
              checked
              color={COLORS.schuler}
              onChange={() => undefined}
              name={channels[0].label}
              meta={fmtDuration(SCHULER_PERIOD)}
            />
            <CheckLine
              checked={showUser}
              onChange={(v) => {
                if (!v) clearChannel(1);
                setShowUser(v);
              }}
              color={COLORS.long}
              name={channels[1].label}
              meta={fmtDuration(loopPeriod(channels[1].loopGain))}
            />
            <CheckLine
              checked={showOpen}
              onChange={(v) => {
                if (!v) clearChannel(2);
                setShowOpen(v);
              }}
              color={COLORS.danger}
              name={channels[2].label}
              meta={'\u221e'}
            />
            <Slider
              label={'Assumed radius R\u2032'}
              value={logSliderInverse(radiusRatio, 0.05, 20)}
              display={`${fmtNumber(radiusRatio, 3)} R`}
              min={0}
              max={1}
              step={0.002}
              onChange={(u) => setRadiusRatio(logSlider(u, 0.05, 20))}
              hint={
                <>
                  Acceleration leaks into tilt at{' '}
                  {fmtAngle(accelLeak(channels[1].loopGain))} per m/s&sup2;. At exactly 1.000 R that
                  leak is zero.
                </>
              }
            />
          </Card>

          <Card title="Error sources">
            <Slider
              label="Accelerometer bias"
              value={logSliderInverse(Math.max(biasUg, 0.1), 0.1, 1000)}
              display={`${fmtNumber(biasUg, 3)} \u00b5g`}
              min={0}
              max={1}
              step={0.002}
              onChange={(u) => setBiasUg(logSlider(u, 0.1, 1000))}
              hint={'Navigation-grade accelerometers sit around 10\u201350 \u00b5g.'}
            />
            <Slider
              label="Gyro drift"
              value={logSliderInverse(Math.max(driftDegHr, 1e-4), 1e-4, 1)}
              display={`${fmtNumber(driftDegHr, 3)} \u00b0/h`}
              min={0}
              max={1}
              step={0.002}
              onChange={(u) => setDriftDegHr(logSlider(u, 1e-4, 1))}
              hint={`Costs ${fmtLength(Math.abs(driftRate) * 3600)} per hour \u2014 ${fmtNumber((Math.abs(driftRate) * 3600) / NAUTICAL_MILE, 2)} nmi/h.`}
            />
            <Slider
              label="Initial alignment error"
              value={tiltArcmin}
              display={fmtAngle(tiltArcmin * ARCMIN)}
              min={0}
              max={5}
              step={0.05}
              onChange={setTiltArcmin}
            />
          </Card>

          <Card title="Vehicle">
            <Segmented
              value={drive.kind}
              options={DRIVES.map((k) => ({ value: k, label: DRIVE_SHORT[k] }))}
              onChange={(kind) => setDrive((d) => ({ ...d, kind }))}
              hint="Change this while a tuned loop is running: the mint trace does not flinch."
            />
            <Slider
              label="Peak acceleration"
              value={drive.amplitude}
              display={`${fmtNumber(drive.amplitude, 2)} m/s\u00b2`}
              min={0}
              max={6}
              step={0.1}
              onChange={(v) => setDrive((d) => ({ ...d, amplitude: v }))}
            />
          </Card>

          <Card title="Where the errors end up">
            <Stats cols={2}>
              <Stat
                label="Tuned, worst excursion"
                value={fmtLength(2 * boundedAmp, 3)}
                note={`amplitude ${fmtLength(boundedAmp, 3)} about a mean of the same`}
                color={COLORS.schuler}
              />
              <Stat
                label="Tuned, secular drift"
                value={`${fmtLength(Math.abs(driftRate) * 3600, 3)}/h`}
                note={<>R &times; gyro drift</>}
                color={COLORS.schuler}
              />
              {channels.map((c, i) =>
                c.enabled ? (
                  <Stat
                    key={c.id}
                    label={`${c.id} \u2014 now / peak`}
                    value={fmtLength(snap.pos[i], 3)}
                    note={`peak ${fmtLength(snap.peak[i], 3)} \u00b7 tilt ${fmtAngle(snap.tilt[i], 2)}`}
                    color={c.color}
                  />
                ) : null,
              )}
            </Stats>
          </Card>
        </div>
      </div>

      <div className="grid halves" style={{ marginTop: 16 }}>
        <Card title="What the tuned loop buys you">
          <div className="prose">
            <p>
              Without levelling feedback, an initial tilt of{' '}
              {fmtAngle(errors.initialTilt)} makes gravity pour into the horizontal channel at a
              constant <M>{'g\\varphi'}</M>. Position error then grows as <M>{'t^{2}'}</M>, and the
              gyro drift term adds a <M>{'t^{3}'}</M> on top. After eight hours you are thousands of
              kilometres out.
            </p>
            <p>
              Close the loop at <M>{'k = 1/R'}</M> and that same tilt becomes a bounded oscillation
              of amplitude <M>{'R\\varphi_0'}</M> &mdash; {fmtLength(R_EARTH * errors.initialTilt, 3)}{' '}
              here &mdash; repeating every {fmtDuration(SCHULER_PERIOD)} forever. An accelerometer
              bias <M>{'b'}</M> likewise gives a bounded{' '}
              <M>{'R\\,b/g'}</M> = {fmtLength((R_EARTH * errors.accelBias) / G0, 3)}.
            </p>
            <p>
              Only gyro drift survives, and only as a straight ramp{' '}
              <M>{'\\delta x = R\\,\\varepsilon\\,t'}</M>. That is the origin of the old
              rule of thumb that navigation-grade means about a nautical mile per hour: it is just{' '}
              <M>{'R\\varepsilon'}</M> with <M>{'\\varepsilon \\approx 0.015\\,^\\circ/\\mathrm{h}'}</M>.
            </p>
          </div>
        </Card>

        <Card title="Things worth trying">
          <div className="prose">
            <ul>
              <li>
                Set gyro drift to zero. The tuned trace becomes a <strong>pure closed
                oscillation</strong> that never grows, no matter how long you run it.
              </li>
              <li>
                Switch the vehicle between <strong>rest</strong> and a violent{' '}
                <strong>journey</strong>. The mint curve is completely unchanged &mdash; the
                manoeuvre cancels out of the error equation exactly.
              </li>
              <li>
                Nudge R&prime; to 1.05 R. The loop still oscillates, but now the vehicle&rsquo;s
                acceleration drives it, and the period is off by 2.5 %.
              </li>
              <li>
                Compare peak errors with &ldquo;fit the tuned loop&rdquo; selected to see the
                bounded behaviour up close while the open-loop channel runs off the top.
              </li>
            </ul>
          </div>
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Callout>
          <b>Why an inertial navigator is possible at all.</b> Dead reckoning from accelerometers
          means integrating twice, and any constant error should therefore grow without bound.
          Schuler tuning converts that growth into a bounded {fmtDuration(SCHULER_PERIOD)}{' '}
          oscillation by wrapping the integrators in a loop that thinks it is a pendulum reaching
          down to the centre of the Earth.
        </Callout>
      </div>
    </>
  );
}

function LoopDiagram() {
  const box = (x: number, y: number, w: number, h: number, stroke: string) => (
    <rect x={x} y={y} width={w} height={h} rx="8" fill="#0b1120" stroke={stroke} strokeWidth="1.2" />
  );
  return (
    <svg viewBox="0 0 700 200" style={{ width: '100%', height: 'auto' }}>
      <defs>
        <marker id="arw" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
          <path d="M0,0 L7,3 L0,6 z" fill="#5d6f92" />
        </marker>
      </defs>
      <g fontSize="11.5" fontFamily="ui-sans-serif, system-ui, sans-serif">
        {box(14, 20, 160, 52, '#2a3a5c')}
        <text x="94" y="40" fill="#e3eaf9" textAnchor="middle">
          Accelerometer
        </text>
        <text x="94" y="57" fill="#8ea0c2" textAnchor="middle" fontSize="10.5">
          reads a + g&#966; + bias
        </text>

        {box(238, 20, 150, 52, '#2a3a5c')}
        <text x="313" y="40" fill="#e3eaf9" textAnchor="middle">
          Velocity integrator
        </text>
        <text x="313" y="57" fill="#8ea0c2" textAnchor="middle" fontSize="10.5">
          error &#948;v
        </text>

        {box(452, 20, 150, 52, '#3ee0b0')}
        <text x="527" y="40" fill="#3ee0b0" textAnchor="middle">
          Torque at &#948;v &times; k
        </text>
        <text x="527" y="57" fill="#8ea0c2" textAnchor="middle" fontSize="10.5">
          k = 1/R&#8242;
        </text>

        {box(238, 132, 150, 46, '#2a3a5c')}
        <text x="313" y="153" fill="#e3eaf9" textAnchor="middle">
          Position integrator
        </text>
        <text x="313" y="169" fill="#8ea0c2" textAnchor="middle" fontSize="10.5">
          error &#948;x
        </text>

        <line x1="174" y1="46" x2="230" y2="46" stroke="#5d6f92" strokeWidth="1.2" markerEnd="url(#arw)" />
        <line x1="388" y1="46" x2="444" y2="46" stroke="#5d6f92" strokeWidth="1.2" markerEnd="url(#arw)" />
        <line x1="313" y1="72" x2="313" y2="124" stroke="#5d6f92" strokeWidth="1.2" markerEnd="url(#arw)" />

        <path
          d="M602 46 L648 46 L648 104 L94 104 L94 80"
          fill="none"
          stroke="#3ee0b0"
          strokeWidth="1.3"
          markerEnd="url(#arw)"
        />
        <text x="640" y="120" fill="#3ee0b0" textAnchor="end" fontSize="10.5">
          platform tilt &#966; feeds gravity back in
        </text>
      </g>
    </svg>
  );
}
