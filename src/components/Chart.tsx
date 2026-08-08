import { useEffect, useRef } from 'react';
import { superscript } from '../lib/format';
import { niceTicks } from '../lib/scale';
import { prepareCanvas } from '../lib/useAnimationFrame';

export interface Curve {
  color: string;
  points: Array<[number, number]>;
  width?: number;
  dashed?: boolean;
  label?: string;
}

export interface Marker {
  x: number;
  color: string;
  label?: string;
  dashed?: boolean;
}

export interface ChartProps {
  curves: Curve[];
  markers?: Marker[];
  xLog?: boolean;
  yLog?: boolean;
  xRange: [number, number];
  yRange: [number, number];
  xLabel?: string;
  yLabel?: string;
  /** Custom tick text; receives the raw data value. */
  xTickFormat?: (v: number) => string;
  yTickFormat?: (v: number) => string;
  height?: number;
}

const L = 68;
const RM = 16;
const T = 16;
const B = 40;

function decadeTicks(lo: number, hi: number): number[] {
  const out: number[] = [];
  const a = Math.floor(Math.log10(lo));
  const b = Math.ceil(Math.log10(hi));
  for (let e = a; e <= b; e++) {
    const v = Math.pow(10, e);
    if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
  }
  return out;
}

function expLabel(v: number): string {
  if (v === 0) return '0';
  const e = Math.round(Math.log10(Math.abs(v)));
  if (e >= -2 && e <= 4) {
    return Number(v.toPrecision(3)).toLocaleString('en-US');
  }
  return `10${superscript(e)}`;
}

function render(canvas: HTMLCanvasElement, p: ChartProps) {
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const { ctx, w, h } = prepared;
  const pw = Math.max(10, w - L - RM);
  const ph = Math.max(10, h - T - B);

  const [x0, x1] = p.xRange;
  const [y0, y1] = p.yRange;
  const fx = p.xLog ? Math.log10 : (v: number) => v;
  const fy = p.yLog ? Math.log10 : (v: number) => v;
  const fx0 = fx(x0);
  const fx1 = fx(x1);
  const fy0 = fy(y0);
  const fy1 = fy(y1);

  const px = (v: number) => L + ((fx(v) - fx0) / (fx1 - fx0)) * pw;
  const py = (v: number) => T + ph - ((fy(v) - fy0) / (fy1 - fy0)) * ph;

  ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';

  const yTicks = p.yLog ? decadeTicks(y0, y1) : niceTicks(y0, y1, 5);
  const xTicks = p.xLog ? decadeTicks(x0, x1) : niceTicks(x0, x1, 6);

  ctx.strokeStyle = '#17223a';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#5d6f92';
  ctx.textAlign = 'right';
  for (const v of yTicks) {
    const y = Math.round(py(v)) + 0.5;
    if (y < T - 1 || y > T + ph + 1) continue;
    ctx.beginPath();
    ctx.moveTo(L, y);
    ctx.lineTo(L + pw, y);
    ctx.strokeStyle = v === 0 ? '#28375a' : '#17223a';
    ctx.stroke();
    ctx.fillText(p.yTickFormat ? p.yTickFormat(v) : expLabel(v), L - 8, y);
  }

  ctx.textAlign = 'center';
  for (const v of xTicks) {
    const x = Math.round(px(v)) + 0.5;
    if (x < L - 1 || x > L + pw + 1) continue;
    ctx.beginPath();
    ctx.moveTo(x, T);
    ctx.lineTo(x, T + ph);
    ctx.strokeStyle = v === 0 ? '#28375a' : '#17223a';
    ctx.stroke();
    ctx.fillStyle = '#5d6f92';
    ctx.fillText(p.xTickFormat ? p.xTickFormat(v) : expLabel(v), x, T + ph + 13);
  }

  ctx.strokeStyle = '#1e2a45';
  ctx.strokeRect(L + 0.5, T + 0.5, pw, ph);

  ctx.save();
  ctx.beginPath();
  ctx.rect(L, T, pw, ph);
  ctx.clip();

  // Markers often cluster (l = R and "yours" sit almost on top of each other on
  // a log axis), so stack their captions instead of overprinting them.
  const placed: Array<{ x: number; row: number }> = [];
  for (const m of p.markers ?? []) {
    const x = px(m.x);
    if (x < L || x > L + pw) continue;
    ctx.save();
    if (m.dashed !== false) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, T);
    ctx.lineTo(x, T + ph);
    ctx.strokeStyle = m.color;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    if (!m.label) continue;

    ctx.font = '10.5px ui-sans-serif, system-ui, sans-serif';
    const width = ctx.measureText(m.label).width + 10;
    let row = 0;
    while (placed.some((q) => q.row === row && Math.abs(q.x - x) < width)) row++;
    placed.push({ x, row });

    const flip = x + width > L + pw;
    ctx.save();
    ctx.textAlign = flip ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = m.color;
    ctx.fillText(m.label, x + (flip ? -5 : 5), T + 6 + row * 14);
    ctx.restore();
    ctx.textBaseline = 'middle';
  }

  for (const c of p.curves) {
    ctx.beginPath();
    let started = false;
    for (const [xv, yv] of c.points) {
      const yy = p.yLog && yv <= 0 ? null : py(yv);
      if (yy === null || !Number.isFinite(yy)) {
        started = false;
        continue;
      }
      const xx = px(xv);
      if (!started) {
        ctx.moveTo(xx, yy);
        started = true;
      } else {
        ctx.lineTo(xx, yy);
      }
    }
    ctx.strokeStyle = c.color;
    ctx.lineWidth = c.width ?? 1.9;
    ctx.lineJoin = 'round';
    if (c.dashed) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = '#8ea0c2';
  if (p.xLabel) {
    ctx.textAlign = 'center';
    ctx.fillText(p.xLabel, L + pw / 2, h - 9);
  }
  if (p.yLabel) {
    ctx.save();
    ctx.translate(13, T + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText(p.yLabel, 0, 0);
    ctx.restore();
  }
}

export function Chart(props: ChartProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const redraw = () => render(el, propsRef.current);
    redraw();
    const ro = new ResizeObserver(redraw);
    ro.observe(el);
    return () => ro.disconnect();
  });

  return <canvas ref={ref} style={{ height: props.height ?? 260, width: '100%' }} />;
}
