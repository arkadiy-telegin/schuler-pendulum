import { useRef, useState } from 'react';
import { Eq, M } from '../components/MathTex';
import { Callout, Card, Segmented, Slider, Stat, Stats, ViewHead } from '../components/ui';
import { G0, R_EARTH, SCHULER_OMEGA, SCHULER_PERIOD } from '../lib/constants';
import { fmtDuration, fmtLength, fmtNumber } from '../lib/format';
import { COLORS, dot, labelAt, paintEarth } from '../lib/palette';
import { prepareCanvas, useAnimationFrame } from '../lib/useAnimationFrame';

const TILT_MAX = 0.3;

/**
 * Horizontal position of each system, normalised to its own amplitude.
 * The satellite's shadow and the train are exactly sin(phase); the pendulum
 * bob is sin(theta) with theta = -TILT_MAX*sin(phase), which differs by well
 * under a percent at this amplitude but is worth computing honestly.
 */
function pendulumOffset(phase: number): number {
  return Math.sin(TILT_MAX * Math.sin(phase)) / Math.sin(TILT_MAX);
}

export function EightyFour() {
  const [chord, setChord] = useState(0.45);
  const [speed, setSpeed] = useState(400);
  const [running, setRunning] = useState(true);
  const tRef = useRef(0);
  const [shown, setShown] = useState(0);

  const orbitRef = useRef<HTMLCanvasElement>(null);
  const trainRef = useRef<HTMLCanvasElement>(null);
  const pendRef = useRef<HTMLCanvasElement>(null);
  const stripRef = useRef<HTMLCanvasElement>(null);
  const acc = useRef(0);

  useAnimationFrame((dt) => {
    if (running) tRef.current += dt * speed;
    const t = tRef.current;
    const phase = SCHULER_OMEGA * t;
    if (orbitRef.current) drawOrbit(orbitRef.current, phase);
    if (trainRef.current) drawTrain(trainRef.current, phase, chord);
    if (pendRef.current) drawPendulum(pendRef.current, phase);
    if (stripRef.current) drawStrip(stripRef.current, phase);
    acc.current += dt;
    if (acc.current > 0.1) {
      acc.current = 0;
      setShown(t);
    }
  });

  return (
    <>
      <ViewHead eyebrow="Module 5" title="84.4 minutes turns up everywhere">
        The Schuler period is not a coincidence of pendulum design. It is the only timescale you can
        build out of the two numbers that define the Earth as a gravitating ball, and three
        completely different systems all end up marching to it.
      </ViewHead>

      <div className="grid thirds">
        <Card title="A satellite skimming the surface" note="zero-altitude circular orbit" bodyClass="flush">
          <canvas ref={orbitRef} style={{ height: 300 }} />
        </Card>
        <Card title="A train through a tunnel" note="frictionless, gravity only" bodyClass="flush">
          <canvas ref={trainRef} style={{ height: 300 }} />
        </Card>
        <Card title="The Schuler pendulum" note="length R, bob at the centre" bodyClass="flush">
          <canvas ref={pendRef} style={{ height: 300 }} />
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card
          title="All three, projected onto one axis"
          note="they never drift apart, because they are the same oscillator"
          bodyClass="flush"
        >
          <canvas ref={stripRef} style={{ height: 132 }} />
        </Card>
      </div>

      <div className="grid two" style={{ marginTop: 16 }}>
        <Card title="Three derivations, one answer">
          <div className="prose">
            <p>
              <strong>The grazing orbit.</strong> A circular orbit needs centripetal acceleration{' '}
              <M>{'\\omega^{2}r'}</M> supplied by gravity <M>{'GM/r^{2}'}</M>. At the surface{' '}
              <M>{'r = R'}</M> and <M>{'GM/R^{2}=g'}</M>, so
            </p>
            <Eq>{'\\omega^{2}R = g \\quad\\Longrightarrow\\quad \\omega = \\sqrt{g/R}'}</Eq>
            <p>
              <strong>The gravity train.</strong> Inside a uniform-density Earth the field grows
              linearly, <M>{'g(r) = g\\,r/R'}</M>, pointing at the centre. Along a straight tunnel
              whose closest approach to the centre is <M>{'d'}</M>, the component along the tunnel is{' '}
              <M>{'-(g/R)\\,x'}</M> &mdash; a restoring force proportional to displacement, with the{' '}
              <M>{'d'}</M> dependence cancelling out entirely:
            </p>
            <Eq>{'\\ddot x = -\\frac{g}{R}\\,x \\quad\\Longrightarrow\\quad \\omega = \\sqrt{g/R}'}</Eq>
            <p>
              <strong>The Schuler pendulum.</strong> A pendulum of length <M>{'l'}</M> has{' '}
              <M>{'\\omega = \\sqrt{g/l}'}</M>. Put <M>{'l = R'}</M> and you land on the same
              number.
            </p>
          </div>
        </Card>

        <div className="stack">
          <Card title="Controls">
            <Segmented
              label="Motion"
              value={running ? 'run' : 'stop'}
              options={[
                { value: 'run', label: 'Running' },
                { value: 'stop', label: 'Paused' },
              ]}
              onChange={(v) => setRunning(v === 'run')}
            />
            <Slider
              label="Replay speed"
              value={Math.log10(speed)}
              display={`${fmtNumber(speed, 3)}\u00d7`}
              min={1}
              max={3.4}
              step={0.02}
              onChange={(v) => setSpeed(Math.round(Math.pow(10, v)))}
              hint={`One full cycle takes ${fmtDuration(SCHULER_PERIOD / speed)} of real time.`}
            />
            <Slider
              label="Tunnel offset from the centre"
              value={chord}
              display={`${fmtNumber(chord, 2)} R`}
              min={0}
              max={0.92}
              step={0.01}
              onChange={setChord}
              hint={
                'Slide it anywhere. The train keeps perfect time with the satellite \u2014 the period does not depend on the route.'
              }
            />
            <Stats cols={2}>
              <Stat label="Elapsed" value={fmtDuration(shown)} />
              <Stat
                label="Cycles completed"
                value={fmtNumber(shown / SCHULER_PERIOD, 4)}
                color={COLORS.schuler}
              />
              <Stat label="Tunnel length" value={fmtLength(2 * Math.sqrt(1 - chord * chord) * R_EARTH, 3)} />
              <Stat label="Period, all three" value={fmtDuration(SCHULER_PERIOD, 4)} color={COLORS.schuler} />
            </Stats>
          </Card>

          <Card title="Why there was never another option">
            <div className="prose">
              <p>
                An Earth-sized gravitating ball hands you exactly two numbers: a length{' '}
                <M>{'R = '}</M> {fmtLength(R_EARTH, 4)} and an acceleration{' '}
                <M>{'g = '}</M> {fmtNumber(G0, 6)} m/s&sup2;. There is only one way to combine a
                length and an acceleration into a time:
              </p>
              <Eq>{'T \\sim \\sqrt{R/g}'}</Eq>
              <p>
                So any oscillator whose restoring force comes from the Earth&rsquo;s own gravity,
                acting over the Earth&rsquo;s own size, has to land within a factor of{' '}
                <M>{'2\\pi'}</M> of {fmtDuration(SCHULER_PERIOD)}. The satellite, the train and the
                pendulum are not three coincidences. They are three faces of the one number the
                Earth has to offer.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <Callout>
          <b>The tightest way to say it.</b> A Schuler-tuned instrument keeps time with a satellite
          in zero-altitude orbit. That is precisely why it holds the vertical: the local vertical at
          a point moving over the surface rotates at the orbital rate, so a vertical reference that
          is to track it without any outside help has no choice but to have the orbital period as
          its own.
        </Callout>
      </div>
    </>
  );
}

/* ---------------- scenes ---------------- */

function frame(canvas: HTMLCanvasElement) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return null;
  const { ctx, w, h } = prepared;
  return { ctx, w, h, cx: w / 2, cy: h / 2 - 8, r: Math.min(w, h - 40) * 0.36 };
}

function projectionAxis(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  r: number,
  x: number,
  color: string,
) {
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(cx - r, y);
  ctx.lineTo(cx + r, y);
  ctx.strokeStyle = 'rgba(190, 215, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  dot(ctx, cx + x, y, 4.5, color);
}

function drawOrbit(canvas: HTMLCanvasElement, phase: number) {
  const f = frame(canvas);
  if (!f) return;
  const { ctx, w, h, cx, cy, r } = f;
  paintEarth(ctx, cx, cy, r, { label: false });

  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  const x = Math.sin(phase) * (r + 4);
  const y = Math.cos(phase) * (r + 4);
  dot(ctx, cx + x, cy - y, 6, COLORS.info, 'rgba(7,11,20,0.9)');

  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cx + x, cy - y);
  ctx.lineTo(cx + x, h - 26);
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  projectionAxis(ctx, cx, h - 26, r + 4, x, COLORS.info);
  labelAt(ctx, w / 2, h - 9, 'shadow on a diameter', COLORS.dim, 'center');
}

function drawTrain(canvas: HTMLCanvasElement, phase: number, chord: number) {
  const f = frame(canvas);
  if (!f) return;
  const { ctx, w, h, cx, cy, r } = f;
  paintEarth(ctx, cx, cy, r, { label: false });

  const half = Math.sqrt(Math.max(0, 1 - chord * chord)) * r;
  const ty = cy - chord * r;

  ctx.beginPath();
  ctx.moveTo(cx - half, ty);
  ctx.lineTo(cx + half, ty);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();

  const x = Math.sin(phase) * half;
  ctx.beginPath();
  ctx.roundRect(cx + x - 9, ty - 5.5, 18, 11, 3);
  ctx.fillStyle = COLORS.short;
  ctx.fill();

  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cx + x, ty);
  ctx.lineTo(cx + x, h - 26);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  projectionAxis(ctx, cx, h - 26, r + 4, x, COLORS.short);
  labelAt(ctx, w / 2, h - 9, 'position along the tunnel', COLORS.dim, 'center');
}

function drawPendulum(canvas: HTMLCanvasElement, phase: number) {
  const f = frame(canvas);
  if (!f) return;
  const { ctx, w, h, cx, cy, r } = f;
  paintEarth(ctx, cx, cy, r, { label: false });

  // Negated so the bob leans the same way the satellite and the train travel.
  const theta = -TILT_MAX * Math.sin(phase);
  const pivotX = cx;
  const pivotY = cy - r;
  const bobX = pivotX - r * Math.sin(theta);
  const bobY = pivotY + r * Math.cos(theta);

  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(pivotX, cy);
  ctx.strokeStyle = 'rgba(190, 215, 255, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(bobX, bobY);
  ctx.strokeStyle = COLORS.schuler;
  ctx.lineWidth = 2;
  ctx.stroke();
  dot(ctx, pivotX, pivotY, 4.5, '#e3eaf9');
  dot(ctx, bobX, bobY, 6, COLORS.schuler, 'rgba(7,11,20,0.9)');

  const x = bobX - cx;
  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(bobX, bobY);
  ctx.lineTo(bobX, h - 26);
  ctx.strokeStyle = 'rgba(62, 224, 176, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  projectionAxis(ctx, cx, h - 26, r + 4, x, COLORS.schuler);
  labelAt(ctx, w / 2, h - 9, 'bob, swinging about the centre', COLORS.dim, 'center');
}

function drawStrip(canvas: HTMLCanvasElement, phase: number) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const { ctx, w } = prepared;
  const cx = w / 2;
  const half = w / 2 - 60;
  const u = Math.sin(phase);
  const rows = [
    { y: 30, color: COLORS.info, label: 'satellite', u },
    { y: 60, color: COLORS.short, label: 'train', u },
    { y: 90, color: COLORS.schuler, label: 'pendulum', u: pendulumOffset(phase) },
  ];

  for (const row of rows) {
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - half, row.y);
    ctx.lineTo(cx + half, row.y);
    ctx.strokeStyle = 'rgba(190, 215, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    labelAt(ctx, cx - half - 10, row.y, row.label, COLORS.dim, 'right');
    dot(ctx, cx + row.u * half, row.y, 5.5, row.color);
  }

  ctx.save();
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  ctx.moveTo(cx + u * half, 16);
  ctx.lineTo(cx + u * half, 104);
  ctx.strokeStyle = 'rgba(227, 234, 249, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  labelAt(ctx, cx, 118, 'one vertical line through all three markers, forever', COLORS.dim, 'center');
}
