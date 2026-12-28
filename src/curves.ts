export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before a, 1 after b, and a soft way between them. */
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Sets off slowly and arrives slowly. */
export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Leads through given places at given times, never back and without a jolt; it comes to rest at the last one. */
export function steps(times: number[], places: number[], time: number): number {
  const last = times.length - 1;
  if (time <= times[0]) return places[0];
  if (time >= times[last]) return places[last];
  const pace = (i: number) => (places[i + 1] - places[i]) / (times[i + 1] - times[i]);
  // The harmonic mean of the paces on both sides keeps the curve from overshooting.
  const slope = (i: number) => (i === 0 ? pace(0) : i === last ? 0 : 2 / (1 / pace(i - 1) + 1 / pace(i)));
  const i = times.findIndex((at) => at > time) - 1, long = times[i + 1] - times[i], u = (time - times[i]) / long, u2 = u * u, u3 = u2 * u;
  return places[i] * (2 * u3 - 3 * u2 + 1) + slope(i) * long * (u3 - 2 * u2 + u) + places[i + 1] * (3 * u2 - 2 * u3) + slope(i + 1) * long * (u3 - u2);
}
