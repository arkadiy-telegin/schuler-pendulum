import { G0, R_EARTH } from './constants';
import { driveAccel, type DriveConfig } from './drive';
import { Rk4, type Derivative } from './ode';

/**
 * A rigid pendulum of length l hanging from a pivot that rides along the
 * surface of a spherical Earth of radius R.
 *
 *   lambda = angular position of the pivot about the Earth's centre
 *   theta  = tilt of the rod away from the LOCAL VERTICAL at the pivot
 *
 * Projecting Newton's law onto the direction perpendicular to the rod gives
 * the exact equation of motion
 *
 *   l*theta'' = (R*cos(theta) - l)*lambda'' + R*lambda'^2*sin(theta) - g*sin(theta)
 *
 * Writing the vehicle's horizontal acceleration as a = R*lambda'' and its
 * ground speed as v = R*lambda', that rearranges into the form used below,
 * which stays numerically well behaved for l from millimetres to several R:
 *
 *   theta'' = [ (cos(theta) - l/R)*a + (v^2/R - g)*sin(theta) - b*theta' ] / l
 *
 * Linearising for small theta:  l*theta'' + g*theta = (R - l)*lambda''.
 * The forcing vanishes identically when l = R. That is the Schuler condition.
 */

export interface PendulumSpec {
  id: string;
  label: string;
  color: string;
  /** Length in metres. */
  length: number;
  /** Damping ratio of the pivot, dimensionless. */
  damping: number;
  enabled: boolean;
}

export interface BobPoint {
  pivotX: number;
  pivotY: number;
  bobX: number;
  bobY: number;
  /** Distance of the bob from the Earth's centre, metres. */
  bobRadius: number;
}

const LAMBDA = 0;
const SPEED = 1;
const FIRST_PENDULUM = 2;

export class PendulumWorld {
  t = 0;
  y: Float64Array;
  /** Min / max of each theta over the most recent advance(), for envelope plots. */
  thetaMin: Float64Array;
  thetaMax: Float64Array;

  private specs: PendulumSpec[];
  private drive: DriveConfig;
  private readonly integrator: Rk4;
  private readonly deriv: Derivative;
  private lengths: Float64Array;
  private dampCoef: Float64Array;
  private live: Uint8Array;

  constructor(specs: PendulumSpec[], drive: DriveConfig) {
    this.specs = specs;
    this.drive = drive;
    const dim = FIRST_PENDULUM + 2 * specs.length;
    this.y = new Float64Array(dim);
    this.thetaMin = new Float64Array(specs.length);
    this.thetaMax = new Float64Array(specs.length);
    this.lengths = new Float64Array(specs.length);
    this.dampCoef = new Float64Array(specs.length);
    this.live = new Uint8Array(specs.length);
    this.integrator = new Rk4(dim);
    this.syncSpecs();

    this.deriv = (t, y, out) => {
      const a = driveAccel(this.drive, t);
      const v = y[SPEED];
      out[LAMBDA] = v / R_EARTH;
      out[SPEED] = a;
      const centrifugal = (v * v) / R_EARTH;
      for (let i = 0; i < this.lengths.length; i++) {
        const iT = FIRST_PENDULUM + 2 * i;
        if (!this.live[i]) {
          // A switched-off pendulum is frozen rather than integrated: the step
          // size only resolves the shortest *active* rod, so leaving a 1 m
          // pendulum running under a 5 s step would diverge.
          out[iT] = 0;
          out[iT + 1] = 0;
          continue;
        }
        const l = this.lengths[i];
        const theta = y[iT];
        const rate = y[iT + 1];
        out[iT] = rate;
        out[iT + 1] =
          ((Math.cos(theta) - l / R_EARTH) * a +
            (centrifugal - G0) * Math.sin(theta) -
            this.dampCoef[i] * rate) /
          l;
      }
    };
  }

  private syncSpecs() {
    for (let i = 0; i < this.specs.length; i++) {
      const l = Math.max(this.specs[i].length, 1e-3);
      this.lengths[i] = l;
      // l*theta'' + b*theta' + g*theta = F  is critically damped at b = 2*sqrt(l*g)
      this.dampCoef[i] = 2 * this.specs[i].damping * Math.sqrt(l * G0);
      this.live[i] = this.specs[i].enabled ? 1 : 0;
    }
  }

  /** Change lengths / damping without discarding the current motion. */
  updateSpecs(specs: PendulumSpec[]) {
    for (let i = 0; i < specs.length; i++) {
      // A pendulum switched back on starts hanging cleanly rather than resuming
      // whatever stale state it was frozen in.
      if (specs[i].enabled && !this.live[i]) {
        this.y[FIRST_PENDULUM + 2 * i] = 0;
        this.y[FIRST_PENDULUM + 2 * i + 1] = 0;
      }
    }
    this.specs = specs;
    this.syncSpecs();
  }

  updateDrive(drive: DriveConfig) {
    this.drive = drive;
  }

  reset(initialSpeed = 0, initialTilt = 0) {
    this.t = 0;
    this.y.fill(0);
    this.y[SPEED] = initialSpeed;
    for (let i = 0; i < this.specs.length; i++) {
      this.y[FIRST_PENDULUM + 2 * i] = initialTilt;
    }
    this.thetaMin.fill(initialTilt);
    this.thetaMax.fill(initialTilt);
  }

  /** Largest step that still resolves the fastest pendulum in the set. */
  private stepSize(): number {
    let shortest = Infinity;
    for (let i = 0; i < this.lengths.length; i++) {
      if (this.specs[i].enabled) shortest = Math.min(shortest, this.lengths[i]);
    }
    if (!Number.isFinite(shortest)) shortest = R_EARTH;
    const fastestPeriod = 2 * Math.PI * Math.sqrt(shortest / G0);
    return Math.min(fastestPeriod / 60, 4);
  }

  /** Integrate forward by `simSeconds`, tracking the tilt envelope as we go. */
  advance(simSeconds: number, maxSubsteps = 4000): void {
    const n = this.specs.length;
    for (let i = 0; i < n; i++) {
      const theta = this.y[FIRST_PENDULUM + 2 * i];
      this.thetaMin[i] = theta;
      this.thetaMax[i] = theta;
    }
    if (simSeconds <= 0) return;

    let dt = this.stepSize();
    let steps = Math.ceil(simSeconds / dt);
    if (steps > maxSubsteps) steps = maxSubsteps;
    dt = simSeconds / steps;

    for (let s = 0; s < steps; s++) {
      this.integrator.step(this.deriv, this.t, this.y, dt);
      this.t += dt;
      for (let i = 0; i < n; i++) {
        const theta = this.y[FIRST_PENDULUM + 2 * i];
        if (theta < this.thetaMin[i]) this.thetaMin[i] = theta;
        if (theta > this.thetaMax[i]) this.thetaMax[i] = theta;
      }
    }
  }

  get lambda(): number {
    return this.y[LAMBDA];
  }

  get speed(): number {
    return this.y[SPEED];
  }

  get accel(): number {
    return driveAccel(this.drive, this.t);
  }

  /** Ground distance travelled along the surface, metres. */
  get groundTrack(): number {
    return this.y[LAMBDA] * R_EARTH;
  }

  theta(i: number): number {
    return this.y[FIRST_PENDULUM + 2 * i];
  }

  thetaRate(i: number): number {
    return this.y[FIRST_PENDULUM + 2 * i + 1];
  }

  /**
   * Pivot and bob in Earth-centred coordinates (x right, y up), with the
   * reference vertical along +y. Optionally exaggerate the tilt for display
   * and compress the rod length so a 1 m rod is visible next to a 6371 km one.
   */
  geometry(i: number, angleGain = 1, displayLength?: number): BobPoint {
    const lambda = this.y[LAMBDA];
    const phi = lambda + this.theta(i) * angleGain;
    const l = displayLength ?? this.lengths[i];
    const pivotX = R_EARTH * Math.sin(lambda);
    const pivotY = R_EARTH * Math.cos(lambda);
    const bobX = pivotX - l * Math.sin(phi);
    const bobY = pivotY - l * Math.cos(phi);
    return { pivotX, pivotY, bobX, bobY, bobRadius: Math.hypot(bobX, bobY) };
  }
}

/* ---------- closed-form results used for the readouts ---------- */

/** Small-amplitude period of a pendulum of length l, seconds. */
export function naturalPeriod(length: number): number {
  return 2 * Math.PI * Math.sqrt(length / G0);
}

/**
 * Steady tilt held by a length-l pendulum under sustained horizontal
 * acceleration a, from  g*theta = (1 - l/R)*a.  Radians.
 */
export function steadyTilt(length: number, accel: number): number {
  return ((1 - length / R_EARTH) * accel) / G0;
}

/** Tilt per unit horizontal acceleration, rad per (m/s^2). Zero at l = R. */
export function accelSensitivity(length: number): number {
  return (1 - length / R_EARTH) / G0;
}

/**
 * Magnitude of theta / a for sinusoidal forcing at angular frequency w,
 * from  (l*s^2 + b*s + g)*theta = (1 - l/R)*a.  Radians per (m/s^2).
 */
export function tiltResponse(length: number, damping: number, w: number): number {
  const num = Math.abs(1 - length / R_EARTH);
  const real = G0 - length * w * w;
  const imag = 2 * damping * Math.sqrt(length * G0) * w;
  return num / Math.hypot(real, imag);
}

/**
 * How closely must l match R to keep tilt below `tiltLimit` radians under
 * acceleration `accel`? Returns the allowed fractional error in l.
 */
export function tuningTolerance(tiltLimit: number, accel: number): number {
  if (accel === 0) return Infinity;
  return (tiltLimit * G0) / accel;
}
