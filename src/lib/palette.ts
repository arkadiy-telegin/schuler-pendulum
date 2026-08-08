export const COLORS = {
  schuler: '#3ee0b0',
  short: '#fbbf24',
  long: '#a78bfa',
  danger: '#fb7185',
  info: '#60a5fa',
  text: '#e3eaf9',
  muted: '#8ea0c2',
  dim: '#5d6f92',
  line: '#1e2a45',
  lineSoft: '#17223a',
  panel: '#0e162a',
  bg: '#070b14',
} as const;

/** Fills the Earth disc with a little depth so the surface reads clearly. */
export function paintEarth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  opts: { label?: boolean } = {},
) {
  const grad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.05, cx, cy, r);
  grad.addColorStop(0, '#1b4a86');
  grad.addColorStop(0.55, '#123258');
  grad.addColorStop(1, '#0a1c34');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // faint latitude rings for a sense of scale
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.10)';
  ctx.lineWidth = 1;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (r * k) / 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  if (opts.label !== false) {
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.strokeStyle = 'rgba(190, 215, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  ring?: string,
) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (ring) {
    ctx.strokeStyle = ring;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

export function labelAt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  align: CanvasTextAlign = 'left',
) {
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
