import { inApp } from './apps';
import type { Low } from './crafts';
import data from './crafts.json';

declare const SITE: string;
/** Copies of this page elsewhere ask nothing of the site. */
const on = import.meta.env.PROD && (inApp || location.origin === SITE);

async function renew() {
  // The page does not wait long for them: those that came with it are at most a little off.
  const answer = await fetch(`${SITE}/api/orbits`, { signal: AbortSignal.timeout(1500) });
  if (!answer.ok) return;
  const all = await answer.json() as Record<string, Partial<Low> | undefined>;
  for (const [key, low] of Object.entries(data.low)) {
    const fresh = all[key];
    // An app or a page from the cache may be older than the data, but data must never be older than the page.
    if (fresh && (Object.keys(low) as (keyof Low)[]).every((name) => Number.isFinite(fresh[name])) && fresh.epoch! > low.epoch) Object.assign(low, fresh);
  }
}
/** The orbits of the station and Hubble as measured lately, before anything is placed on them. */
export const renewed: Promise<void> = on ? renew().catch(() => undefined) : Promise.resolve();
