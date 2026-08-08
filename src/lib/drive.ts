/**
 * Horizontal acceleration profiles for the vehicle carrying the pivot.
 * Every profile is a closed-form a(t) so the integrator can sample it at the
 * intermediate times RK4 asks for.
 */

export type DriveKind =
  | 'rest'
  | 'step'
  | 'sine'
  | 'pulse'
  | 'commute'
  | 'turbulence';

export interface DriveConfig {
  kind: DriveKind;
  /** Peak horizontal acceleration, m/s^2. */
  amplitude: number;
  /** Forcing period for the oscillatory profiles, s. */
  period: number;
  /** Pulse width / step length, s. */
  duration: number;
  /** Time at which the manoeuvre begins, s. */
  startTime: number;
}

export const DEFAULT_DRIVE: DriveConfig = {
  kind: 'sine',
  amplitude: 1,
  period: 600,
  duration: 1800,
  startTime: 30,
};

export const DRIVE_LABELS: Record<DriveKind, string> = {
  rest: 'At rest',
  step: 'Step (hold acceleration)',
  sine: 'Sinusoidal manoeuvring',
  pulse: 'Single smooth pulse',
  commute: 'Out-and-back journey',
  turbulence: 'Rough ride',
};

export const DRIVE_SHORT: Record<DriveKind, string> = {
  rest: 'Rest',
  step: 'Step',
  sine: 'Sine',
  pulse: 'Pulse',
  commute: 'Journey',
  turbulence: 'Rough',
};

export const DRIVE_BLURBS: Record<DriveKind, string> = {
  rest: 'No forcing at all. Every pendulum just rings down at its own natural period.',
  step: 'Constant acceleration held for a while, then released — the cleanest way to see steady-state tilt.',
  sine: 'Continuous back-and-forth. Watch what happens when the forcing period approaches a pendulum\u2019s natural period.',
  pulse: 'One smooth shove. Shows how much of a transient each length picks up.',
  commute: 'Accelerate, cruise, brake, wait, then do it in reverse — a realistic vehicle trip.',
  turbulence: 'Broadband jostling from three incommensurate tones — the worst case for a short pendulum.',
};

/** Raised-cosine bump: smooth, zero at both ends, unit peak, integral = dur/2. */
function bump(t: number, t0: number, dur: number): number {
  if (dur <= 0 || t < t0 || t > t0 + dur) return 0;
  return 0.5 * (1 - Math.cos((2 * Math.PI * (t - t0)) / dur));
}

/** Ramp up, hold, ramp down — a step with continuous edges. */
function softStep(t: number, t0: number, dur: number, edge: number): number {
  if (t < t0 || t > t0 + dur) return 0;
  const u = t - t0;
  if (u < edge) return 0.5 * (1 - Math.cos((Math.PI * u) / edge));
  if (u > dur - edge) return 0.5 * (1 - Math.cos((Math.PI * (dur - u)) / edge));
  return 1;
}

const COMMUTE_CYCLE = 3600;
const COMMUTE_LEGS: Array<[start: number, dur: number, sign: number]> = [
  [0, 120, 1],
  [1200, 120, -1],
  [1800, 120, -1],
  [3000, 120, 1],
];

export function driveAccel(cfg: DriveConfig, t: number): number {
  const { kind, amplitude, period, duration, startTime } = cfg;
  if (amplitude === 0) return 0;

  switch (kind) {
    case 'rest':
      return 0;

    case 'step':
      return amplitude * softStep(t, startTime, duration, Math.min(20, duration / 4));

    case 'sine': {
      if (t < startTime) return 0;
      return amplitude * Math.sin((2 * Math.PI * (t - startTime)) / period);
    }

    case 'pulse':
      return amplitude * bump(t, startTime, Math.min(duration, 4 * period));

    case 'commute': {
      if (t < startTime) return 0;
      const u = (t - startTime) % COMMUTE_CYCLE;
      let a = 0;
      for (const [s, d, sign] of COMMUTE_LEGS) a += sign * bump(u, s, d);
      return amplitude * a;
    }

    case 'turbulence': {
      if (t < startTime) return 0;
      const u = t - startTime;
      const base = period / 8;
      return (
        amplitude *
        (0.55 * Math.sin((2 * Math.PI * u) / base) +
          0.3 * Math.sin((2 * Math.PI * u) / (base * 2.71) + 1.1) +
          0.15 * Math.sin((2 * Math.PI * u) / (base * 6.13) + 2.3))
      );
    }
  }
}
