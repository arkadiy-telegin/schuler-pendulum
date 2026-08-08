import { useRef, useState } from 'react';
import { Eq, M } from '../components/MathTex';
import { Callout, Card, Segmented, Slider, Stat, Stats, ViewHead } from '../components/ui';
import { G0, R_EARTH } from '../lib/constants';
import { fmtAngle, fmtLength, fmtNumber } from '../lib/format';
import { COLORS, dot, labelAt, paintEarth } from '../lib/palette';
import { logSlider, logSliderInverse } from '../lib/scale';
import { prepareCanvas, useAnimationFrame } from '../lib/useAnimationFrame';

const LEN_MIN = 0.05;
const LEN_MAX = 3 * R_EARTH;

export function CenterBob() {
  const [ratio, setRatio] = useState(0.55);
  const [orbiting, setOrbiting] = useState(true);
  const [accel, setAccel] = useState(1);
  const lambdaRef = useRef(0);
  const [lambdaShown, setLambdaShown] = useState(0);
  const mainRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<HTMLCanvasElement>(null);
  const acc = useRef(0);

  useAnimationFrame((dt) => {
    if (orbiting) lambdaRef.current = (lambdaRef.current + dt * 0.42) % (Math.PI * 2);
    if (mainRef.current) drawScene(mainRef.current, lambdaRef.current, ratio, false);
    if (zoomRef.current) drawScene(zoomRef.current, lambdaRef.current, ratio, true);
    acc.current += dt;
    if (acc.current > 0.12) {
      acc.current = 0;
      setLambdaShown(lambdaRef.current);
    }
  });

  const offset = R_EARTH - ratio * R_EARTH;
  const requiredTilt = ((1 - ratio) * accel) / G0;

  return (
    <>
      <ViewHead eyebrow="Module 2" title="Why the magic length is exactly R">
        Forget oscillations for a moment. Ask a purely geometric question: if the rod is to point
        along the local vertical, where does the bob have to be? Follow that point as the vehicle
        drives around the world.
      </ViewHead>

      <div className="grid two">
        <div className="stack">
          <Card
            title="Where the bob has to sit"
            note={<>pivot at {fmtNumber((lambdaShown * 180) / Math.PI, 3)}&deg; around the Earth</>}
            bodyClass="flush"
          >
            <div style={{ display: 'flex' }}>
              <div style={{ flex: 1, minWidth: 0 }} className="canvas-wrap">
                <canvas ref={mainRef} style={{ height: 440 }} />
                <div className="canvas-badge">true scale</div>
              </div>
              <div
                style={{
                  width: 210,
                  flex: 'none',
                  borderLeft: '1px solid var(--line-soft)',
                  background: 'var(--bg-soft)',
                }}
                className="canvas-wrap"
              >
                <canvas ref={zoomRef} style={{ height: 440 }} />
                <div className="canvas-badge">zoom on the centre</div>
              </div>
            </div>
          </Card>

          <Card title="The argument in three lines">
            <div className="prose">
              <p>
                Hold the rod along the local vertical. The bob then sits at distance{' '}
                <M>{'R - l'}</M> from the Earth&rsquo;s centre. As the vehicle drives to a new
                longitude <M>{'\\lambda'}</M>, the local vertical swings round with it, so that
                point sweeps out a circle of radius <M>{'|R - l|'}</M> &mdash; the dashed circle
                above.
              </p>
              <p>
                To stay on that circle the bob must be accelerated sideways at{' '}
                <M>{'(R - l)\\,\\ddot\\lambda'}</M>. The only sideways force available comes from
                the rod leaning off vertical by <M>{'\\theta'}</M>, which supplies{' '}
                <M>{'g\\theta'}</M>. So the tilt the bob is forced to adopt is
              </p>
              <Eq>{'\\theta = \\frac{(R-l)\\,\\ddot\\lambda}{g} = \\left(1 - \\frac{l}{R}\\right)\\frac{a}{g}'}</Eq>
              <p>
                At <M>{'l = R'}</M> the circle collapses to a single point &mdash; the Earth&rsquo;s
                centre &mdash; which does not move no matter where the vehicle goes. The bob has
                nowhere to be accelerated to, so it needs no tilt, so the vehicle&rsquo;s motion
                leaves no trace on the rod.                 <strong>That is the whole trick.</strong>
              </p>
            </div>
          </Card>
        </div>

        <div className="stack">
          <Card title="Controls">
            <Slider
              label="Pendulum length"
              value={logSliderInverse(ratio * R_EARTH, LEN_MIN, LEN_MAX)}
              display={`${fmtNumber(ratio, 4)} R`}
              min={0}
              max={1}
              step={0.0004}
              onChange={(u) => setRatio(logSlider(u, LEN_MIN, LEN_MAX) / R_EARTH)}
              hint={fmtLength(ratio * R_EARTH)}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4 }}>
              {[
                ['1 m', 1 / R_EARTH],
                ['0.3 R', 0.3],
                ['0.9 R', 0.9],
                ['0.999 R', 0.999],
                ['R', 1],
                ['1.4 R', 1.4],
              ].map(([label, r]) => (
                <button
                  key={label as string}
                  type="button"
                  className="btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setRatio(r as number)}
                >
                  {label}
                </button>
              ))}
            </div>
            <Segmented
              label="Vehicle"
              value={orbiting ? 'go' : 'stop'}
              options={[
                { value: 'go', label: 'Driving' },
                { value: 'stop', label: 'Parked' },
              ]}
              onChange={(v) => setOrbiting(v === 'go')}
            />
            <Slider
              label="Reference acceleration"
              value={accel}
              display={`${fmtNumber(accel, 2)} m/s\u00b2`}
              min={0.05}
              max={5}
              step={0.05}
              onChange={setAccel}
              hint="Used only for the required-tilt figure below."
            />
          </Card>

          <Card title="Numbers">
            <Stats cols={1}>
              <Stat
                label="Radius of the hang-point circle"
                value={fmtLength(Math.abs(offset), 4)}
                note={
                  <>
                    <M>{'|R - l|'}</M> &mdash; collapses to zero only at l = R
                  </>
                }
                color={ratio === 1 ? COLORS.schuler : COLORS.long}
              />
              <Stat
                label={`Tilt forced by ${fmtNumber(accel, 2)} m/s\u00b2`}
                value={fmtAngle(requiredTilt)}
                note={<M>{'\\theta = (1 - l/R)\\,a/g'}</M>}
                color={Math.abs(requiredTilt) < 1e-7 ? COLORS.schuler : COLORS.long}
              />
              <Stat
                label="Error after a 1 hour drive at that acceleration"
                value={fmtLength(Math.abs(requiredTilt) * R_EARTH, 3)}
                note="tilt of the vertical reference, expressed as a position error on the ground"
                color={COLORS.muted}
              />
            </Stats>
          </Card>

          <Callout>
            <b>Try 0.999&nbsp;R.</b> In the main view the bob looks pinned to the centre. The zoom
            panel shows it is still tracing a circle {fmtLength(Math.abs(R_EARTH * 0.001))} across.
            Tuning to a part in a thousand buys you a thousandfold reduction in acceleration
            sensitivity, and nothing more &mdash; the null is sharp but not free.
          </Callout>
        </div>
      </div>
    </>
  );
}

function drawScene(canvas: HTMLCanvasElement, lambda: number, ratio: number, zoom: boolean) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const { ctx, w, h } = prepared;

  const offsetR = 1 - ratio; // signed bob radius, in units of R
  const absOff = Math.abs(offsetR);
  const tuned = absOff < 1e-9;
  const color = tuned ? COLORS.schuler : COLORS.long;

  const cx = w / 2;
  const cy = h / 2;
  const pivotX = Math.sin(lambda);
  const pivotY = Math.cos(lambda);
  const bobX = offsetR * pivotX;
  const bobY = offsetR * pivotY;

  const crossHair = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy);
    ctx.lineTo(cx + 6, cy);
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx, cy + 6);
    ctx.strokeStyle = 'rgba(200, 222, 255, 0.75)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  };

  const locus = (radiusPx: number) => {
    if (radiusPx <= 0.6) return;
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
    const flip = offsetR < 0 ? Math.PI : 0;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, -Math.PI / 2 + flip, lambda - Math.PI / 2 + flip);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  };

  if (!zoom) {
    const scale = (Math.min(w, h) / 2 - 16) / Math.max(1.3, absOff + 0.3);
    paintEarth(ctx, cx, cy, scale, { label: false });
    crossHair();
    locus(absOff * scale);

    ctx.beginPath();
    ctx.moveTo(cx + pivotX * scale, cy - pivotY * scale);
    ctx.lineTo(cx + bobX * scale, cy - bobY * scale);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.stroke();

    dot(ctx, cx + pivotX * scale, cy - pivotY * scale, 5, '#e3eaf9');
    labelAt(
      ctx,
      cx + pivotX * scale * 1.17,
      cy - pivotY * scale * 1.17,
      'vehicle',
      'rgba(220, 232, 255, 0.7)',
      'center',
    );
    dot(ctx, cx + bobX * scale, cy - bobY * scale, 6, color, 'rgba(7,11,20,0.9)');
    labelAt(ctx, cx + 10, cy + 13, "Earth's centre", 'rgba(190, 215, 255, 0.5)');
    return;
  }

  // Zoomed panel: frame the hang-point circle itself, whatever size it is.
  const halfWidth = Math.max(absOff, 4e-8) * 1.6; // in units of R
  const scale = (Math.min(w, h) / 2 - 52) / halfWidth;
  crossHair();
  locus(absOff * scale);

  const bx = cx + bobX * scale;
  const by = cy - bobY * scale;
  // The pivot is far outside this frame, so show the rod as a short stub
  // pointing towards it along the local vertical.
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + pivotX * 26, by - pivotY * 26);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  dot(ctx, bx, by, 6, color, 'rgba(7,11,20,0.9)');

  // Captions sit at the top: the badge overlay owns the bottom-left corner.
  labelAt(
    ctx,
    w / 2,
    18,
    tuned ? 'the locus is a single point' : `locus \u00f8 ${fmtLength(2 * absOff * R_EARTH, 3)}`,
    tuned ? COLORS.schuler : COLORS.muted,
    'center',
  );
  labelAt(
    ctx,
    w / 2,
    34,
    `field of view ${fmtLength(2 * halfWidth * R_EARTH, 2)}`,
    COLORS.dim,
    'center',
  );
}
