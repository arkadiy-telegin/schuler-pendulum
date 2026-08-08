import { G0, R_EARTH } from './constants';
import { driveAccel, type DriveConfig } from './drive';
import { Rk4, type Derivative } from './ode';

/**
 * Single-axis error model of a gyro-stabilised inertial navigator.
 *
 * The platform is torqued at a rate proportional to its own computed velocity
 * in order to stay level as the vehicle travels. Write that gain as
 * k = 1/R', where R' is the radius the mechanisation assumes. With
 *
 *   phi = platform tilt error        dv = velocity error      dx = position error
 *   b   = accelerometer bias         eps = gyro drift rate    v = true ground speed
 *
 *   phi' = v*(1/R - k) - k*dv + eps
 *   dv'  = g*phi + b
 *   dx'  = dv
 *
 * Eliminating dv gives a second-order equation with exactly the same shape as
 * the pendulum's:
 *
 *   phi'' + (g*k)*phi = a*(1/R - k) - b*k
 *
 * so a single choice, k = 1/R, simultaneously (a) makes the loop immune to the
 * vehicle's acceleration a, and (b) sets its natural period to 2*pi*sqrt(R/g).
 * The loop gain 1/R' plays precisely the role of 1/l in the pendulum.
 */

export interface InsChannel {
  id: string;
  label: string;
  color: string;
  /** Loop gain k = 1/R', in 1/m. Zero means no levelling feedback at all. */
  loopGain: number;
  enabled: boolean;
}

export interface InsErrors {
  /** Accelerometer bias, m/s^2. */
  accelBias: number;
  /** Gyro drift rate, rad/s. */
  gyroDrift: number;
  /** Initial platform misalignment, rad. */
  initialTilt: number;
  /** Initial velocity error, m/s. */
  initialVelError: number;
}

export const SCHULER_GAIN = 1 / R_EARTH;

const SPEED = 0;
const FIRST_CHANNEL = 1;
const CHANNEL_DIM = 3;

export class InsWorld {
  t = 0;
  y: Float64Array;

  private channels: InsChannel[];
  private errors: InsErrors;
  private drive: DriveConfig;
  private gains: Float64Array;
  private readonly integrator: Rk4;
  private readonly deriv: Derivative;

  constructor(channels: InsChannel[], errors: InsErrors, drive: DriveConfig) {
    this.channels = channels;
    this.errors = errors;
    this.drive = drive;
    this.gains = new Float64Array(channels.map((c) => c.loopGain));
    const dim = FIRST_CHANNEL + CHANNEL_DIM * channels.length;
    this.y = new Float64Array(dim);
    this.integrator = new Rk4(dim);

    this.deriv = (t, y, out) => {
      const v = y[SPEED];
      out[SPEED] = driveAccel(this.drive, t);
      const { accelBias, gyroDrift } = this.errors;
      for (let i = 0; i < this.gains.length; i++) {
        const k = this.gains[i];
        const j = FIRST_CHANNEL + CHANNEL_DIM * i;
        const phi = y[j];
        const dv = y[j + 1];
        out[j] = v * (1 / R_EARTH - k) - k * dv + gyroDrift;
        out[j + 1] = G0 * phi + accelBias;
        out[j + 2] = dv;
      }
    };

    this.reset();
  }

  update(channels: InsChannel[], errors: InsErrors, drive: DriveConfig) {
    this.channels = channels;
    this.errors = errors;
    this.drive = drive;
    for (let i = 0; i < channels.length; i++) this.gains[i] = channels[i].loopGain;
  }

  reset() {
    this.t = 0;
    this.y.fill(0);
    for (let i = 0; i < this.channels.length; i++) {
      const j = FIRST_CHANNEL + CHANNEL_DIM * i;
      this.y[j] = this.errors.initialTilt;
      this.y[j + 1] = this.errors.initialVelError;
    }
  }

  advance(simSeconds: number, maxSubsteps = 2000) {
    if (simSeconds <= 0) return;
    let fastest = Infinity;
    for (let i = 0; i < this.gains.length; i++) {
      if (!this.channels[i].enabled || this.gains[i] <= 0) continue;
      fastest = Math.min(fastest, (2 * Math.PI) / Math.sqrt(G0 * this.gains[i]));
    }
    // Capped well below the shortest feature in any drive profile so the
    // vehicle's manoeuvres are integrated faithfully, not just the loop.
    let dt = Number.isFinite(fastest) ? Math.min(fastest / 200, 4) : 4;
    let steps = Math.ceil(simSeconds / dt);
    if (steps > maxSubsteps) steps = maxSubsteps;
    dt = simSeconds / steps;
    for (let s = 0; s < steps; s++) {
      this.integrator.step(this.deriv, this.t, this.y, dt);
      this.t += dt;
    }
  }

  get speed() {
    return this.y[SPEED];
  }

  tilt(i: number) {
    return this.y[FIRST_CHANNEL + CHANNEL_DIM * i];
  }

  velError(i: number) {
    return this.y[FIRST_CHANNEL + CHANNEL_DIM * i + 1];
  }

  posError(i: number) {
    return this.y[FIRST_CHANNEL + CHANNEL_DIM * i + 2];
  }
}

/* ---------- closed-form results for the readouts ---------- */

/** Natural period of the levelling loop, seconds (Infinity when k = 0). */
export function loopPeriod(loopGain: number): number {
  if (loopGain <= 0) return Infinity;
  return (2 * Math.PI) / Math.sqrt(G0 * loopGain);
}

/** How strongly vehicle acceleration leaks into tilt: |1/R - k| / (g*k). */
export function accelLeak(loopGain: number): number {
  if (loopGain <= 0) return Infinity;
  return Math.abs(1 / R_EARTH - loopGain) / (G0 * loopGain);
}

/**
 * For a perfectly tuned loop, position error stays on a bounded oscillation
 * about a straight line. These are the classical amplitudes.
 */
export function tunedPositionAmplitude(errors: InsErrors): number {
  const { accelBias, initialTilt, initialVelError, gyroDrift } = errors;
  // phi(t) = -b/g + A*cos(w t) + B*sin(w t), and dx oscillates with amplitude
  // (g/w^2)*sqrt(A^2 + B^2) = R*sqrt(A^2 + B^2).
  const w = Math.sqrt(G0 / R_EARTH);
  const a = initialTilt + accelBias / G0;
  const b = (-initialVelError / R_EARTH + gyroDrift) / w;
  return R_EARTH * Math.hypot(a, b);
}

/** Secular position-error growth of a tuned loop: R * gyro drift, m/s. */
export function tunedDriftRate(errors: InsErrors): number {
  return R_EARTH * errors.gyroDrift;
}
