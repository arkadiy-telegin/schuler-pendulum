import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { SCHULER_PERIOD } from '../lib/constants';
import { niceTicks } from '../lib/scale';
import type { Series } from '../lib/series';
import { prepareCanvas } from '../lib/useAnimationFrame';

export interface PlotSeriesSpec {
  color: string;
  series: Series;
  /** Draw the min/max band as well as the centre line. */
  band?: boolean;
  dashed?: boolean;
}

export interface PlotConfig {
  series: PlotSeriesSpec[];
  /** Seconds of history shown. */
  window: number;
  /** Values are divided by this before display. */
  unitScale?: number;
  unit?: string;
  label?: string;
  /** Fixed y range in display units; omit to auto-scale. */
  fixed?: [number, number];
  /** Force the y range to be symmetric about zero. */
  symmetric?: boolean;
  /** Never shrink the visible span below this, in display units. */
  minSpan?: number;
  /** Faint vertical rules at each Schuler period. */
  schulerMarks?: boolean;
  /** false pins the x axis to [0, window] instead of scrolling. */
  follow?: boolean;
  height?: number;
}

export interface PlotHandle {
  draw(tNow: number): void;
}

const L = 64;
const RM = 14;
const T = 14;
const B = 26;

let scratchLo = new Float64Array(0);
let scratchHi = new Float64Array(0);
let scratchXs = new Float64Array(0);

function ensureScratch(n: number) {
  if (scratchLo.length < n) {
    scratchLo = new Float64Array(n);
    scratchHi = new Float64Array(n);
    scratchXs = new Float64Array(n);
  }
}

function tickLabel(v: number, step: number): string {
  const mag = Math.abs(step);
  if (mag >= 1e5 || (mag < 1e-3 && mag > 0)) {
    return v === 0 ? '0' : v.toExponential(1).replace('e', 'e');
  }
  const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(mag)) + 0));
  return v.toFixed(decimals);
}

function timeAxis(window: number): { scale: number; suffix: string } {
  if (window >= 4 * 3600) return { scale: 3600, suffix: 'h' };
  if (window >= 600) return { scale: 60, suffix: 'm' };
  return { scale: 1, suffix: 's' };
}

function render(canvas: HTMLCanvasElement, cfg: PlotConfig, tNow: number) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const { ctx, w, h } = prepared;

  const plotW = Math.max(10, w - L - RM);
  const plotH = Math.max(10, h - T - B);
  const unitScale = cfg.unitScale ?? 1;
  const follow = cfg.follow ?? true;

  const t1 = follow ? Math.max(tNow, cfg.window) : cfg.window;
  const t0 = t1 - cfg.window;

  let lo: number;
  let hi: number;
  if (cfg.fixed) {
    [lo, hi] = cfg.fixed;
  } else {
    lo = Infinity;
    hi = -Infinity;
    for (const s of cfg.series) {
      const [a, b] = s.series.extent(t0, t1);
      if (a === 0 && b === 0 && s.series.length === 0) continue;
      lo = Math.min(lo, a / unitScale);
      hi = Math.max(hi, b / unitScale);
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = -1;
      hi = 1;
    }
    if (cfg.symmetric) {
      const m = Math.max(Math.abs(lo), Math.abs(hi));
      lo = -m;
      hi = m;
    }
    const span = hi - lo;
    const minSpan = cfg.minSpan ?? 0;
    if (span < minSpan) {
      const mid = (hi + lo) / 2;
      lo = mid - minSpan / 2;
      hi = mid + minSpan / 2;
    } else if (span === 0) {
      lo -= 1;
      hi += 1;
    } else {
      lo -= span * 0.12;
      hi += span * 0.12;
    }
  }

  const px = (t: number) => L + ((t - t0) / (t1 - t0)) * plotW;
  const py = (v: number) => T + plotH - ((v - lo) / (hi - lo)) * plotH;

  ctx.font =
    '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';

  // y grid
  const yTicks = niceTicks(lo, hi, 4);
  const yStep = yTicks.length > 1 ? yTicks[1] - yTicks[0] : hi - lo;
  ctx.strokeStyle = '#17223a';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#5d6f92';
  ctx.textAlign = 'right';
  for (const v of yTicks) {
    const y = Math.round(py(v)) + 0.5;
    if (y < T - 1 || y > T + plotH + 1) continue;
    ctx.beginPath();
    ctx.moveTo(L, y);
    ctx.lineTo(L + plotW, y);
    ctx.strokeStyle = v === 0 ? '#28375a' : '#17223a';
    ctx.stroke();
    ctx.fillText(tickLabel(v, yStep), L - 8, y);
  }

  // x grid
  const ta = timeAxis(cfg.window);
  const xTicks = niceTicks(t0 / ta.scale, t1 / ta.scale, 5);
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#17223a';
  for (const v of xTicks) {
    const t = v * ta.scale;
    if (t < t0 || t > t1) continue;
    const x = Math.round(px(t)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, T);
    ctx.lineTo(x, T + plotH);
    ctx.stroke();
    const step = xTicks.length > 1 ? xTicks[1] - xTicks[0] : 1;
    ctx.fillText(`${tickLabel(v, step)}${ta.suffix}`, x, T + plotH + 12);
  }

  // Schuler period rules
  if (cfg.schulerMarks) {
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(62, 224, 176, 0.22)';
    ctx.fillStyle = 'rgba(62, 224, 176, 0.55)';
    ctx.textAlign = 'left';
    for (let n = 1; n * SCHULER_PERIOD <= t1; n++) {
      const t = n * SCHULER_PERIOD;
      if (t < t0) continue;
      const x = Math.round(px(t)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, T);
      ctx.lineTo(x, T + plotH);
      ctx.stroke();
      if (n <= 12) ctx.fillText(`${n}\u00d7T\u209b`, x + 4, T + 7);
    }
    ctx.restore();
  }

  // frame
  ctx.strokeStyle = '#1e2a45';
  ctx.strokeRect(L + 0.5, T + 0.5, plotW, plotH);

  // series
  ctx.save();
  ctx.beginPath();
  ctx.rect(L, T, plotW, plotH);
  ctx.clip();

  const cols = Math.max(2, Math.floor(plotW));
  ensureScratch(cols);

  for (const spec of cfg.series) {
    const s = spec.series;
    if (s.length === 0) continue;
    scratchLo.fill(Infinity, 0, cols);
    scratchHi.fill(-Infinity, 0, cols);

    let used = 0;
    for (let i = 0; i < s.length; i++) {
      const t = s.timeAt(i);
      if (t < t0 || t > t1) continue;
      let c = Math.floor(((t - t0) / (t1 - t0)) * (cols - 1));
      if (c < 0) c = 0;
      if (c >= cols) c = cols - 1;
      const a = s.loAt(i) / unitScale;
      const b = s.hiAt(i) / unitScale;
      if (a < scratchLo[c]) scratchLo[c] = a;
      if (b > scratchHi[c]) scratchHi[c] = b;
    }
    for (let c = 0; c < cols; c++) {
      if (scratchLo[c] === Infinity) continue;
      scratchXs[used] = c;
      scratchLo[used] = scratchLo[c];
      scratchHi[used] = scratchHi[c];
      used++;
    }
    if (used === 0) continue;

    let banded = false;
    if (spec.band !== false) {
      for (let i = 0; i < used; i++) {
        if (py(scratchLo[i]) - py(scratchHi[i]) > 2.5) {
          banded = true;
          break;
        }
      }
    }

    if (banded) {
      ctx.beginPath();
      for (let i = 0; i < used; i++) ctx.lineTo(L + scratchXs[i], py(scratchHi[i]));
      for (let i = used - 1; i >= 0; i--) ctx.lineTo(L + scratchXs[i], py(scratchLo[i]));
      ctx.closePath();
      ctx.fillStyle = spec.color;
      ctx.globalAlpha = 0.22;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    for (let i = 0; i < used; i++) {
      ctx.lineTo(L + scratchXs[i], py((scratchLo[i] + scratchHi[i]) / 2));
    }
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = banded ? 1.1 : 1.7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (spec.dashed) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  if (cfg.label) {
    ctx.fillStyle = '#8ea0c2';
    ctx.textAlign = 'left';
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(cfg.unit ? `${cfg.label}  (${cfg.unit})` : cfg.label, L + 8, T + 9);
  }
}

export const Plot = forwardRef<PlotHandle, PlotConfig>(function Plot(cfg, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const lastT = useRef(0);

  useImperativeHandle(ref, () => ({
    draw(tNow: number) {
      lastT.current = tNow;
      if (canvasRef.current) render(canvasRef.current, cfgRef.current, tNow);
    },
  }));

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const redraw = () => render(el, cfgRef.current, lastT.current);
    redraw();
    const ro = new ResizeObserver(redraw);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <canvas ref={canvasRef} style={{ height: cfg.height ?? 170, width: '100%' }} />
  );
});
