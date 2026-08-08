/**
 * Ring buffer of (time, min, max) samples.
 *
 * Storing a min/max pair rather than a single value lets a plot draw an honest
 * envelope for a pendulum oscillating far faster than the frame rate: a 1 m
 * pendulum swings every 2 s, but at 1000x replay speed a frame covers 17 s of
 * simulated time. The simulation reports the extremes it passed through, so
 * nothing is aliased away.
 */
export class Series {
  readonly cap: number;
  private ts: Float64Array;
  private los: Float64Array;
  private his: Float64Array;
  private written = 0;

  constructor(cap = 4000) {
    this.cap = cap;
    this.ts = new Float64Array(cap);
    this.los = new Float64Array(cap);
    this.his = new Float64Array(cap);
  }

  clear() {
    this.written = 0;
  }

  push(t: number, lo: number, hi = lo) {
    const i = this.written % this.cap;
    this.ts[i] = t;
    this.los[i] = lo;
    this.his[i] = hi;
    this.written++;
  }

  get length(): number {
    return Math.min(this.written, this.cap);
  }

  private index(i: number): number {
    const start = this.written > this.cap ? this.written % this.cap : 0;
    return (start + i) % this.cap;
  }

  timeAt(i: number): number {
    return this.ts[this.index(i)];
  }

  loAt(i: number): number {
    return this.los[this.index(i)];
  }

  hiAt(i: number): number {
    return this.his[this.index(i)];
  }

  latest(): number {
    if (this.written === 0) return 0;
    return this.his[(this.written - 1) % this.cap];
  }

  /** Largest |value| seen inside the time window, for auto-scaling. */
  peakAbs(tMin = -Infinity, tMax = Infinity): number {
    let peak = 0;
    for (let i = 0; i < this.length; i++) {
      const t = this.timeAt(i);
      if (t < tMin || t > tMax) continue;
      const idx = this.index(i);
      peak = Math.max(peak, Math.abs(this.los[idx]), Math.abs(this.his[idx]));
    }
    return peak;
  }

  extent(tMin = -Infinity, tMax = Infinity): [number, number] {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < this.length; i++) {
      const t = this.timeAt(i);
      if (t < tMin || t > tMax) continue;
      const idx = this.index(i);
      if (this.los[idx] < lo) lo = this.los[idx];
      if (this.his[idx] > hi) hi = this.his[idx];
    }
    if (lo > hi) return [0, 0];
    return [lo, hi];
  }
}
