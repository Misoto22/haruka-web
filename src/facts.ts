import { AU_KM, EARTH, LIGHT, PC_LY, SUN, bodyOf, distanceOf, placeAt, yearOf, type Body } from './bodies';
import { inWords } from './scale';
import { Vector3 } from 'three';
import { isRemote, LOCAL_GROUP, type Deep } from './deep';
import { GALACTIC } from './galaxy';
import { dayWords, t } from './i18n';
import { zoneOf } from './route';
import type { Pair } from './locales/types';

/** Numbers come from the body, words from the language. */
/** Where a spacecraft is just now, and how fast. */
function craftFacts(body: Body): Pair[] {
  const { facts, names } = t, { launched, rocket, agencies, stops, lost, ended, then } = body.craft!, now = Date.now(), at = placeAt(body, now), around = body.host ?? body.planet, planet = around && bodyOf(around)!;
  const all: Pair[] = [facts.launched(dayWords(launched)), facts.rocket(rocket)], far = at.length() * AU_KM, days = yearOf(body), MINUTE = 60_000;
  if (planet) {
    all.push(far < planet.radiusKm * 2 ? facts.height(craftAway(body)) : facts.apart(names[planet.key], craftAway(body)));
    if (days) all.push(facts.circuit(days));
  } else {
    all.push([t.from(names[SUN.key]), t.au(at.length())], facts.signal((at.distanceTo(placeAt(EARTH, now)) * AU_KM) / LIGHT / 3600));
  }
  // Webb stays with the Earth; its own speed says nothing.
  if (!planet || days) all.push(facts.speed((placeAt(body, now + MINUTE).distanceTo(at) * AU_KM) / 60));
  if (stops && !planet) all.push(facts.zone(zoneOf(body, now)));
  if (then) all.push(facts.then(dayWords(`${then}-15`, { year: 'numeric', month: 'long' })));
  return [...all, facts.contact(lost, ended ? Number(ended.slice(0, 4)) : undefined), facts.agencies(agencies)];
}

/** Its height when it is close over the ground, or else its distance from the planet or the Sun. */
export function craftAway(body: Body): string {
  const around = body.host ?? body.planet, far = placeAt(body, Date.now()).length(), km = far * AU_KM, ground = around ? bodyOf(around)!.radiusKm : 0;
  return ground ? t.km(km < ground * 2 ? km - ground : km) : t.au(far);
}

export function factsOf(body: Body): Pair[] {
  if (body.craft) return craftFacts(body);
  const { facts, names, bodies } = t, { star, dayHours, moons, visit } = body, { more } = bodies[body.key];
  const all: Pair[] = [facts.diameter(body.radiusKm * 2)];
  if (star) all.push(facts.surface(star.surfaceC), facts.age(star.ageYears), facts.spin(star.spinDays));
  if (dayHours) all.push(facts.day(dayHours));
  if (body.planet) all.push(facts.apart(t.names[body.planet], t.km(distanceOf(body) * AU_KM)), facts.circuit(yearOf(body)));
  else if (body.orbit) all.push(facts.year(yearOf(body)));
  if (moons !== undefined) all.push(facts.moons(moons));
  if (visit) all.push(facts.visit(visit.year, names[visit.craft]));
  if (more) all.push(more);
  return all;
}

/** To the nearest hundred light-years, or to two digits for another large galaxy: nobody knows it better. */
export const awayOf = (deep: Deep) => {
  const lightYears = deep.at.length() * PC_LY;
  return t.ly(isRemote(deep) ? Number(lightYears.toPrecision(2)) : Math.round(lightYears / 100) * 100);
};

/** The gas and most stars of the Milky Way keep within about this many parsecs of its middle plane. */
const DISC = 1_000;
const plane = new Vector3(0, 1, 0).applyQuaternion(GALACTIC);

function whereOf(deep: Deep): string {
  const { ui } = t, { kind, guest, at } = deep, height = at.dot(plane);
  if (isRemote(deep)) return at.length() < LOCAL_GROUP ? ui.inGroup : ui.beyondGroup;
  if (kind === 'satellite') return ui.outside;
  if (kind === 'hole') return ui.middle;
  if (guest) return ui.guest;
  return Math.abs(height) < DISC ? ui.inDisc : height > 0 ? ui.aboveDisc : ui.belowDisc;
}

export function deepFacts(deep: Deep): Pair[] {
  const { radius, mass, kind } = deep, { ui } = t, all: Pair[] = [[ui.where, whereOf(deep)], [ui.away, awayOf(deep)]];
  // A cluster or a cloud has no edge, but the picture has.
  all.push(kind === 'hole' ? t.facts.diameter(radius * 2 * AU_KM) : [ui.across, inWords(radius * 2)]);
  if (mass) all.push([ui.mass, t.suns(mass)]);
  return all;
}
