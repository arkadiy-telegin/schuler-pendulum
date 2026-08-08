/** Round tick positions on a 1-2-5 ladder. */
export function niceTicks(min: number, max: number, target = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return [min];
  const raw = (max - min) / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
  const ticks: number[] = [];
  const first = Math.ceil(min / step) * step;
  for (let v = first; v <= max + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  }
  return ticks;
}

/** Round the span outward so a plot axis lands on tidy numbers. */
export function niceExtent(lo: number, hi: number, pad = 0.08): [number, number] {
  if (lo === hi) {
    const d = Math.abs(lo) || 1;
    return [lo - d, hi + d];
  }
  const span = hi - lo;
  return [lo - span * pad, hi + span * pad];
}

const TRUE_SCALE_FLOOR = 0.25;
const DISPLAY_FLOOR = 0.09;
const LOG_FLOOR = -8;
const LOG_TOP = Math.log10(TRUE_SCALE_FLOOR);

/**
 * Rod length in units of R, remapped for drawing.
 *
 * At or above a quarter of an Earth radius the rod is drawn to true scale, so
 * the moment where the bob lands exactly on the Earth's centre is honest. Below
 * that the length is squashed logarithmically, otherwise a 1 m pendulum on a
 * 6371 km Earth would be a sub-pixel speck.
 */
export function displayLengthRatio(ratio: number): number {
  if (ratio >= TRUE_SCALE_FLOOR) return ratio;
  const l = Math.max(Math.log10(Math.max(ratio, 1e-12)), LOG_FLOOR);
  const u = (l - LOG_FLOOR) / (LOG_TOP - LOG_FLOOR);
  return DISPLAY_FLOOR + (TRUE_SCALE_FLOOR - DISPLAY_FLOOR) * u;
}

export function isCompressed(ratio: number): boolean {
  return ratio < TRUE_SCALE_FLOOR;
}

/** Map a slider position in [0,1] onto a logarithmic value range. */
export function logSlider(u: number, min: number, max: number): number {
  return min * Math.pow(max / min, u);
}

export function logSliderInverse(v: number, min: number, max: number): number {
  return Math.log(v / min) / Math.log(max / min);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
