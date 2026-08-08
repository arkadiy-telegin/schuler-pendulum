import { describe, expect, it } from 'vitest';
import { ARCMIN, DEG_PER_HOUR, G0, MICRO_G, R_EARTH, SCHULER_PERIOD } from './constants';
import type { DriveConfig } from './drive';
import {
  InsWorld,
  SCHULER_GAIN,
  loopPeriod,
  tunedDriftRate,
  tunedPositionAmplitude,
  type InsChannel,
  type InsErrors,
} from './ins';
import { PendulumWorld, naturalPeriod, steadyTilt, type PendulumSpec } from './pendulum';

const STEP: DriveConfig = {
  kind: 'step',
  amplitude: 1,
  period: 600,
  duration: 1e9,
  startTime: 0,
};

const REST: DriveConfig = { ...STEP, kind: 'rest' };

function pendulum(length: number, damping = 0.25): PendulumSpec {
  return { id: 'p', label: 'p', color: '#fff', length, damping, enabled: true };
}

/** Run the world forward in modest chunks so the adaptive step stays honest. */
function run(world: PendulumWorld, seconds: number, chunk = 20) {
  for (let t = 0; t < seconds; t += chunk) world.advance(Math.min(chunk, seconds - t));
}

describe('the Schuler period', () => {
  it('is 84.4 minutes', () => {
    expect(SCHULER_PERIOD / 60).toBeCloseTo(84.4, 1);
  });

  it('equals the natural period of a pendulum one Earth radius long', () => {
    expect(naturalPeriod(R_EARTH)).toBeCloseTo(SCHULER_PERIOD, 6);
  });

  it('equals the period of a zero-altitude circular orbit', () => {
    // omega^2 * R = g  =>  T = 2*pi*sqrt(R/g)
    const orbital = 2 * Math.PI * Math.sqrt(R_EARTH / G0);
    expect(orbital).toBeCloseTo(SCHULER_PERIOD, 6);
  });
});

/**
 * Solve the exact steady state of the simulated equation,
 *   (cos t - l/R)*a + (v^2/R - g)*sin t = 0,
 * by Newton iteration. The closed-form steadyTilt() is the small-angle,
 * slow-vehicle limit of this.
 */
function exactSteadyTilt(l: number, a: number, v: number): number {
  const soft = (v * v) / R_EARTH - G0;
  let th = steadyTilt(l, a);
  for (let i = 0; i < 80; i++) {
    const f = (Math.cos(th) - l / R_EARTH) * a + soft * Math.sin(th);
    const df = -Math.sin(th) * a + soft * Math.cos(th);
    th -= f / df;
  }
  return th;
}

describe('a short pendulum is an accelerometer', () => {
  it('settles where the rod lines up with apparent gravity', () => {
    const world = new PendulumWorld([pendulum(1)], STEP);
    // A 1 m rod at zeta = 0.25 settles in seconds. Stopping at 60 s also keeps
    // the ground speed low, so the v^2/R term stays out of the way.
    run(world, 60);
    // Exactly atan(a/g), not a/g: at 0.1 rad the two differ by 0.35 %.
    expect(world.theta(0)).toBeCloseTo(Math.atan(1 / G0), 4);
    expect(Math.abs(world.theta(0) - 1 / G0) / (1 / G0)).toBeLessThan(4e-3);
  });

  it('drifts off a/g exactly as the centrifugal term predicts', () => {
    const world = new PendulumWorld([pendulum(1)], STEP);
    run(world, 600);
    const v = world.speed;
    expect(world.theta(0)).toBeCloseTo(exactSteadyTilt(1, STEP.amplitude, v), 6);
    // Ten minutes of acceleration has the vehicle fast enough that v^2/R has
    // measurably softened gravity, tipping the rod further over.
    expect((v * v) / R_EARTH).toBeGreaterThan(0.05);
    expect(world.theta(0)).toBeGreaterThan(Math.atan(1 / G0));
  });

  /**
   * Settle a length-l pendulum under a step chosen to produce a small tilt, so
   * the run is a fair test of the (1 - l/R) factor rather than of large-angle
   * behaviour. 12 natural periods past the 20 s ramp leaves no transient.
   */
  function settleAt(ratio: number, targetTilt = 2e-4) {
    const l = ratio * R_EARTH;
    const amplitude = (targetTilt * G0) / Math.abs(1 - ratio);
    const settle = 60 + 12 * naturalPeriod(l);
    const world = new PendulumWorld([pendulum(l)], { ...STEP, amplitude });
    run(world, settle, naturalPeriod(l) / 40);
    return { world, l, amplitude };
  }

  const RATIOS = [1e-6, 0.25, 0.5, 1.5, 2];

  it('reproduces the exact steady state across the whole range of lengths', () => {
    for (const ratio of RATIOS) {
      const { world, l, amplitude } = settleAt(ratio);
      // Not exact to machine precision: the vehicle is still speeding up, so
      // the rod trails the moving equilibrium by about one time constant.
      expect(world.theta(0)).toBeCloseTo(exactSteadyTilt(l, amplitude, world.speed), 7);
    }
  });

  it('agrees with the linear (1 - l/R)*a/g formula to a fraction of a percent', () => {
    for (const ratio of RATIOS) {
      const { world, l, amplitude } = settleAt(ratio);
      const linear = steadyTilt(l, amplitude);
      expect(Math.abs(linear - world.theta(0)) / Math.abs(world.theta(0))).toBeLessThan(2e-3);
      // And the sign flips as the pendulum grows past one Earth radius.
      expect(Math.sign(linear)).toBe(Math.sign(1 - ratio));
    }
  });
});

describe('the Schuler pendulum ignores the vehicle', () => {
  it('stays on the local vertical through a hard sustained acceleration', () => {
    const world = new PendulumWorld([pendulum(R_EARTH, 0)], { ...STEP, amplitude: 3 });
    run(world, 4 * SCHULER_PERIOD, 60);
    // A short pendulum would sit at 3/g = 0.306 rad. This must stay negligible.
    expect(Math.abs(world.theta(0))).toBeLessThan(1e-4);
  });

  it('is unmoved by a violent out-and-back journey', () => {
    const journey: DriveConfig = {
      kind: 'commute',
      amplitude: 5,
      period: 600,
      duration: 1800,
      startTime: 0,
    };
    const world = new PendulumWorld([pendulum(R_EARTH, 0)], journey);
    run(world, 3 * SCHULER_PERIOD, 30);
    expect(Math.abs(world.theta(0))).toBeLessThan(1e-4);
  });

  it('does oscillate at its own period once disturbed', () => {
    const world = new PendulumWorld([pendulum(R_EARTH, 0)], REST);
    world.reset(0, 0.01);
    // Half a Schuler period later the tilt should have reversed sign cleanly.
    run(world, SCHULER_PERIOD / 2, 30);
    expect(world.theta(0)).toBeCloseTo(-0.01, 4);
    run(world, SCHULER_PERIOD / 2, 30);
    expect(world.theta(0)).toBeCloseTo(0.01, 4);
  });

  it('rejects acceleration far better than a 1 % mistuned rod', () => {
    const tuned = new PendulumWorld([pendulum(R_EARTH, 0.25)], STEP);
    const off = new PendulumWorld([pendulum(1.01 * R_EARTH, 0.25)], STEP);
    run(tuned, 3 * SCHULER_PERIOD, 60);
    run(off, 3 * SCHULER_PERIOD, 60);
    expect(Math.abs(tuned.theta(0))).toBeLessThan(Math.abs(off.theta(0)) / 100);
  });
});

/* ---------------- inertial navigator error model ---------------- */

const NO_ERRORS: InsErrors = {
  accelBias: 0,
  gyroDrift: 0,
  initialTilt: 0,
  initialVelError: 0,
};

function insChannels(gain: number): InsChannel[] {
  return [{ id: 'c', label: 'c', color: '#fff', loopGain: gain, enabled: true }];
}

function runIns(world: InsWorld, seconds: number, chunk = 30) {
  for (let t = 0; t < seconds; t += chunk) world.advance(Math.min(chunk, seconds - t));
}

describe('the Schuler-tuned loop', () => {
  it('has a natural period of 84.4 minutes', () => {
    expect(loopPeriod(SCHULER_GAIN)).toBeCloseTo(SCHULER_PERIOD, 6);
  });

  it('turns an initial tilt into a bounded oscillation of amplitude R*phi0', () => {
    const errors = { ...NO_ERRORS, initialTilt: 1 * ARCMIN };
    const world = new InsWorld(insChannels(SCHULER_GAIN), errors, REST);
    let peak = 0;
    for (let i = 0; i < 2000; i++) {
      world.advance(SCHULER_PERIOD / 100);
      peak = Math.max(peak, Math.abs(world.posError(0)));
    }
    // dx(t) = R*phi0*(1 - cos(w t)): amplitude R*phi0 about a mean of R*phi0,
    // so the worst excursion from the true position is twice that.
    const amplitude = R_EARTH * 1 * ARCMIN; // about 1853 m
    expect(tunedPositionAmplitude(errors)).toBeCloseTo(amplitude, 6);
    expect(peak).toBeCloseTo(2 * amplitude, -1);
    // Twenty periods later it is still no worse: the error never accumulates.
    expect(peak).toBeLessThan(2.001 * amplitude);
  });

  it('bounds an accelerometer bias at R*b/g', () => {
    // The classical figure: 100 ug of bias costs about 637 m, and no more.
    const errors = { ...NO_ERRORS, accelBias: 100 * MICRO_G };
    const world = new InsWorld(insChannels(SCHULER_GAIN), errors, REST);
    let peak = 0;
    for (let i = 0; i < 2000; i++) {
      world.advance(SCHULER_PERIOD / 100);
      peak = Math.max(peak, Math.abs(world.posError(0)));
    }
    const predicted = (R_EARTH * 100 * MICRO_G) / G0;
    expect(predicted).toBeCloseTo(637, 0);
    expect(peak).toBeCloseTo(2 * predicted, -1); // swings from 0 down to -2A
  });

  it('leaves gyro drift as a straight ramp of R*epsilon', () => {
    const errors = { ...NO_ERRORS, gyroDrift: 0.01 * DEG_PER_HOUR };
    const world = new InsWorld(insChannels(SCHULER_GAIN), errors, REST);
    runIns(world, 8 * 3600, 60);
    const expected = tunedDriftRate(errors) * 8 * 3600;
    expect(tunedDriftRate(errors)).toBeCloseTo(0.309, 3); // m/s
    // The ramp dominates; the superposed oscillation is bounded by R*eps/omega.
    const ripple = (R_EARTH * errors.gyroDrift) / Math.sqrt(G0 / R_EARTH);
    expect(Math.abs(world.posError(0) - expected)).toBeLessThan(1.5 * ripple);
  });

  it('is completely indifferent to what the vehicle does', () => {
    const errors: InsErrors = {
      accelBias: 50 * MICRO_G,
      gyroDrift: 0.01 * DEG_PER_HOUR,
      initialTilt: 0.5 * ARCMIN,
      initialVelError: 0,
    };
    const still = new InsWorld(insChannels(SCHULER_GAIN), errors, REST);
    const moving = new InsWorld(insChannels(SCHULER_GAIN), errors, {
      kind: 'commute',
      amplitude: 4,
      period: 600,
      duration: 1800,
      startTime: 0,
    });
    runIns(still, 6 * 3600, 30);
    runIns(moving, 6 * 3600, 30);
    expect(moving.posError(0)).toBeCloseTo(still.posError(0), 3);
    expect(moving.tilt(0)).toBeCloseTo(still.tilt(0), 9);
  });
});

describe('a loop without Schuler tuning', () => {
  it('lets an initial tilt grow quadratically instead of oscillating', () => {
    const errors = { ...NO_ERRORS, initialTilt: 1 * ARCMIN };
    const open = new InsWorld(insChannels(0), errors, REST);
    runIns(open, 3600, 30);
    // No feedback: dv = g*phi0*t, so dx = g*phi0*t^2/2.
    const predicted = (G0 * ARCMIN * 3600 * 3600) / 2;
    expect(open.posError(0)).toBeCloseTo(predicted, -2);
    // ... which is an order of magnitude worse than the bounded case already.
    expect(Math.abs(open.posError(0))).toBeGreaterThan(9 * R_EARTH * ARCMIN);
  });

  it('does feel the vehicle once the gain is wrong', () => {
    const drive: DriveConfig = { ...STEP, amplitude: 2 };
    const mistuned = new InsWorld(insChannels(SCHULER_GAIN / 2), NO_ERRORS, drive);
    runIns(mistuned, 2 * SCHULER_PERIOD, 20);
    expect(Math.abs(mistuned.tilt(0))).toBeGreaterThan(1e-4);
  });
});
