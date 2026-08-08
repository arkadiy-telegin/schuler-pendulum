/** Mean radius of the Earth, metres. */
export const R_EARTH = 6_371_000;

/** Standard gravity, m/s^2. */
export const G0 = 9.80665;

/** Schuler angular frequency, sqrt(g/R) ~ 1.2407e-3 rad/s. */
export const SCHULER_OMEGA = Math.sqrt(G0 / R_EARTH);

/** Schuler period, ~5064 s = 84.4 min. */
export const SCHULER_PERIOD = (2 * Math.PI) / SCHULER_OMEGA;

export const SCHULER_PERIOD_MIN = SCHULER_PERIOD / 60;

/** One g expressed in m/s^2, for acceleration controls. */
export const ONE_G = G0;

export const ARCMIN = Math.PI / (180 * 60);
export const ARCSEC = ARCMIN / 60;
export const DEG = Math.PI / 180;
export const DEG_PER_HOUR = DEG / 3600;
export const MICRO_G = G0 * 1e-6;
export const NAUTICAL_MILE = 1852;
