export type Derivative = (t: number, y: Float64Array, out: Float64Array) => void;

/**
 * Fixed-step RK4 with preallocated scratch buffers, so stepping thousands of
 * substeps per animation frame does not churn the garbage collector.
 */
export class Rk4 {
  readonly dim: number;
  private readonly k1: Float64Array;
  private readonly k2: Float64Array;
  private readonly k3: Float64Array;
  private readonly k4: Float64Array;
  private readonly tmp: Float64Array;

  constructor(dim: number) {
    this.dim = dim;
    this.k1 = new Float64Array(dim);
    this.k2 = new Float64Array(dim);
    this.k3 = new Float64Array(dim);
    this.k4 = new Float64Array(dim);
    this.tmp = new Float64Array(dim);
  }

  step(f: Derivative, t: number, y: Float64Array, dt: number): void {
    const { k1, k2, k3, k4, tmp, dim } = this;
    const half = dt * 0.5;

    f(t, y, k1);
    for (let i = 0; i < dim; i++) tmp[i] = y[i] + half * k1[i];

    f(t + half, tmp, k2);
    for (let i = 0; i < dim; i++) tmp[i] = y[i] + half * k2[i];

    f(t + half, tmp, k3);
    for (let i = 0; i < dim; i++) tmp[i] = y[i] + dt * k3[i];

    f(t + dt, tmp, k4);
    for (let i = 0; i < dim; i++) {
      y[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
  }
}
