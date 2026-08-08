import { ARCMIN, ARCSEC, DEG } from './constants';

const SUPERSCRIPT: Record<string, string> = {
  '-': '\u207b',
  '0': '\u2070',
  '1': '\u00b9',
  '2': '\u00b2',
  '3': '\u00b3',
  '4': '\u2074',
  '5': '\u2075',
  '6': '\u2076',
  '7': '\u2077',
  '8': '\u2078',
  '9': '\u2079',
};

/** 3 -> "\u00b3", -12 -> "\u207b\u00b9\u00b2" */
export function superscript(n: number): string {
  return String(n)
    .split('')
    .map((c) => SUPERSCRIPT[c] ?? c)
    .join('');
}

function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '\u221e' : '\u2212\u221e';
  if (x === 0) return '0';
  const abs = Math.abs(x);
  if (abs >= 1e5 || abs < 1e-4) {
    const [mantissa, exp] = x.toExponential(digits - 1).split('e');
    return `${Number(mantissa)}\u00d710${superscript(Number(exp))}`;
  }
  return Number(x.toPrecision(digits)).toString();
}

/** Angle with an automatically chosen unit: degrees, arcminutes or arcseconds. */
export function fmtAngle(rad: number, digits = 3): string {
  const abs = Math.abs(rad);
  if (abs === 0) return '0';
  if (abs >= 0.5 * DEG) return `${sig(rad / DEG, digits)}\u00b0`;
  if (abs >= 0.5 * ARCMIN) return `${sig(rad / ARCMIN, digits)}\u2032`;
  if (abs >= 0.05 * ARCSEC) return `${sig(rad / ARCSEC, digits)}\u2033`;
  return `${sig(rad / ARCSEC, digits)}\u2033`;
}

/** Just the unit symbol that fmtAngle would have picked, for axis labels. */
export function angleUnit(rad: number): { unit: string; scale: number } {
  const abs = Math.abs(rad);
  if (abs >= 0.5 * DEG) return { unit: '\u00b0', scale: DEG };
  if (abs >= 0.5 * ARCMIN) return { unit: '\u2032', scale: ARCMIN };
  return { unit: '\u2033', scale: ARCSEC };
}

export function fmtLength(m: number, digits = 3): string {
  const abs = Math.abs(m);
  if (abs >= 1e6) return `${sig(m / 1e6, digits)} Mm`;
  if (abs >= 1000) return `${sig(m / 1000, digits)} km`;
  if (abs >= 1) return `${sig(m, digits)} m`;
  if (abs >= 0.01) return `${sig(m * 100, digits)} cm`;
  return `${sig(m * 1000, digits)} mm`;
}

export function fmtDuration(s: number, digits = 3): string {
  if (!Number.isFinite(s)) return '\u221e';
  const abs = Math.abs(s);
  if (abs >= 86400) return `${sig(s / 86400, digits)} d`;
  // Switching to hours only past two of them keeps the headline number of this
  // whole project readable as "84.4 min" rather than "1.41 h".
  if (abs >= 7200) return `${sig(s / 3600, digits)} h`;
  if (abs >= 90) return `${sig(s / 60, digits)} min`;
  return `${sig(s, digits)} s`;
}

/** Compact clock for the running simulation time. */
export function fmtClock(s: number): string {
  const total = Math.max(0, Math.floor(s));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

export function fmtSpeed(mps: number, digits = 3): string {
  if (Math.abs(mps) >= 1000) return `${sig(mps / 1000, digits)} km/s`;
  return `${sig(mps, digits)} m/s`;
}

export function fmtAccel(a: number, digits = 3): string {
  return `${sig(a, digits)} m/s\u00b2`;
}

export function fmtNumber(x: number, digits = 3): string {
  return sig(x, digits);
}
