import { useMemo, useState } from 'react';
import { Chart, type Curve } from '../components/Chart';
import { Eq, M } from '../components/MathTex';
import { Callout, Card, Slider, Stat, Stats, ViewHead } from '../components/ui';
import { ARCMIN, ARCSEC, G0, R_EARTH, SCHULER_PERIOD } from '../lib/constants';
import { fmtAngle, fmtDuration, fmtLength, fmtNumber } from '../lib/format';
import { COLORS } from '../lib/palette';
import { accelSensitivity, naturalPeriod, tiltResponse, tuningTolerance } from '../lib/pendulum';
import { logSlider, logSliderInverse } from '../lib/scale';

const L_LO = 0.02;
const L_HI = 1.2e8;
const Y_LO = 1e-6;
const Y_HI = 1e4;

const BODE_LENGTHS = [
  { l: 1, color: COLORS.short, label: '1 m' },
  { l: 100_000, color: '#f97316', label: '100 km' },
  { l: 0.5 * R_EARTH, color: COLORS.info, label: '0.5 R' },
  { l: 0.9 * R_EARTH, color: COLORS.long, label: '0.9 R' },
  { l: 1.5 * R_EARTH, color: COLORS.danger, label: '1.5 R' },
];

function shortLength(v: number): string {
  if (v >= 1e6) return `${Number((v / 1e6).toPrecision(2))} Mm`;
  if (v >= 1000) return `${Number((v / 1000).toPrecision(2))} km`;
  if (v >= 1) return `${Number(v.toPrecision(2))} m`;
  return `${Number((v * 100).toPrecision(2))} cm`;
}

export function Sensitivity() {
  const [ratio, setRatio] = useState(0.9);
  const [damping, setDamping] = useState(0.05);
  const [tiltBudget, setTiltBudget] = useState(60); // arcseconds
  const [accel, setAccel] = useState(1);

  const length = ratio * R_EARTH;

  /** Steady tilt per unit acceleration, swept across every plausible length. */
  const dcCurve = useMemo<Array<[number, number]>>(() => {
    const pts: Array<[number, number]> = [];
    const n = 900;
    for (let i = 0; i <= n; i++) {
      const l = L_LO * Math.pow(L_HI / L_LO, i / n);
      pts.push([l, Math.abs(accelSensitivity(l)) / ARCMIN]);
    }
    // The dip at l = R is infinitely narrow on a log axis, so resolve it by hand.
    for (let e = 1; e <= 9; e++) {
      const d = Math.pow(10, -e);
      pts.push([R_EARTH * (1 - d), (Math.abs(d) / G0) / ARCMIN]);
      pts.push([R_EARTH * (1 + d), (Math.abs(d) / G0) / ARCMIN]);
    }
    pts.push([R_EARTH, Y_LO * 0.2]);
    pts.sort((a, b) => a[0] - b[0]);
    return pts;
  }, []);

  const linearCurve = useMemo<Array<[number, number]>>(() => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 200; i++) {
      const r = (i / 200) * 2;
      pts.push([r, ((1 - r) * accel) / G0 / ARCMIN]);
    }
    return pts;
  }, [accel]);

  const bodeCurves = useMemo<Curve[]>(() => {
    const make = (l: number, color: string): Curve => {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 400; i++) {
        const period = 1 * Math.pow(1e5, i / 400);
        const w = (2 * Math.PI) / period;
        pts.push([period, tiltResponse(l, damping, w) / ARCMIN]);
      }
      return { color, points: pts };
    };
    return BODE_LENGTHS.map((b) => make(b.l, b.color));
  }, [damping]);

  const userSens = Math.abs(accelSensitivity(length));
  const tolerance = tuningTolerance(tiltBudget * ARCSEC, accel);

  return (
    <>
      <ViewHead eyebrow="Module 3" title="How sharp is the null, really?">
        The Schuler condition is a zero in a transfer function. Zeros in physical systems are never
        perfect, so the useful question is not &ldquo;does it work?&rdquo; but &ldquo;how accurately
        do I have to tune it, and what does mistuning cost me?&rdquo;
      </ViewHead>

      <div className="grid halves">
        <Card
          title="Acceleration sensitivity against length"
          note={'steady tilt per 1 m/s\u00b2, both axes logarithmic'}
          bodyClass="tight"
        >
          <Chart
            height={300}
            xLog
            yLog
            xRange={[L_LO, L_HI]}
            yRange={[Y_LO, Y_HI]}
            xLabel="pendulum length l"
            yLabel={'tilt per m/s\u00b2  (arcmin)'}
            xTickFormat={shortLength}
            curves={[{ color: COLORS.info, points: dcCurve, width: 2 }]}
            markers={[
              { x: R_EARTH, color: COLORS.schuler, label: 'l = R' },
              { x: 1, color: COLORS.short, label: '1 m' },
              { x: length, color: COLORS.long, label: 'yours' },
            ]}
          />
        </Card>

        <Card
          title="The same thing without the logarithm"
          note="signed tilt, linear axes"
          bodyClass="tight"
        >
          <Chart
            height={300}
            xRange={[0, 2]}
            yRange={[(-accel / G0 / ARCMIN) * 1.05, (accel / G0 / ARCMIN) * 1.05]}
            xLabel="l / R"
            yLabel="steady tilt (arcmin)"
            xTickFormat={(v) => Number(v.toFixed(2)).toString()}
            curves={[{ color: COLORS.info, points: linearCurve, width: 2 }]}
            markers={[
              { x: 1, color: COLORS.schuler, label: 'l = R' },
              { x: ratio, color: COLORS.long, label: 'yours' },
            ]}
          />
        </Card>
      </div>

      <div className="grid two" style={{ marginTop: 16 }}>
        <Card
          title="Response to oscillatory forcing"
          note="each length resonates at its own natural period"
          bodyClass="tight"
        >
          <Chart
            height={300}
            xLog
            yLog
            xRange={[1, 1e5]}
            yRange={[1e-4, 1e6]}
            xLabel="period of the forcing"
            yLabel={'tilt per m/s\u00b2  (arcmin)'}
            xTickFormat={(v) => fmtDuration(v, 1)}
            curves={bodeCurves}
            markers={[
              { x: SCHULER_PERIOD, color: COLORS.schuler, label: '84.4 min' },
              ...BODE_LENGTHS.map((b) => ({
                x: naturalPeriod(b.l),
                color: b.color,
                label: b.label,
              })),
            ]}
          />
        </Card>

        <div className="stack">
          <Card title="Your pendulum">
            <Slider
              label="Length"
              value={logSliderInverse(length, 0.05, 4 * R_EARTH)}
              display={`${fmtNumber(ratio, 5)} R`}
              min={0}
              max={1}
              step={0.0002}
              onChange={(u) => setRatio(logSlider(u, 0.05, 4 * R_EARTH) / R_EARTH)}
              hint={fmtLength(length)}
            />
            <Slider
              label={'Damping \u03b6'}
              value={damping}
              display={fmtNumber(damping, 2)}
              min={0.005}
              max={0.5}
              step={0.005}
              onChange={setDamping}
              hint="Sets how tall the resonant peaks are; it does not move the null."
            />
            <Stats cols={2}>
              <Stat
                label="Mistuning"
                value={`${fmtNumber(Math.abs(1 - ratio) * 100, 3)} %`}
                note={`${fmtLength(Math.abs(1 - ratio) * R_EARTH, 3)} away from R`}
                color={COLORS.long}
              />
              <Stat
                label="Natural period"
                value={fmtDuration(naturalPeriod(length))}
                note={`Schuler is ${fmtDuration(SCHULER_PERIOD)}`}
              />
              <Stat
                label={`Tilt at ${fmtNumber(accel, 2)} m/s\u00b2`}
                value={fmtAngle(userSens * accel)}
                color={COLORS.long}
              />
              <Stat
                label="As a ground error"
                value={fmtLength(userSens * accel * R_EARTH, 3)}
                note="tilt of the vertical, mapped onto the surface"
              />
            </Stats>
          </Card>

          <Card title="Tuning budget">
            <Slider
              label="Tilt you can tolerate"
              value={logSliderInverse(tiltBudget, 0.1, 3600)}
              display={fmtAngle(tiltBudget * ARCSEC)}
              min={0}
              max={1}
              step={0.002}
              onChange={(u) => setTiltBudget(logSlider(u, 0.1, 3600))}
            />
            <Slider
              label="Worst-case acceleration"
              value={accel}
              display={`${fmtNumber(accel, 2)} m/s\u00b2`}
              min={0.05}
              max={10}
              step={0.05}
              onChange={setAccel}
              hint={`${fmtNumber(accel / G0, 2)} g`}
            />
            <Stats cols={2}>
              <Stat
                label="Required accuracy on l"
                value={`${fmtNumber(tolerance * 100, 3)} %`}
                color={COLORS.schuler}
              />
              <Stat
                label="In actual metres"
                value={fmtLength(tolerance * R_EARTH, 3)}
                note="how far l may stray from R"
                color={COLORS.schuler}
              />
            </Stats>
          </Card>
        </div>
      </div>

      <div className="grid halves" style={{ marginTop: 16 }}>
        <Card title="Reading the charts">
          <div className="prose">
            <p>Steady tilt under sustained acceleration comes straight from the linear equation:</p>
            <Eq>{'\\frac{\\theta}{a} = \\frac{1}{g}\\left(1 - \\frac{l}{R}\\right)'}</Eq>
            <p>
              On the log-log plot this is a nearly flat line at{' '}
              <M>{'1/g \\approx 0.1\\ \\mathrm{rad}'}</M> per <M>{'\\mathrm{m/s^2}'}</M> for every
              short pendulum &mdash; a 1 m pendulum and a 100 km pendulum are equally useless as
              vertical references, because both are far shorter than R. The curve only does anything
              interesting in the last decade before R, where it plunges through zero.
            </p>
            <p>
              Under oscillatory forcing the full transfer function is
            </p>
            <Eq>
              {
                '\\frac{\\theta(s)}{a(s)} = \\frac{1 - l/R}{l\\,s^{2} + b\\,s + g},\\qquad b = 2\\zeta\\sqrt{lg}'
              }
            </Eq>
            <p>
              The denominator produces the resonant peak each curve shows at its own natural period{' '}
              <M>{'2\\pi\\sqrt{l/g}'}</M>. The numerator is the Schuler zero, and it does not depend
              on frequency at all. That matters: <strong>tuning to R kills the response to
              acceleration at every frequency simultaneously</strong>, not just to slow manoeuvres.
            </p>
          </div>
        </Card>

        <Card title="Why this is buildable">
          <div className="prose">
            <p>
              The tuning budget above usually surprises people. Asking for{' '}
              {fmtAngle(tiltBudget * ARCSEC)} of tilt under {fmtNumber(accel, 2)}&nbsp;m/s&sup2;
              needs the effective length correct to{' '}
              <strong>{fmtNumber(tolerance * 100, 3)}&nbsp;%</strong> &mdash; which is{' '}
              {fmtLength(tolerance * R_EARTH, 3)} of slop on a 6371&nbsp;km lever arm.
            </p>
            <p>
              Nobody builds the lever arm, of course. In a real instrument the &ldquo;length&rdquo;
              is a feedback gain, and setting a gain to a fraction of a percent is routine
              electronics. Schuler&rsquo;s insight was not that you could build a 6371&nbsp;km
              pendulum &mdash; it was that you only need to <em>behave</em> like one, and behaving
              like one means matching a single number: a period of {fmtDuration(SCHULER_PERIOD)}.
            </p>
          </div>
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Callout>
          <b>The zero is in the numerator, the period is in the denominator.</b> They are set by the
          same parameter, which is why one condition buys both properties. Module 4 shows the same
          algebra appearing inside a real inertial navigator, where <M>{'l'}</M> is replaced by a
          loop gain.
        </Callout>
      </div>
    </>
  );
}
