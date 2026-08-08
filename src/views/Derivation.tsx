import type { ReactNode } from 'react';
import { Eq, M } from '../components/MathTex';
import { Callout, Card, ViewHead } from '../components/ui';
import { G0, R_EARTH, SCHULER_OMEGA, SCHULER_PERIOD } from '../lib/constants';
import { fmtDuration, fmtLength, fmtNumber } from '../lib/format';

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="step">
      <div className="step-num">{n}</div>
      <div className="step-title">{title}</div>
      <div className="step-rail" />
      <div className="step-body prose">{children}</div>
    </div>
  );
}

export function Derivation() {
  return (
    <>
      <ViewHead eyebrow="Module 6" title="The derivation, with nothing skipped">
        Ten steps from &ldquo;a weight on a stick&rdquo; to the Schuler condition. Nothing here is
        harder than a dot product; the only real subtlety is being careful about which vertical you
        are measuring against.
      </ViewHead>

      <div className="grid two">
        <Card title="From Newton to Schuler">
          <Step n={1} title="Set up the two angles">
            <p>
              An Earth of radius <M>{'R'}</M>, centre <M>{'O'}</M>, with gravity of magnitude{' '}
              <M>{'g'}</M> pointing at <M>{'O'}</M>. A pendulum of length <M>{'l'}</M> hangs from a
              pivot that slides along the surface. Two angles, both measured from one fixed
              direction in inertial space:
            </p>
            <ul>
              <li>
                <M>{'\\lambda'}</M> &mdash; the angular position of the pivot about <M>{'O'}</M>.
                The vehicle&rsquo;s ground speed is <M>{'v = R\\dot\\lambda'}</M> and its horizontal
                acceleration is <M>{'a = R\\ddot\\lambda'}</M>.
              </li>
              <li>
                <M>{'\\varphi'}</M> &mdash; the direction the rod points.
              </li>
            </ul>
            <p>
              The quantity we actually care about is the difference,{' '}
              <M>{'\\theta = \\varphi - \\lambda'}</M>: the rod&rsquo;s tilt away from the{' '}
              <strong>local vertical at the pivot</strong>. Holding the vertical means{' '}
              <M>{'\\theta = 0'}</M>. The trap in this problem is that the local vertical is itself
              rotating, at rate <M>{'\\dot\\lambda'}</M>, so <M>{'\\theta'}</M> is measured against a
              moving reference.
            </p>
          </Step>

          <Step n={2} title="Write down four unit vectors">
            <p>At the pivot, pointing up and pointing forward:</p>
            <Eq plain>
              {
                '\\hat r = (\\sin\\lambda,\\ \\cos\\lambda), \\qquad \\hat t = (\\cos\\lambda,\\ -\\sin\\lambda)'
              }
            </Eq>
            <p>And along the rod, and perpendicular to it:</p>
            <Eq plain>
              {
                '\\hat u = -(\\sin\\varphi,\\ \\cos\\varphi), \\qquad \\hat e = (\\cos\\varphi,\\ -\\sin\\varphi)'
              }
            </Eq>
            <p>Three dot products are worth having ready, and all three reduce to the tilt angle:</p>
            <Eq plain>
              {
                '\\hat t\\cdot\\hat e = \\cos\\theta, \\qquad \\hat r\\cdot\\hat e = -\\sin\\theta, \\qquad \\hat u\\cdot\\hat e = 0'
              }
            </Eq>
          </Step>

          <Step n={3} title="Locate the pivot and the bob">
            <Eq plain>{'P = R\\,\\hat r, \\qquad B = P + l\\,\\hat u'}</Eq>
            <p>
              Note the range this covers. With <M>{'l < R'}</M> the bob hangs above the centre; with{' '}
              <M>{'l = R'}</M> it is at the centre; with <M>{'l > R'}</M> it is past it, on the other
              side.
            </p>
          </Step>

          <Step n={4} title="Differentiate twice">
            <p>The pivot is going round a circle of radius R, so it has tangential and centripetal parts:</p>
            <Eq plain>{'\\ddot P = R\\ddot\\lambda\\,\\hat t - R\\dot\\lambda^{2}\\,\\hat r'}</Eq>
            <p>
              The rod direction turns at <M>{'\\dot\\varphi'}</M>, giving the usual angular and
              centripetal pieces:
            </p>
            <Eq plain>{'\\ddot{\\hat u} = -\\ddot\\varphi\\,\\hat e - \\dot\\varphi^{2}\\,\\hat u'}</Eq>
            <Eq plain>
              {'\\ddot B = \\ddot P - l\\ddot\\varphi\\,\\hat e - l\\dot\\varphi^{2}\\,\\hat u'}
            </Eq>
          </Step>

          <Step n={5} title="Project Newton's law perpendicular to the rod">
            <p>
              A rigid rod can only push or pull along its own length, so the tension is entirely
              along <M>{'\\hat u'}</M>. Dotting the equation of motion with <M>{'\\hat e'}</M>{' '}
              eliminates it without ever having to compute it:
            </p>
            <Eq plain>{'\\ddot B\\cdot\\hat e = \\mathbf{g}\\cdot\\hat e'}</Eq>
            <p>
              For the gravity term, note first that <M>{'B\\cdot\\hat e = -R\\sin\\theta'}</M>: the
              rod contributes nothing, because it is perpendicular to <M>{'\\hat e'}</M> by
              construction. Then the useful component of gravity is the same{' '}
              <M>{'g\\sin\\theta'}</M> under either standard idealisation &mdash; a uniform field{' '}
              <M>{'-g\\hat r'}</M>, or the interior field of a uniform-density Earth{' '}
              <M>{'-(g/R)\\,B'}</M>. It is reassuring that the answer does not hinge on which one you
              pick.
            </p>
            <Eq plain>{'\\mathbf{g}\\cdot\\hat e = g\\sin\\theta'}</Eq>
          </Step>

          <Step n={6} title="Assemble">
            <p>
              Substituting <M>{'\\ddot P\\cdot\\hat e = R\\ddot\\lambda\\cos\\theta + R\\dot\\lambda^{2}\\sin\\theta'}</M>:
            </p>
            <Eq plain>
              {
                'l\\ddot\\varphi = R\\ddot\\lambda\\cos\\theta + R\\dot\\lambda^{2}\\sin\\theta - g\\sin\\theta'
              }
            </Eq>
            <p>
              Now change variable to the tilt, using{' '}
              <M>{'\\ddot\\varphi = \\ddot\\theta + \\ddot\\lambda'}</M>. This is the step that makes
              everything fall out:
            </p>
            <Eq>
              {
                'l\\,\\ddot\\theta = (R\\cos\\theta - l)\\,\\ddot\\lambda + R\\dot\\lambda^{2}\\sin\\theta - g\\sin\\theta'
              }
            </Eq>
            <p>
              This is exact, and it is what the simulation integrates. Notice that the vehicle term
              has already acquired the factor <M>{'(R\\cos\\theta - l)'}</M>.
            </p>
          </Step>

          <Step n={7} title="Linearise">
            <p>
              For small tilt, <M>{'\\cos\\theta\\to 1'}</M> and <M>{'\\sin\\theta\\to\\theta'}</M>.
              The centripetal term carries a factor <M>{'R\\dot\\lambda^{2} = v^{2}/R'}</M>, which
              even at 300 m/s is only 0.014 m/s&sup2; against <M>{'g'}</M> &mdash; it slightly
              softens the effective gravity and nothing more. Dropping it:
            </p>
            <Eq>{'l\\,\\ddot\\theta + g\\,\\theta = (R - l)\\,\\ddot\\lambda'}</Eq>
            <p>
              Everything the vehicle does is on the right-hand side, and it arrives multiplied by{' '}
              <M>{'(R - l)'}</M>.
            </p>
          </Step>

          <Step n={8} title="Read off the Schuler condition">
            <p>
              Choose <M>{'l = R'}</M>. The forcing term is identically zero, for any manoeuvre
              whatsoever, and what remains is an unforced oscillator:
            </p>
            <Eq>{'\\ddot\\theta + \\frac{g}{R}\\,\\theta = 0'}</Eq>
            <Eq>
              {
                '\\omega_s = \\sqrt{\\frac{g}{R}}, \\qquad T_s = 2\\pi\\sqrt{\\frac{R}{g}} \\approx 84.4\\ \\text{min}'
              }
            </Eq>
            <p>
              This is the whole of Schuler&rsquo;s 1923 result. Nothing was assumed about the
              vehicle&rsquo;s speed, its route, or how violently it manoeuvres.
            </p>
          </Step>

          <Step n={9} title="Price the mistuning">
            <p>
              Off the tuning point, hold a steady acceleration <M>{'a = R\\ddot\\lambda'}</M> and set{' '}
              <M>{'\\ddot\\theta = 0'}</M>:
            </p>
            <Eq>{'\\theta_{\\text{ss}} = \\frac{(R-l)}{R}\\cdot\\frac{a}{g} = \\left(1 - \\frac{l}{R}\\right)\\frac{a}{g}'}</Eq>
            <p>
              The sensitivity is proportional to the <em>fractional</em> mistuning, not to the
              absolute length error. That is what makes the idea practical: a 0.1&nbsp;% error in{' '}
              <M>{'l'}</M> is a 6.4&nbsp;km discrepancy, and it still buys you a thousandfold
              rejection of acceleration.
            </p>
          </Step>

          <Step n={10} title="Turn the rod into a feedback loop">
            <p>Divide the linear equation by <M>{'l'}</M> and group the vehicle terms:</p>
            <Eq>
              {
                '\\ddot\\theta + \\frac{g}{l}\\,\\theta = a\\left(\\frac{1}{l} - \\frac{1}{R}\\right)'
              }
            </Eq>
            <p>
              Only the reciprocal length appears. An inertial platform torqued at{' '}
              <M>{'k\\,\\delta v'}</M> produces exactly this equation with <M>{'k'}</M> in place of{' '}
              <M>{'1/l'}</M> &mdash; so setting a gain to <M>{'1/R'}</M> is mechanically equivalent
              to building a pendulum that reaches the centre of the Earth. Module 4 runs that loop.
            </p>
          </Step>
        </Card>

        <div className="stack">
          <Card title="Two limiting cases, as a check">
            <div className="prose">
              <p>
                <strong>A very short pendulum,</strong> <M>{'l \\ll R'}</M>. The steady tilt becomes{' '}
                <M>{'\\theta \\to a/g'}</M>: it leans back by exactly the amount that makes the rod
                line up with the apparent gravity in the vehicle&rsquo;s frame. That is not a broken
                vertical reference &mdash; it is a working <em>accelerometer</em>. The two
                instruments are the same object at opposite ends of one parameter.
              </p>
              <p>
                <strong>An infinitely long pendulum,</strong> <M>{'l \\to \\infty'}</M>, which is a
                rod so long it simply holds a fixed direction in space. Then{' '}
                <M>{'\\ddot\\theta \\to -a/R'}</M>, or <M>{'\\dot\\theta = -v/R'}</M>: the rod holds
                still while the local vertical rotates out from under it at the transport rate. Also
                correct, and also useless as a vertical reference.
              </p>
              <p>
                Schuler tuning is the single point between these two failures where the instrument
                stops tracking apparent gravity and stops ignoring the Earth&rsquo;s curvature, and
                instead does the one thing you want.
              </p>
            </div>
          </Card>

          <Card title="The numbers">
            <div className="prose">
              <Eq plain>
                {`\\omega_s = \\sqrt{\\tfrac{${fmtNumber(G0, 6)}}{${R_EARTH.toExponential(4)}}} = ${SCHULER_OMEGA.toExponential(4)}\\ \\mathrm{s^{-1}}`}
              </Eq>
              <Eq plain>
                {`T_s = \\frac{2\\pi}{\\omega_s} = ${SCHULER_PERIOD.toFixed(1)}\\ \\mathrm{s} = ${(SCHULER_PERIOD / 60).toFixed(2)}\\ \\mathrm{min}`}
              </Eq>
              <p>
                Using the mean radius {fmtLength(R_EARTH, 4)} and standard gravity. Take the
                equatorial radius and equatorial gravity instead and you get{' '}
                {fmtDuration(2 * Math.PI * Math.sqrt(6378137 / 9.7803), 4)}, which is why you will
                see the period quoted anywhere between 84.4 and 84.6 minutes.
              </p>
            </div>
          </Card>

          <Card title="What this treatment leaves out">
            <div className="prose">
              <p>
                Everything above is a single-axis, non-rotating-Earth picture, which is the right
                place to start and is enough for all the intuition. A working navigator has to deal
                with three more things:
              </p>
              <ul>
                <li>
                  <strong>Earth rate.</strong> The platform must also be torqued at{' '}
                  <M>{'\\Omega_\\oplus'}</M>, and the two horizontal channels couple through
                  Coriolis terms. The result is that the pure Schuler oscillation splits into
                  slightly separated modes, and a 24-hour beat appears on top of the 84.4-minute
                  one.
                </li>
                <li>
                  <strong>The vertical channel.</strong> Along the vertical, the same feedback that
                  stabilises the horizontal channels is <em>unstable</em>: errors grow as{' '}
                  <M>{'e^{\\omega_s t}'}</M>. Altitude always has to come from a barometer or GPS.
                </li>
                <li>
                  <strong>A non-spherical Earth.</strong> The correct gain uses the local radii of
                  curvature of the ellipsoid, which differ north-south and east-west by about
                  0.7&nbsp;%.
                </li>
              </ul>
            </div>
          </Card>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <Callout>
          <b>One sentence.</b> Tilt the rod away from the local vertical by <M>{'\\theta'}</M>; the
          vehicle drives that tilt through <M>{'(R-l)\\ddot\\lambda'}</M>; make{' '}
          <M>{'l = R'}</M> and the driving term is gone, leaving an oscillator whose period,{' '}
          {fmtDuration(SCHULER_PERIOD)}, is the natural clock of the Earth itself.
        </Callout>
      </div>
    </>
  );
}
