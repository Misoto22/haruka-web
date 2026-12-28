import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Line, Matrix4, PCFShadowMap, PerspectiveCamera, Points, Quaternion, Scene,
  ShaderMaterial, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { begin, count as note } from './count';
import { asked, follow, homeLink, linkIn, onPlace, onReturn, storyLink } from './visited';
import { warm, warmNext } from './warm';
import { AU_KM, BODIES, DAY, EARTH, MOON, PC_AU, PC_LY, SOLAR, SUN, bodyOf, distanceOf, gone, placeAt, planetOf, track, type Body } from './bodies';
import { CONSTELLATIONS, Figures } from './constellations';
import { IMAGES } from './sources';
import { CRAFTS, earthTurn, turned } from './crafts';
import { SITES } from './sites';
import { DEEP, elsewhere, Hole, HOLES, HOMES, isDrawn, isGalaxy, isRemote, Picture, SHOTS, type Deep } from './deep';
import { Pulsar } from './pulsar';
import { Comet, COMET_REACH } from './comet';
import { HOST, near as nearSystem, share as shareOf, Worlds, type World } from './worlds';
import { awayOf, craftAway, deepFacts, factsOf, siteFacts, siteKind, starAbout, starFacts } from './facts';
import { FAMOUS } from './famous';
import { CENTER, GALACTIC, Galaxy, NORTH, SUPERGALACTIC } from './galaxy';
import { openGlossary } from './glossary';
import { cardFor } from './card/which';
import { Globe, globesOf, shifted, type Model, type Slot } from './globe';
import { Heavens } from './heavens';
import { Nearby } from './nearby';
import { Passing } from './passing';
import { Hull } from './hull';
import { DOT_FRAGMENT, DOT_VERTEX, NEARBY_FRAGMENT, NEARBY_VERTEX, ORBIT_FRAGMENT, ORBIT_VERTEX, STARS_FRAGMENT, STARS_VERTEX } from './glsl';
import { hold, LANGUAGES, language, onLanguage, speak, t, spanOf } from './i18n';
import { Circling, besideAt, moonTrack } from './moving';
import { Pace } from './pace';
import { Dive } from './dive';
import { facing, Glide, Relay } from './glide';
import { Sizes } from './sizes';
import { BESIDE, NOZZLES } from './burns';
import { Flyby } from './flyby';
import { HELIOPAUSE, middleOf, nameOf, Route, type Scene as Closeup, zoneOf } from './route';
import { hasRoute, Trace } from './trace';
import { momentOf, SEEN, takerOf } from './seen';
import { again } from './again';
import { board } from './music';
import { readOn } from './reading';
import { underlined } from './underline';
import { inApp, offerApps } from './apps';
import { keepOffline } from './offline';
import { toggleFull, watchFull } from './full';
import { buildIndex, type Chapter, markIndex, sidebar } from './sidebar';
import type { Launch } from './launch';
import type { Ground } from './ground';
import { endingOf, isCrash, landingOf, LANDINGS, MODELS, type Landing } from './landings';
import { closerBy, distanceAt, END, GALAXY, GROUP, inWords, NEIGHBOURS, placeOf, REALM } from './scale';
import { clamp, ease, mix, smooth } from './curves';
import { firstOn, isPlain, OWNERS, type Nation, PART_KEYS, PARTS, type Part as StationPart } from './parts';
import { renewed } from './live';
import { isReady, loadFlights, passedAt, wayOf, type Pass } from './flights';
import { Catalogue, makeOf, starName, type Star } from './stars';
import { layout, measure } from './theme';
import './credits';
import './fold';
import './phone';
import { Edges } from './edges';
import { Glass } from './glass';
import { pageBelow, SystemGlass } from './system';
import { buildRuler, drawLabels, fillCard, fillSteady, moveRuler, pick, showCard, showLayers, showList, showParts, type Entry, type Fact, type Part, showMode, turning, type Label, type Stop } from './ui';
import './style.css';

/** Angle of view from top to bottom, and half the screen's height at distance 1. */
const FOV = 35, HALF = Math.tan((FOV * Math.PI) / 360);
const calm = matchMedia('(prefers-reduced-motion: reduce)'), coarse = matchMedia('(pointer: coarse)');

/** Where a planet stands in the picture behind one of its moons, or alone. */
interface Behind { x: number; y: number; radius: number; bright: number }

interface Flight {
  from: Target;
  to: Target;
  t: number;
  seconds: number;
  start: number;
  end: number;
  hump: number;
  away: number;
  /** Its highest point. */
  top: { t: number; au: number };
  /** How the view turns on a way to or from a spacecraft: from yaw and pitch, by so much. */
  turn?: { yaw: number; pitch: number; by: { yaw: number; pitch: number } };
  /** Between bodies of one family the camera glides over directly. */
  glide?: (Glide | Relay | Dive) & { yaw: number; pitch: number; hold: { x: number; y: number }; behind?: Behind };
}

/** What the camera looks at. Places are parsecs from the Sun. */
interface Target {
  key: string;
  readonly name: string;
  at: Vector3;
  radius: number;
  globe: Model;
  body?: Body;
  star?: Star;
  deep?: Deep;
}

class NoGraphics extends Error {}

async function start() {
  measure();
  // Fingers and keys are for `canvas`; the picture may lie in a page below this one.
  const canvas = pick<HTMLCanvasElement>('#sky'), drawn = pageBelow(canvas);
  // Neither the glass of the apps nor that of old browsers looks at the picture; the browser may then smooth its edges, or leave them.
  const own = drawn === canvas && Glass.looks;
  let renderer: WebGLRenderer;
  const card = drawn === canvas ? await cardFor(drawn, asked ?? 'earth', !!(landingOf(asked) ?? bodyOf(asked ?? '')?.craft)) : null;
  try { renderer = card?.asRenderer ?? new WebGLRenderer({ canvas: drawn, antialias: !own, powerPreference: 'high-performance' }); } catch (error) { throw new NoGraphics('WebGL 2 is missing', { cause: error }); }
  drawn.addEventListener('webglcontextrestored', again);
  const edges = own && !card ? new Edges(renderer.getContext() as WebGL2RenderingContext) : null;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000);
  // On for good: the shaders of whatever is lit are others without it, and would be made anew after every landing and launch.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const [catalogue] = await Promise.all([Catalogue.load(), renewed]), glass = drawn !== canvas ? new SystemGlass() : new Glass([{ on: '#card .sheet', frost: 15 }, { on: '#tour, body:not(.opened) #card .actions button', frost: 3 }, { on: '#side .pane', frost: 30, edge: 0.6 }, { on: '#side .bar', frost: 30, edge: 0.6 }, { on: '#side .drop', frost: 1.2, edge: 0.3, over: true }]);

  // --- things in the sky ---
  const sky = new Scene(), stage = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1e-5, 1e14), near = new PerspectiveCamera(FOV, 1, 0.1, 100);
  /** For finding a place on a globe that is already drawn. */
  const lent = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const flat = { transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending };

  const starMaterial = new ShaderMaterial({
    ...flat, vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT,
    uniforms: { uDistance: { value: 1 }, uLimit: { value: 6.5 }, uPixel: { value: 1 }, uGain: { value: 1 }, uNear: { value: 5 } },
  });
  const starField = new Points(catalogue.geometry, starMaterial);
  starField.frustumCulled = false;
  sky.add(starField);

  const figures = new Figures(catalogue);
  starField.add(figures.lines);

  const galaxy = new Galaxy();
  sky.add(galaxy.group);
  const nearby = new Nearby(new ShaderMaterial({ ...flat, vertexShader: NEARBY_VERTEX, fragmentShader: NEARBY_FRAGMENT, uniforms: { uPixel: starMaterial.uniforms.uPixel, uGain: { value: 0 } } }));
  sky.add(nearby.points);
  const passing = [1, 2].map((salt) => new Passing(sky, flat, starMaterial.uniforms.uPixel, salt));
  const heavens = new Heavens();
  sky.add(heavens.mesh);

  const now = new Date();
  const system = new Group();
  sky.add(system);
  const orbitGain = { value: 0 }, dotGain = { value: 0 }, pixel = { value: 1 };
  const places = new Map<string, Vector3>();
  /** The ways of the moons, drawn around their planet. */
  const moonWays = new Group(), moonGain = { value: 0 };
  sky.add(moonWays);
  for (const body of SOLAR) {
    const { planet, host } = body, path = planet ? moonTrack(body, now) : track(body, now).path, at = (path[0] ?? new Vector3()).clone().divideScalar(PC_AU);
    places.set(body.key, planet ? at.add(places.get(host ?? planet)!) : at);
    if (!path.length) continue;
    const geometry = new BufferGeometry().setFromPoints(path);
    geometry.setAttribute('aBehind', new BufferAttribute(Float32Array.from(path, (_, i) => i / (path.length - 1)), 1));
    const line = new Line(geometry, new ShaderMaterial({
      ...flat, vertexShader: ORBIT_VERTEX, fragmentShader: ORBIT_FRAGMENT,
      uniforms: { uColor: { value: new Color().setStyle(body.glow, 'srgb-linear').multiplyScalar(planet ? 0.8 : body.minor ? 0.16 : 1) }, uGain: planet ? moonGain : orbitGain, uShift: { value: 0 }, uWhirl: { value: 0 } },
    }));
    line.frustumCulled = false;
    line.name = planet ?? '';
    if (host) line.position.copy(besideAt(MOON, now.getTime()));
    line.userData.body = body;
    (planet ? moonWays : system).add(line);
  }
  const trace = new Trace(pixel);
  system.add(trace.group);
  const dotPlaces = new BufferAttribute(new Float32Array(SOLAR.length * 3), 3);
  const dotSizes = new BufferAttribute(new Float32Array(SOLAR.length), 1);
  const dots = new BufferGeometry();
  dots.setAttribute('position', dotPlaces);
  dots.setAttribute('aSize', dotSizes);
  dots.setAttribute('aColor', new BufferAttribute(new Float32Array(SOLAR.flatMap((b) => new Color().setStyle(b.glow, 'srgb-linear').toArray())), 3));
  const dotPoints = new Points(dots, new ShaderMaterial({ ...flat, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, uniforms: { uPixel: pixel, uGain: dotGain } }));
  dotPoints.frustumCulled = false;
  sky.add(dotPoints);

  // --- where we are ---
  const sharpness = renderer.capabilities.getMaxAnisotropy(), balls = globesOf(SOLAR.filter((b) => !b.craft && b.kind !== 'comet'), sharpness);
  const solar: Target[] = SOLAR.map((body) => ({
    key: body.key, get name() { return t.names[body.key]; }, at: places.get(body.key)!, radius: body.kind === 'comet' ? COMET_REACH : body.radiusKm / AU_KM, globe: body.craft ? new Hull(body.craft, NOZZLES[body.key]) : body.kind === 'comet' ? new Comet(places.get(body.key)!) : balls.get(body.key)!, body,
  }));
  const asTarget = (star: Star): Target => ({
    key: star.key, get name() { return star.name; }, at: star.at, radius: (SUN.radiusKm / AU_KM) * star.size, globe: new Globe(star.color, undefined, 1, makeOf(star)), star,
  });
  /** Photographs of what is far away; the black hole is drawn, and its photograph stands for it from afar. */
  const pictures = new Map(DEEP.filter(({ world }) => !world).map((deep) => [deep.key, new Picture(deep.key, sharpness)]));
  const worlds = new Worlds(sharpness);
  sky.add(worlds.ways);
  const deeps: Target[] = DEEP.map((deep) => ({
    key: deep.key, get name() { return t.deep[deep.key][0]; }, at: deep.at, radius: deep.radius, globe: deep.world ? worlds.globe(deep.key) : deep.kind === 'hole' ? new Hole(HOLES.get(deep.key)!) : deep.kind === 'pulsar' ? new Pulsar() : pictures.get(deep.key)!, deep,
  }));
  /** The star with seven planets, and those. */
  const system1 = deeps.filter(({ deep }) => deep!.world), host = system1[0];
  const famous = Object.values(FAMOUS).map((latin) => catalogue.find(latin));

  const sun = solar.find((s) => s.body === SUN)!, earth = solar.find((s) => s.body === EARTH)!;
  /** What the row below offers: the part of the sky one is in, until somebody opens another. */
  let part: Part = 'planets', opened: Part | null = null;
  /** The planet and its moons are one family; anything else stands alone. */
  const planetFor = new Map(solar.map((s) => [s, solar.find((p) => p.body === planetOf(s.body!))!]));
  /** What it goes around closely: its planet, or a moon of that. */
  const hostFor = new Map(solar.map((s) => [s, solar.find((p) => p.key === s.body!.host) ?? planetFor.get(s)!]));
  /** What fills the view behind a close-up: the planet of a moon or a spacecraft, and the Sun for the probe that flies through its outer layers. */
  const backdropOf = (target: Target) => (target.body?.planet ? hostFor.get(target)! : target.key === 'parker' ? sun : null);
  /** The same where it is before the viewer and not at his back. */
  const beforeOf = (target: Target) => (target.body?.facing ? null : backdropOf(target));
  const kin = (a: Target, b: Target) => !!a.body && !!b.body && planetFor.get(a) === planetFor.get(b);
  const andromeda = deeps.find((d) => d.key === 'm31')!, virgo = deeps.find((d) => d.key === 'm87')!;
  const [toAndromeda, toVirgo] = [andromeda, virgo].map(({ at }) => CENTER.clone().lerp(at, 0.5));

  const crafts = CRAFTS.map((body) => solar.find((s) => s.body === body)!);

  /** The flight of a probe that is being retraced, how far its view has come in, and how far that has moved the middle. */
  let route: Route | null = null, routeGain = 0, toldStop = '';
  const drift = new Vector3();
  /** Moons and spacecraft that go around a planet keep their place beside it while the years run. */
  const beside = new Map(solar.filter((s) => planetFor.get(s) !== s).map((s) => [s, s.at.clone().sub(planetFor.get(s)!.at)]));
  const circling = new Circling([...beside.keys()].map((s) => s.body!));
  /** Lets what goes around the planet in view do so, or puts everything back to where it is today. */
  function circle(family: Target | null, dt: number, moving: boolean) {
    if (!circling.step(family?.body ?? null, dt, moving)) return;
    for (const [s, off] of beside) {
      const time = now.getTime() + circling.ahead(s.body!);
      off.copy(besideAt(s.body!, time, now.getTime() + circling.ahead(MOON))).divideScalar(PC_AU);
      s.at.copy(planetFor.get(s)!.at).add(off);
    }
    for (const line of moonWays.children as Line[]) {
      const body = line.userData.body as Body;
      if (body.host) line.position.copy(besideAt(MOON, now.getTime() + circling.ahead(MOON)));
      if (body !== MOON) { (line.material as ShaderMaterial).uniforms.uShift.value = circling.rounds(body); continue; }
      // Its way changes from month to month, so the line is drawn anew behind it.
      const places = line.geometry.getAttribute('position') as BufferAttribute;
      moonTrack(MOON, new Date(now.getTime() + circling.ahead(MOON))).forEach((at, i) => places.setXYZ(i, at.x, at.y, at.z));
      places.needsUpdate = true;
    }
  }
  function setTime(time: number) {
    for (const s of solar) if (!beside.has(s)) s.at.copy(placeAt(s.body!, time)).divideScalar(PC_AU);
    for (const [s, off] of beside) s.at.copy(planetFor.get(s)!.at).add(off);
    for (const line of system.children) {
      const { body } = line.userData as { body?: Body };
      if (body) ((line as Line).material as ShaderMaterial).uniforms.uShift.value = gone(body, now.getTime(), time);
    }
  }
  /** Planets that would whirl while a flight is retraced fade away, and only their orbits stay: 1 is a planet that is gone. */
  const whirls = new Map<string, number>();
  function calmDown(dt: number) {
    for (const line of system.children) {
      const { body } = line.userData as { body?: Body };
      if (!body || body.minor) continue;
      const was = whirls.get(body.key) ?? 0, to = route ? route.whirl(body) : 0;
      const value = Math.abs(to - was) < 0.002 ? to : was + (to - was) * (calm.matches ? 1 : 1 - Math.exp(-dt * 5));
      whirls.set(body.key, value);
      ((line as Line).material as ShaderMaterial).uniforms.uWhirl.value = value;
    }
  }
  /** The side from which a flight is told best, how fast the view turns there on the way, and whether somebody has turned it by hand. */
  const bearing = { yaw: 0, pace: 0, free: false };
  const apartFrom = (to: number) => Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
  /** The launch leaves the view where it is; from there it goes over slowly while the line runs. */
  function turnToBearing(route: Route, dt: number) {
    if (pointers.size) bearing.free = true;
    if (route.lift) bearing.free = false;
    const off = apartFrom(bearing.yaw), wanted = bearing.free || route.lift || route.scene || route.short || !route.moving ? 0 : clamp(off * 0.6, -0.16, 0.16);
    bearing.pace += (wanted - bearing.pace) * (1 - Math.exp(-dt * 2.5));
    if (!route.scene && !route.lift && !bearing.free) yaw += bearing.pace * dt;
  }
  /** Where the Earth stood around the Sun in the last picture of a flight that is told beside it. */
  let turnedTo: number | null = null;
  /** How fast the sky runs by then: years pass in seconds, and the stars step back. */
  let spin = 0;
  /** The middle of the picture for what circles a point behind the Earth, half-way out to it. */
  const beyond = (route: Route) => (route.short ? amid(route.body) : behind.copy(turned([L2_KM / 2, 0, 0], route.time)).divideScalar(AU_KM * PC_AU));
  const behind = new Vector3(), L2_KM = 1.5e6;
  /** The middle of a long orbit, which the Earth is far from. */
  function amid(body: Body) {
    const { on, round } = SITES[body.key].near!;
    behind.set(0, 0, 0);
    if (on || round) return behind;
    if (body.host) return behind.copy(besideAt(body, now.getTime())).multiplyScalar(0.5 / PC_AU);
    const days = 360 / (body.orbit![6] / 36_525);
    for (let i = 0; i < 24; i++) behind.add(placeAt(body, now.getTime() + (i / 24) * days * DAY));
    // By the clock it stays far out for longest.
    return behind.multiplyScalar(0.66 / 24 / PC_AU);
  }
  const steady = (target: Target) => 1 - (whirls.get(target.key) ?? 0);
  /** Only the planets and the probe itself matter there. */
  const offRoute = (target: Target) => !!route && !route.near && !!target.body?.minor && target.body !== route.body;

  /** The picture goes dark, changes unseen, and comes back. */
  let dusk = 0, unseen: (() => void) | null = null;
  /** Waits in the dark for the ground of another world. */
  const waits = () => !!site && !site.lost && !site.view?.ready;
  function dip(then: () => void) { if (calm.matches) then(); else unseen = then; }
  function darken(dt: number) {
    const was = dusk;
    if (unseen) {
      dusk = Math.min(1, dusk + dt / 0.45);
      if (dusk === 1) { const then = unseen; unseen = null; then(); }
    } else if (dusk && !waits() && !(route && route.wait > 0 && !route.lift)) dusk = Math.max(0, dusk - dt / 0.7);
    if (dusk !== was) for (const part of [drawn, pick('#labels')]) part.style.opacity = dusk ? String(1 - ease(dusk)) : '';
  }

  function openRoute(craft: Target, moment?: number) {
    if (site) return leaveSite(() => openRoute(craft, moment));
    if (sizes) return closeSizes(() => openRoute(craft, moment));
    if (flight || swap) { next = { key: '', run: () => openRoute(craft, moment) }; return; }
    if (!isReady(craft.body!)) { const from = focus; void loadFlights().then(() => { if (!route && focus === from) openRoute(craft, moment); }, (error) => { console.warn('flight did not load', error); if (!route && focus === from && isReady(craft.body!)) openRoute(craft, moment); }); return; }
    note('use', 'mission');
    route = new Route(craft.body!, () => leaveRoute(() => visit(craft)), sharpness, calm.matches, (then) => dip(() => { then(); if (route && !route.lift && !route.short && !bearing.free) yaw = bearing.yaw; }));
    Object.assign(bearing, { pace: 0, free: false });
    if (!route.near || !route.short) trace.load(route);
    // It may be opened from a planet that the probe photographed: then nobody has asked for its model yet.
    if (craft !== focus) craft.globe.face(toward, up, time);
    turnedTo = null;
    spin = 0;
    toldStop = '';
    document.body.classList.add('routing');
    if (route.near) {
      visit(earth, placeOf(routeAu(), closest(earth)), true);
      aim = null;
      if (!route.short) besideEarth(route);
      if (!flight && !calm.matches) route.rewind();
      return;
    }
    visit(sun, placeOf(routeAu(), closest(sun)), true);
    // The way leads from the Sun on the left to the probe on the right, seen from a little above.
    // It also comes a little towards the viewer: a probe outside the solar wind must not look as if it were inside.
    const high = 0.34, { x, y, z } = craft.at.clone().normalize(), near = clamp((0.22 - y * Math.sin(high)) / (Math.hypot(x, z) * Math.cos(high)), -0.8, 0.8);
    const far = Math.atan2(x, z) - Math.acos(near);
    flight!.seconds = calm.matches ? 0.01 : 4;
    flight!.turn = { yaw, pitch, by: { yaw: Math.atan2(Math.sin(far - yaw), Math.cos(far - yaw)), pitch: high - pitch } };
    bearing.yaw = far;
    aim = null;
    route.wish = moment;
  }
  /** The Earth on the left and the point behind it on the right, both seen from a little above. */
  function besideEarth(route: Route) {
    const out = turned([1, 0, 0], route.time), to = bearing.yaw = Math.atan2(out.x, out.z) - 1.15, by = { yaw: Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)), pitch: 0.5 - pitch };
    if (flight) flight.turn = { yaw, pitch, by }; else { yaw = to; pitch = 0.5; }
  }
  function leaveRoute(then: () => void) {
    if (!route || route.leaving) return;
    showCard(false);
    route.finish(() => {
      const probe = probeNow().globe;
      if (probe instanceof Hull) probe.epoch = Infinity;
      route?.close();
      launch = null;
      route = null;
      setTime(now.getTime());
      document.body.classList.remove('routing');
      then();
    });
  }
  /** The bend past a planet, or an engine at work, while a flight is told from close by. */
  const flyby = new Flyby();
  let told: { scene: Closeup; yaw: number; pitch: number; by: { yaw: number; pitch: number }; free: boolean; blow: Vector3 } | null = null;
  const probeNow = () => solar.find((s) => s.body === route!.body)!;
  /** How far the view of a fly-by comes down from above its plane: the lower, the larger the planet can be with the probe still in the picture. */
  const LOW = 1.12;
  /** The first round of a probe that is caught is seen from higher up, so that its long way out shows how long it is. */
  const ROUND = 0.5;
  /** From where a fly-by is seen best: from above its plane, on the side of the Sun. */
  function sideOf(pass: Pass) {
    const { points, planet, at, caught } = pass;
    let low = caught ? ROUND : LOW;
    const out = points[0].clone().cross(passedAt(pass, at)).normalize(), sunward = placeAt(planet, at).normalize().negate(), lit = out.dot(sunward);
    if (Math.abs(lit) > 0.15 ? lit < 0 : out.y < 0) out.negate();
    const across = sunward.addScaledVector(out, -out.dot(sunward));
    if (across.lengthSq() < 0.01) return out;
    across.normalize();
    const from = () => out.clone().multiplyScalar(Math.cos(low)).addScaledVector(across, Math.sin(low));
    // The planet must not stand in front of the engine that is told of, nor of the probe, which is drawn far larger than it is.
    const hidden = (time: number) => { const way = from(), spot = passedAt(pass, time), deep = spot.dot(way); return deep < 0 && spot.addScaledVector(way, -deep).length() < (planet.radiusKm / AU_KM) * 1.2; };
    while (caught && low > -0.3 && caught.burn.some(hidden)) low -= 0.02;
    return from();
  }
  /** Turns the view towards the best side and back again, unless somebody turns it by hand. Returns what is looked at, and from how far. */
  function closeUpOf(route: Route) {
    const scene = route.scene!, { pass } = scene, target = pass ? solar.find((s) => s.body === pass.planet)! : probeNow(), probe = probeNow().globe as Hull;
    if (told?.scene !== scene) {
      const way = pass ? sideOf(pass) : toward, to = Math.atan2(way.x, way.z), high = clamp(Math.asin(way.y), -1.3, 1.3);
      told = { scene, yaw, pitch, by: { yaw: Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)), pitch: high - pitch }, free: !pass,
        // The engine points past the viewer, so that its gas is seen from the side.
        blow: new Vector3().crossVectors(up, toward).multiplyScalar(0.62).addScaledVector(up, -0.42).addScaledVector(toward, 0.66).normalize() };
      if (pass) flyby.load(pass);
      target.globe.face(way, up, time);
    }
    if (pointers.size) told.free = true;
    if (!told.free) { yaw = told.yaw + told.by.yaw * route.nearness; pitch = told.pitch + told.by.pitch * route.nearness; yawSpeed = pitchSpeed = 0; }
    probe.thrust = route.thrust;
    if (!pass) { probe.blow = told.blow; return { target, middle: target.at, away: closest(target) * 1.12 }; }
    // Which side of the planet is bright, and how much of it is seen, belongs to what is told.
    (target.globe as Globe).sun = { toward: placeAt(pass.planet, route.time).normalize().negate(), share: route.nearness };
    // The engine that lets a planet catch the probe blows ahead.
    probe.blow = route.thrust > 0 ? passedAt(pass, route.time + 60_000).sub(passedAt(pass, route.time - 60_000)).normalize() : null;
    // The view draws back with the probe, never comes nearer again, and moves on to the middle of the round.
    const { wide } = route, top = pass.caught?.top, far = top && route.time > top.time ? top.at.length() : passedAt(pass, route.time).length();
    const middle = top ? target.at.clone().addScaledVector(top.at, (wide * far * 0.5) / top.at.length() / PC_AU) : target.at;
    return { target, middle, away: Math.hypot(target.radius * 1.9, far * mix(0.85, 0.6, wide)) / (HALF * Math.min(0.75, (innerWidth / innerHeight) * (layout.phone ? 0.8 : 0.46))) };
  }
  /** Distance from which the way so far fits beside the words. */
  const routeAu = () => route!.near ? (route!.near / AU_KM) * Math.exp(route!.zoom) : (route!.reach * Math.exp(route!.zoom)) / (HALF * Math.min(0.75, (innerWidth / innerHeight) * (layout.phone ? 0.8 : 0.46)));
  const tellStop = () => fillSteady(() => {
    const { date, title, about, facts } = route!.words();
    const end = route!.stop === route!.keys.length - 1 && endingOf(route!.body.key);
    fillCard(`${probeNow().name} · ${date}`, title, about, facts, end ? [[t.ui.watchEnd, () => openSite(end)]] : []);
  });

  /** The launch in the picture, how far it covers the solar system, and what is left of that. */
  let launch: Launch | null = null, liftGain = 0, veil = 1;
  let focus = earth;
  let place = 0, goal = 0, placeSpeed = 0;
  const aimSpeed = { yaw: 0, pitch: 0 };
  // The page opens with the middle of the Milky Way behind the Earth.
  let { yaw, pitch } = overStation(), yawSpeed = 0, pitchSpeed = 0;
  /** Among the stars the view is lifted, so that it must turn further down to reach what stands above the pole. */
  /** The disc around a black hole is never seen from below: this much lower than from where it is met. */
  const LEVEL = 0.02;
  /** Nobody looks from right above or below, where the view would spin. */
  const STEEPEST = 1.45;
  /** From higher above it the disc would only be a flat ring: what makes it worth seeing is how its far side is bent up over the shadow. */
  const OPEN = 0.5;
  /** How far the view is lifted to a black hole beyond what the place on the journey lifts it by itself. */
  const pitchOf = (target: Target, at = rest(target)) => (SHOTS.get(target.key)?.pitch ?? 0) - raise(at);
  /** How much the view belongs to a black hole, and which. */
  const atHole = () => { const near = flight && flight.t > 0.5 ? flight.to : focus; return { near, share: near.deep?.kind === 'hole' ? 1 - smooth(0.02, 0.14, Math.abs(place - rest(near))) : 0 }; };
  const lowest = () => { const { near, share } = atHole(); return mix(-STEEPEST - LIFT * smooth(0.05, 0.22, place), pitchOf(near) - LEVEL, share); };
  const highest = () => { const { near, share } = atHole(); return mix(STEEPEST, OPEN - raise(rest(near)), share); };
  /** How much is seen of the model of our galaxy, and of its band as a photograph. The fastest flights pass from one to the other within a single picture, so both take their time. */
  let galaxyGain = 0, bandGain = 0;
  const eased = (was: number, to: number, dt: number) => (calm.matches ? to : was + clamp(to - was, -dt / 0.4, dt / 0.4));
  let swap: { from: Target; t: number; ahead: boolean } | null = null;
  let flight: Flight | null = null;
  let tour: { t: number; from: number; to: number; seconds: number; yaw?: [start: number, group: number, end: number] } | null = null;
  /** What was asked for during a flight; it starts as soon as the flight ends. */
  let next: { key: string; run: () => void } | null = null;
  let said = '', touched = false, hover = -1, overDeep = false;

  // --- constellations ---
  type Mode = 'roam' | 'stars';
  let mode: Mode = 'roam', aim: { yaw: number; pitch: number } | null = null;
  let figure = 'Ori';
  let figureGain = 0, starGain = 0, craftGain = 1, wayGain = 1, windGain = 1;
  /** What the journey shows besides the stars and the bodies of the solar system. */
  const layers = { crafts: true, stars: false, orbits: true, wind: true };
  /** How far the view is lifted among the stars, so that a figure stands above its words. */
  const LIFT = 0.42;
  const raise = (place: number) => LIFT * smooth(0.05, 0.22, place) + 0.22 * smooth(0.75, 1, place);
  const SKY = 0.37;
  /** Where the present mode is seen best, as last worked out. */
  let fitted = 0;
  const home = () => (fitted = mode === 'stars' ? SKY : rest(focus));

  function face(key: string) {
    figure = key;
    const from = figures.middle(key).clone().normalize().negate();
    aim = { yaw: Math.atan2(from.x, from.z), pitch: Math.asin(from.y) - LIFT };
    tellFigure();
    if (Math.abs(place - SKY) > 0.02 && !flight) { tour = null; goal = SKY; }
  }

  const brightOf = (key: string): Fact[] => {
    const star = figures.brightest(key), known = catalogue.named.get(star);
    return known ? [[t.brightest, starName(known.latin)], [t.from(t.names.earth), inWords(Math.hypot(...catalogue.places.subarray(star * 3, star * 3 + 3)) * PC_AU)]] : [];
  };
  const tellFigure = () => {
    fillSteady(() => {
      const [name, second, about] = t.constellations[figure];
      fillCard(second, name, about, brightOf(figure), readOn(figure, () => t.constellations[figure][0]));
    });
    const { name } = before?.focus ?? focus;
    pick('#leave span').textContent = name;
    pick('#leave').ariaLabel = t.backTo(name);
  };

  /** Turns to a constellation. */
  function gaze(key: string) {
    figure = key;
    if (mode === 'stars') face(key); else setMode('stars');
  }

  const tellLayers = () => showLayers(layers, mode === 'stars');
  function toggleLayer(layer: keyof typeof layers) {
    layers[layer] = !layers[layer];
    touch();
    tellLayers();
    if (layer === 'orbits' || layer === 'wind') return;
    const headed = flight?.to ?? focus;
    if (layer === 'stars') {
      // Close to a body there is hardly any sky: the view turns to the stars. From farther away the figures come in where they are.
      if (layers.stars ? place < 0.05 : mode === 'stars') setMode(layers.stars ? 'stars' : 'roam');
      return;
    }
    if (layers.crafts) opened = 'crafts';
    // Nobody stays at what is no longer shown.
    else if (headed.body?.craft) visit(hostFor.get(headed) === headed ? earth : hostFor.get(headed)!);
    else describe(headed);
    if (!layers.crafts && opened === 'crafts') opened = null;
  }
  function openPart(wanted: Part) {
    if (wanted === 'crafts' && !layers.crafts) toggleLayer('crafts');
    opened = wanted;
    touch();
  }

  /** Where the view was before it turned to the constellations. */
  let before: { focus: Target; place: number; yaw: number; pitch: number } | null = null;
  function setMode(wanted: Mode) {
    if (site) return leaveSite(() => setMode(wanted));
    if (sizes) return closeSizes(() => setMode(wanted));
    if (route) return leaveRoute(() => setMode(wanted));
    if (flight || swap) { next = { key: '', run: () => setMode(wanted) }; return; }
    if (wanted === 'stars' && mode === 'roam') before = { focus, place: goal, yaw, pitch };
    mode = wanted;
    if (wanted === 'stars') { layers.stars = true; note('use', 'constellations'); }
    tellLayers();
    tour = null;
    showMode(wanted);
    showCard(false);
    touch();
    if (wanted === 'stars') {
      // The figures are drawn as they are seen from here; from another star they would fall apart.
      if (focus.body) goal = home(); else visit(earth, home(), true);
      face(figure);
      return;
    }
    const { focus: to, place: end, ...view } = before ?? { focus, place: home(), yaw, pitch: 0.16 };
    before = null;
    if (to === focus) { goal = end; describe(focus); } else visit(to, end, true);
    aim = view;
  }

  /** Who took the pictures of a body. One that has no line to retrace is visited instead. */
  function witnessesOf(key: string) {
    const seen = SEEN[key];
    return seen && { how: t.seen[seen.how ?? 'light'], by: seen.shots.map((shot) => {
      const body = takerOf(shot), taker = body && solar.find((s) => s.body === body);
      return { name: body ? t.names[body.key] : shot.by === 'Viking 2' ? t.names.viking1.replace('1', '2') : shot.by, tool: shot.tool, when: spanOf(shot), craft: body?.craft!.file, go: taker && (() => { if (hasRoute(body) && !SITES[body.key]?.near) openRoute(taker, momentOf(shot)); else visit(taker); }) };
    }) };
  }

  /** So many landings fit on the card of a world; where there are more, a button leads to the row with all of them. */
  const MOST = 3;
  /** The planet or the Sun of what is shown, what belongs to it, and the Earth to compare with, all at one scale. */
  let sizes: { view: Sizes; of: Target[]; open: boolean; then?: () => void } | null = null, sizeGain = 0;
  /** A place where something came down, watched from the ground there; `lost` if it could not be fetched. */
  let site: { one: Landing; view: Ground | null; lost: boolean } | null = null;
  const worldOf = (one: Landing) => solar.find((s) => s.key === (landingOf(one.key) ? one.world : one.key))!;
  function openSite(one: Landing) {
    if (sizes) return closeSizes(() => openSite(one));
    if (route) return leaveRoute(() => openSite(one));
    if (site?.one === one) return replaySite();
    if (flight || swap) { next = { key: one.key, run: () => openSite(one) }; return; }
    if (mode !== 'roam') setMode('roam');
    const world = worldOf(one);
    if (world !== focus && !site) { visit(world); next = { key: one.key, run: () => openSite(one) }; return; }
    note('use', 'landing');
    tour = null;
    goal = rest(focus);
    showCard(false);
    document.body.classList.add('grounded');
    dip(() => {
      site?.view?.dispose();
      // From the ground of one world to that of another the way is not shown.
      if (world !== focus) standBy(world);
      const here: NonNullable<typeof site> = { one, view: null, lost: false };
      site = here;
      import('./ground').then(async ({ Ground }) => {
        if (site !== here) return;
        here.view = new Ground(one, landingOf(one.key) ? undefined : world.body!.craft!.file);
        await here.view.build(sharpness);
        if (calm.matches) here.view.t = here.view.times.end;
      }).catch((error: unknown) => { console.warn('the ground did not load', error); if (site === here) { here.lost = true; leaveSite(); } });
      tellSite();
    });
  }
  const replaySite = () => dip(() => site?.view?.replay());
  const tellSite = () => fillSteady(() => {
    const { one } = site!, [name, about] = t.landings[one.key], world = worldOf(one), url = landingOf(one.key) ? MODELS[one.figure]?.[1] : world.body!.craft!.source;
    fillCard(`${t.names[one.world]} · ${siteKind(one)}`, name, about, siteFacts(one), [...(landingOf(one.key) ? readOn(one.key, () => t.landings[one.key][0]) : []), [t.ui[one.arrival === 'burn' ? 'watchBurn' : isCrash(one) ? 'watchCrash' : 'watchLanding'], replaySite], [t.backTo(world.name), () => leaveSite()]], url ? [`${t.ui.model}: NASA`, url] : undefined);
  });
  function leaveSite(then?: () => void) {
    if (!site) return then?.();
    showCard(false);
    dip(() => {
      site?.view?.dispose();
      site = null;
      document.body.classList.remove('grounded');
      blockedAt = -Infinity;
      if (then) then(); else describe(focus);
    });
  }
  /** Those of a world, for its card. */
  const sitesOf = (key: string) => LANDINGS.filter(({ world }) => world === key);
  function openSizes(target: Target) {
    if (site) return leaveSite(() => openSizes(target));
    if (flight || swap || route || sizes) return;
    note('use', 'true-sizes');
    const main = planetFor.get(target)!, moonsOf = (planet: Target) => solar.filter((s) => planetFor.get(s) === planet && s !== planet && !s.body!.craft);
    const own = main === sun ? BODIES.filter((b) => b !== sun.body && !b.kind).map((b) => solar.find((s) => s.body === b)!) : moonsOf(main);
    const beside = main === sun ? own : [...new Set([...own, earth, ...(own.length ? [] : moonsOf(earth))])].filter((s) => s !== main);
    const of = [main, ...beside.sort((a, b) => b.body!.radiusKm - a.body!.radiusKm)];
    const view = new Sizes(of.map((s) => ({ km: s.body!.radiusKm, reach: s.body!.rings?.[1] ?? 1, name: s.name, detail: t.facts.diameter(s.body!.radiusKm * 2)[1], main: s === target, go: () => (s === focus ? closeSizes() : visit(s)) })), () => layout.phone);
    sizes = { view, of, open: true };
    goal = rest(focus);
    document.body.classList.add('sizing');
    const [largest] = beside, times = (main.body!.radiusKm / largest.body!.radiusKm);
    fillSteady(() => fillCard(main.name, t.ui.trueSizes, t.sizes(main.name, largest.name, times), [], [[t.backTo(target.name), () => closeSizes()]]));
  }
  /** The globes go back to where they stand, and then whatever comes next may begin. */
  function closeSizes(then?: () => void) {
    if (!sizes) return then?.();
    sizes.then = then ?? sizes.then;
    if (!sizes.open) return;
    sizes.open = false;
    showCard(false);
  }
  function stepSizes(dt: number) {
    if (!sizes) return;
    const to = sizes.open ? 1 : 0;
    sizeGain = calm.matches ? to : clamp(sizeGain + (sizes.open ? dt : -dt) / 1.1);
    sizes.view.show(sizeGain);
    if (sizeGain || sizes.open) return;
    const { view, then } = sizes;
    view.close();
    sizes = null;
    document.body.classList.remove('sizing');
    if (then) then(); else describe(focus);
  }

  const describe = (target: Target) => fillSteady(() => describeNow(target));
  const describeNow = ({ body, star, deep }: Target) => {
    if (deep) {
      const [name, about] = t.deep[deep.key];
      return fillCard([deep.latin === name ? '' : deep.latin, t.ui[deep.kind]].filter(Boolean).join(' · '), name, about, deepFacts(deep), readOn(deep.key, () => t.deep[deep.key][0]), deep.image && [`${deep.kind === 'hole' ? t.ui.photo : t.ui.image}: ${deep.image[0]}`, deep.image[1]],
        deep.world ? system1.filter((s) => s.deep !== deep).map((s) => ({ name: s === host ? t.ui.star : s.name.slice(-1), ball: s === host ? '' : `maps/${s.key}`, color: s === host ? HOST.color : undefined, go: () => visit(s) })) : undefined);
    }
    if (body) {
      const { about } = t.bodies[body.key], name = t.names[body.key], image = IMAGES[body.key];
      const kind = t.ui[body.kind ?? 'planet'], { craft } = body;
      const others = solar.filter((s) => (layers.crafts || !s.body!.craft) && (s.body!.host ?? s.body!.planet) === body.key), up = body.host ?? body.planet;
      return fillCard(body.latin === name ? kind : body.latin, name, about, factsOf(body),
        [...readOn(body.key, () => t.names[body.key]), ...(craft ? [] : [[t.ui.trueSizes, () => openSizes(solar.find((s) => s.body === body)!)] as [string, () => void]]), ...(hasRoute(body) ? [[t.ui.retrace, () => openRoute(solar.find((s) => s.body === body)!)] as [string, () => void]] : []), ...(craft && endingOf(body.key) ? [[t.ui.watchEnd, () => openSite(endingOf(body.key)!)] as [string, () => void]] : []), ...(sitesOf(body.key).length > MOST ? [[t.ui.landings, () => openPart('landings')] as [string, () => void]] : []), ...(up ? [[t.flyTo(t.names[up]), () => visit(solar.find((s) => s.key === up)!)] as [string, () => void]] : [])],
        craft ? craft.source ? [`${t.ui.model}: NASA`, craft.source] : undefined : image && [`${body.kind === 'comet' ? t.ui.model : t.ui.image}: ${image[0]}`, image[1]],
        [...others.map((s) => ({ name: s.name, ball: s.body!.craft ? `crafts/${s.body!.craft.file}` : `maps/${s.key}`, go: () => visit(s) })), ...(sitesOf(body.key).length > MOST ? [] : sitesOf(body.key)).map((one) => ({ name: t.landings[one.key][0], ball: `landers/${one.figure}`, go: () => openSite(one) }))], witnessesOf(body.key));
    }
    fillCard(star!.latin, star!.name, starAbout(star!), starFacts(star!), readOn(star!.key, () => star!.name));
  };

  /** Close over the ground. */
  const above = (craft: Target, planet: Target) => !!craft.body?.craft && craft.at.distanceTo(planet.at) * PC_AU < planet.radius * 2;
  /** Where the planet stands behind its moon, as large as a long lens would show it from farther away. */
  const behindSlot = (planet: Target, before: Target): Slot => {
    const own = stageSlot(planet);
    if (before.body!.craft) {
      if (planet === sun) return layout.phone ? { ...own, radius: 0.3, x: 0.5, y: 0.72 } : { ...own, radius: 0.8, x: 0.8, y: 0.34 };
      // Close above the Earth its edge fills the view from side to side; from farther away it is a ball.
      if (above(before, planet)) return layout.phone ? { ...own, radius: 2.4, x: 0.5, y: -1.9 } : { ...own, radius: 3, x: 0.55, y: -2.75 };
      if (planet === earth) return layout.phone ? { ...own, radius: 0.11, x: 0.6, y: 0.62 } : { ...own, radius: 0.13, x: 0.56, y: 0.6 };
    }
    return layout.phone ? { ...own, radius: own.radius * 0.85, x: 0.4, y: 0.4 } : { ...own, radius: own.radius * 0.9, x: 0.66, y: 0.14 };
  };
  const stageSlot = (target: Target): Slot => {
    const aspect = innerWidth / innerHeight;
    // The star leaves room for its planets behind it.
    if (target === host) return layout.phone ? { radius: Math.min(0.2, aspect * 0.4), x: 0, y: 0.3, bright: 1 } : { radius: 0.42, x: 0.32, y: -0.12, bright: 1 };
    if (target.body?.craft) return layout.phone ? { radius: Math.min(0.31, aspect * 0.66), x: 0, y: 0.58, bright: 1 } : { radius: Math.min(0.72, aspect * 0.5), x: 0.24, y: 0.1, bright: 1 };
    // One that leaves its planet out of the picture is met like a planet.
    if (target.body?.planet && !target.body.facing) return layout.phone ? { radius: Math.min(0.26, aspect * 0.52), x: -0.36, y: 0.1, bright: 1 } : { radius: Math.min(0.4, aspect * 0.3), x: 0.1, y: -0.24, bright: 1 };
    if (target.deep && !target.deep.world) {
      // As far out as the giants are met, every picture is lifted a little.
      const hole = SHOTS.get(target.key), sunk = hole && hole.mass > GIANT ? 0.2 : 0;
      if (layout.phone) return { radius: hole ? Math.min(hole.radius * 0.8, hole.dense ? 1 : aspect * 0.108) : Math.min(0.72, aspect * 1.4), x: 0, y: hole ? 0.42 - sunk : 0.36, bright: 1 };
      return { radius: hole ? hole.radius : 1.2, x: hole ? 0.36 : 0.4, y: 0.12 - sunk, bright: 1 };
    }
    if (target.globe instanceof Comet) return layout.phone ? { radius: Math.min(0.42, aspect * 0.7), x: 0, y: 0.34, bright: 1 } : { radius: Math.min(0.82, aspect * 0.5), x: 0.3, y: -0.06, bright: 1 };
    // The rings reach as far as they do beside its equator, which is wider than its mean size.
    const ringed = target.body?.rings ? (1.32 / target.body.rings[1]) * (1 - (target.body.flat ?? 0)) ** (1 / 3) : 1;
    // On a phone all of the globe is seen, between what stands above and below.
    if (layout.phone) { const radius = Math.min(0.62, aspect * 0.88); return { radius: radius * ringed, x: 0, y: layout.app ? 0.13 : 0.78 - radius, bright: 1 }; }
    // The globe fills the view and leaves it at the right and below; the words lie on its dark side.
    const radius = Math.min(1.16, aspect * 0.8);
    return { radius: radius * ringed, x: ringed < 1 ? 0.34 : 0.46, y: ringed < 1 ? 0.06 : 0.82 - radius, bright: 1 };
  };
  const nearest = (target: Target) => target.radius / Math.sin(Math.atan(stageSlot(target).radius * HALF));
  /** Larger than what the planets go around in: its close-up lies far along the journey, which then starts as it does from the Earth. */
  const vast = (target: Target) => !!target.deep && !target.deep.world && (!isDrawn(target.deep) || SHOTS.get(target.key)!.mass > GIANT);
  /** So many Suns in a black hole make it as wide as the ways of the planets. */
  const GIANT = 1e9;
  const closest = (target: Target): number => (vast(target) ? nearest(earth) : nearest(target));
  /** Where on the journey a target fills the view. */
  const rest = (target: Target) => (vast(target) ? placeOf(nearest(target), closest(target)) : 0);
  /** Still ahead, too far to see; and already passed, close by on the right. */
  const aheadSlot = (): Slot => ({ radius: 0.012, x: 0.02, y: 0.3, bright: 0 });
  /** Beside the picture with all of it, however narrow the screen is. */
  const passedSlot = (): Slot => ({ radius: 2.4, x: Math.max(3.4, 1.3 + (2.4 * innerHeight) / innerWidth), y: -0.9, bright: 0 });
  const between = (a: Slot, b: Slot, t: number): Slot => ({
    radius: Math.exp(mix(Math.log(a.radius), Math.log(b.radius), t)), x: mix(a.x ?? 0, b.x ?? 0, t), y: mix(a.y, b.y, t), bright: mix(a.bright, b.bright, t),
  });
  function visit(target: Target, end = rest(target), keep = false) {
    if (site) return leaveSite(() => visit(target, end, keep));
    if (route && !keep) return leaveRoute(() => visit(target, end));
    if (sizes) return closeSizes(() => visit(target, end));
    if (!keep && !flight && !swap && mode !== 'roam') {
      mode = 'roam';
      before = null;
      tellLayers();
      showMode(mode);
      aim = { yaw, pitch: 0.16 };
      if (target.key === focus.key) { showCard(false); setTimeout(() => describe(target), 320); }
    }
    tour = null;
    if (flight || swap || target.key === focus.key) {
      const heading = flight?.to.key ?? focus.key;
      if (flight || swap) next = target.key === heading ? null : { key: target.key, run: () => visit(target) };
      else goal = end;
      return;
    }
    pace.again();
    // What goes around the Moon is reached by way of the Moon.
    const via = [focus, target].map((s) => hostFor.get(s)).find((host) => host?.body!.planet && host !== focus && host !== target);
    if (via && !keep && kin(focus, target)) { visit(via); next = { key: target.key, run: () => visit(target) }; return; }
    touch();
    if (backdropOf(target)) { circling.halt(); aim = rising(target); }
    else if (above(focus, target)) aim = null;
    else if (target === earth && !keep && !layers.stars) aim = overStation();
    else if ((focus.body?.planet || target.body?.craft) && mode === 'roam') aim = { yaw, pitch: 0.16 };
    if (target.body?.rings) aim = overRings(target);
    if (target.deep?.world) aim = Worlds.shotOf(target.key);
    if (target.globe instanceof Comet) aim = Comet.shotOf(target.at);
    if (!keep && end === rest(target) && (kin(focus, target) || (direct(focus) && direct(target) && !(place < 0.04 && focus.body && target.body)))) return glideTo(target);
    target.globe.face(aim ? directionOf(aim.yaw, aim.pitch) : toward, up, time);
    if (place < 0.04 && focus.body && target.body && !end && !kin(focus, target)) {
      const ahead = solar.indexOf(target) > solar.indexOf(focus);
      swap = { from: focus, t: 0, ahead };
      focus = target;
      goal = 0;
      showCard(false);
      setTimeout(() => describe(target), 320);
      return;
    }
    const away = target.at.distanceTo(focus.at) * PC_AU;
    // A spacecraft beside its planet: one end of the way already sees the other, so the view only draws back, or only comes nearer.
    const near = !!(focus.body?.craft || target.body?.craft) && Math.max(distanceAt(place, closest(focus)), distanceAt(end, closest(target))) > away * 1.2;
    // Between two very different sizes the top of the way is measured with the mean of both.
    const scale = focus.body?.craft || target.body?.craft ? Math.sqrt(closest(focus) * closest(target)) : closest(focus);
    const peak = near ? 0 : Math.max(placeOf(away * 1.5, scale), 0.03);
    const way: Flight = {
      from: focus, to: target, t: 0, start: place, end, away, hump: Math.max(0, peak - Math.max(place, end)),
      seconds: calm.matches ? 0.01 : (3 + 3 * Math.max(peak, place)) * (focus.deep && target.deep ? 0.8 : 1), top: { t: 0, au: 0 },
    };
    for (let t = 0; t <= 1; t += 0.01) { const { au } = courseOf(way, t); if (au > way.top.au) way.top = { t, au }; }
    flight = way;
    // Beside a spacecraft a planet fills the sky: the view turns with the flight, most of it from high up.
    if (aim && (focus.body?.craft || target.body?.craft || target.deep?.world)) {
      flight.turn = { yaw, pitch, by: { yaw: Math.atan2(Math.sin(aim.yaw - yaw), Math.cos(aim.yaw - yaw)), pitch: clamp(aim.pitch, lowest(), STEEPEST) - pitch } };
      aim = null;
    }
    if (SHOTS.has(target.key)) flight.turn = { yaw, pitch, by: { yaw: 0, pitch: pitchOf(target, end) - pitch } };
    showCard(false);
    if (!keep) setTimeout(() => { if (!route) describe(target); }, 320);
  }

  /** Where the space station is seen at this moment, over the left half of the Earth. Never from the south, where at night there is little but dark sea. */
  function overStation() {
    const from = solar.find((s) => s.key === 'iss')!.at.clone().sub(earth.at).normalize();
    return { yaw: Math.atan2(from.x, from.z) + 0.55, pitch: clamp(Math.asin(from.y) - 0.3, 0.2, 0.55) };
  }
  const directionOf = (yaw: number, lift: number) => new Vector3(Math.cos(lift) * Math.sin(yaw), Math.sin(lift), Math.cos(lift) * Math.cos(yaw));
  /** The nearest view from which the rings lie open instead of being a line, and beside the words fall away under them. */
  function overRings(target: Target) {
    const axis = (target.globe as Globe).axis, high = 0.16;
    const inTheWay = (at: number) => !layout.phone && directionOf(at + Math.PI / 2, 0).dot(axis) > -0.38;
    let turn = 0;
    while (turn < Math.PI && (directionOf(yaw + turn, high).dot(axis) < 0.24 || inTheWay(yaw + turn))) turn = turn > 0 ? -turn : 0.05 - turn;
    return { yaw: yaw + turn, pitch: high };
  }
  /** The view of a moon in which its planet stands at its place behind it, or at the back of the viewer. */
  function rising(moon: Target): { yaw: number; pitch: number } {
    const planet = backdropOf(moon)!, way = planet.at.clone().sub(moon.at), slot = stageSlot(moon), behind = behindSlot(planet, moon);
    if (moon.body!.facing) { way.normalize(); return { yaw: Math.atan2(way.x, way.z), pitch: clamp(Math.asin(way.y), -STEEPEST, STEEPEST) }; }
    // How far the planet stands to the right of the moon and above it, seen under a distance of 1.
    const right = (behind.x! - slot.x!) * (innerWidth / innerHeight) * HALF, above = (behind.y - slot.y) * HALF;
    way.normalize();
    const level = Math.asin(clamp((way.y * Math.hypot(1, right, above)) / Math.hypot(1, above), -1)) - Math.atan(above);
    return { yaw: Math.atan2(-way.x, -way.z) + Math.atan2(right, Math.cos(level) - above * Math.sin(level)), pitch: clamp(-level, -STEEPEST, STEEPEST) };
  }

  /** At rest beside a body at once, without a way there. */
  function standBy(target: Target) {
    focus = target;
    place = goal = rest(focus);
    aim = null;
    if (backdropOf(focus)) ({ yaw, pitch } = rising(focus)); else if (focus.body?.rings) ({ yaw, pitch } = overRings(focus)); else if (focus.deep?.world) ({ yaw, pitch } = Worlds.shotOf(focus.key)); else if (focus.globe instanceof Comet) ({ yaw, pitch } = Comet.shotOf(focus.at)); else pitch = SHOTS.has(focus.key) ? pitchOf(focus) : 0.16;
    focus.globe.face(directionOf(yaw, pitch), new Vector3(0, 1, 0), 0);
  }

  /** Small enough, and within the reach of the stars, to be flown to in one line; to a galaxy the way leads out of ours. */
  const direct = (target: Target) => distanceAt(rest(target), closest(target)) / PC_AU < 120 && place < 0.7;
  /** From so many parsecs on the way between two nebulae is shown as one between stars, not as one through the drawing of our galaxy. */
  const INSIDE = 1_100;
  /** Where a planet stands in the picture at this moment. */
  function seenNow(planet: Target): Behind {
    const at = project(planet.at), radius = (bulk.get(planet.key) ?? 0) / (innerHeight / 2);
    if (!radius && planet === focus) { const slot = stageSlot(planet); return { x: slot.x ?? 0, y: slot.y, radius: slot.radius, bright: 1 }; }
    if (!at || !radius) return { x: 2.5, y: 0, radius: 0.5, bright: 0 };
    return { x: (at.x / innerWidth) * 2 - 1 - held.shift, y: 1 - (at.y / innerHeight) * 2, radius, bright: planet === focus ? 1 : DIM };
  }

  /** The camera flies straight over to another body. */
  function glideTo(target: Target) {
    const hub = hostFor.get(focus) === target ? target : kin(focus, target) ? hostFor.get(target)! : null, end = rest(target), eye = centre.clone().addScaledVector(toward, distancePc), own = toward.clone().multiplyScalar(distancePc).sub(offset(focus.at, new Vector3()));
    // A planet is met from the side that the camera comes from.
    const from = eye.clone().sub(target.at).normalize(), course = aim && target !== hub ? aim : { yaw: Math.atan2(from.x, from.z), pitch: clamp(Math.asin(from.y) - raise(end), -0.7, 0.7) };
    // A black hole is met from low above its disc, wherever the camera comes from.
    if (SHOTS.has(target.key)) course.pitch = pitchOf(target, end);
    const side = directionOf(course.yaw, course.pitch + raise(end));
    if (target !== hub) target.globe.face(side, up, time);
    const start = { at: focus.at, size: focus.radius / PC_AU, eye: own, turn: facing(toward, up) }, finish = { at: target.at, size: target.radius / PC_AU, eye: side.clone().multiplyScalar(distanceAt(end, closest(target)) / PC_AU), turn: facing(side) };
    // Only between a planet and what circles close above it does the camera really fly.
    // Or where the viewer stands between the two at one end of the way.
    const between = !!hub && [focus, target].some((s) => s.body!.facing) && ![focus, target].some((s) => s.body!.craft);
    const low = between || (!!hub && (focus === hub ? above(target, hub) : target === hub && above(focus, hub)));
    const glide = !hub && (SHOTS.has(focus.key) || SHOTS.has(target.key)) ? new Dive(start, finish) : !hub || low ? new Glide(start, finish, hub?.at, !!focus.deep && !!target.deep) : new Relay(start, finish, focus === hub ? 'from' : target === hub ? 'to' : null);
    flight = {
      from: focus, to: target, t: 0, seconds: calm.matches ? 0.01 : glide.seconds, start: place, end, hump: 0, away: 0, top: { t: 0, au: 0 },
      glide: Object.assign(glide, { ...course, hold: { ...held }, behind: hub && glide instanceof Relay ? seenNow(hub) : undefined }),
    };
    aim = null;
    showCard(false);
    setTimeout(() => { if (!route) describe(target); }, 320);
  }

  /** How far along the journey a flight is at a moment, from how far away it looks, and how much of the way across it has gone. */
  function courseOf({ from, to, start, end, hump }: Omit<Flight, 'top'>, t: number) {
    const at = mix(start, end, ease(t)) + hump * Math.sin(Math.PI * t) ** 2 * 1.02, turn = smooth(0.24, 0.76, t);
    const close = Math.exp(mix(Math.log(closest(from)), Math.log(closest(to)), turn));
    return { at, turn, close, au: distanceAt(at, close) };
  }

  function touch() {
    if (touched) return;
    touched = true;
    setTimeout(() => pick('footer').classList.add('known'), 3000);
  }

  const step = (by: number) => {
    if (route) return route.step(by);
    if (site) { const next = LANDINGS[LANDINGS.findIndex((one) => one === site!.one) + by]; if (next && landingOf(site.one.key)) openSite(next); return; }
    if (mode === 'roam' && focus.body?.craft) { const next = crafts[crafts.indexOf(focus) + by]; if (next) visit(next); return; }
    if (mode === 'stars') { const next = CONSTELLATIONS[CONSTELLATIONS.findIndex((c) => c.key === figure) + by]; if (next) face(next.key); return; }
    if (focus.body) { let i = solar.indexOf(focus) + by; while (solar[i]?.body!.minor) i += by; if (solar[i]) visit(solar[i]); }
    else if (focus.deep) { const next = deeps[deeps.indexOf(focus) + by]; if (next) visit(next); }
    else { const i = famous.findIndex((s) => s.index === focus.star!.index); const star = famous[i + by]; if (star) visit(asTarget(star)); }
  };

  // --- input ---
  const pointers = new Map<number, { x: number; y: number }>();
  let travelled = 0, spread = 0, tilt: number | null = null;
  function turnBy(sideways: number, upwards: number) {
    if (site) { if (site.view) { site.view.swing.yaw += sideways; site.view.swing.pitch = clamp(site.view.swing.pitch + upwards, -0.4, 1.1); } return; }
    if (route?.lift && launch) { launch.swing.yaw += sideways; launch.swing.pitch = clamp(launch.swing.pitch + upwards, -0.9, 1.2); return; }
    yaw += sideways; pitch = clamp(pitch + upwards, lowest(), highest());
    aim = null;
  }
  /** How far a pinch leads, for the logarithm of its spread, and one step of a wheel or of two fingers on a trackpad. */
  const PINCH = 0.14, SCROLL = 0.0004;
  // A finger that lands on a name still turns the view or belongs to a pinch; only one that stays there presses it.
  const names = document.querySelector<HTMLElement>('#labels')!;
  for (const surface of [canvas, names]) surface.addEventListener('pointerdown', (e) => {
    if (surface === canvas) canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) travelled = 0;
    spread = 0; tilt = null; yawSpeed = pitchSpeed = 0;
    canvas.classList.add('held');
  });
  names.addEventListener('click', (e) => {
    if (travelled >= 6) return e.stopPropagation();
    // A star that shines through the words of another one is meant itself.
    const star = mode === 'stars' && e.detail ? findStar(e.clientX, e.clientY, 7) : -1;
    if (star < 0 || !corners.some((at) => Math.hypot(at.x - e.clientX, at.y - e.clientY) < 9)) return;
    e.stopPropagation();
    visit(asTarget(catalogue.star(star)));
  }, true);
  /** Where the stars of the open constellation stand on the screen. */
  let corners: { x: number; y: number }[] = [];
  let movedAt = 0;
  const move = (e: PointerEvent) => {
    const was = pointers.get(e.pointerId);
    if (!was && e.currentTarget === names) return;
    if (!was) {
      overDeep = !!(deepAt(e.clientX, e.clientY) ?? bodyAt(e.clientX, e.clientY));
      hover = overDeep ? -1 : atName(e.clientX, e.clientY) ? hover : findStar(e.clientX, e.clientY, 16);
      return;
    }
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled >= 6 && !canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId);
    const speed = place < 0.05 ? 0.0024 : 0.0042;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], size = Math.hypot(a.x - b.x, a.y - b.y);
      if (spread && size > spread) holdPart((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (spread) zoom(Math.log(spread / size) * PINCH);
      spread = size;
      // Both fingers together turn the view as one does, and so does one that goes around the other.
      const lean = Math.atan2(b.y - a.y, b.x - a.x);
      const around = tilt === null ? 0 : Math.atan2(Math.sin(lean - tilt), Math.cos(lean - tilt));
      tilt = lean;
      turnBy(-(dx / 2) * speed * 1.3 - around * 0.8, (dy / 2) * speed * 1.3);
      return;
    }
    turnBy(-dx * speed, dy * speed);
    // As much as in one picture at sixty a second, however often the pointer tells.
    const share = clamp((e.timeStamp - movedAt) / (1000 / 60), 0.2, 6), kept = Math.exp(-share);
    movedAt = e.timeStamp;
    yawSpeed = mix((-dx * speed) / share, yawSpeed, kept); pitchSpeed = mix((dy * speed) / share, pitchSpeed, kept);
    if (travelled > 6) touch();
  };
  const release = (e: PointerEvent) => {
    // Whoever held it still before letting go does not want it to turn on.
    if (e.timeStamp - movedAt > 90) yawSpeed = pitchSpeed = 0;
    if (pointers.delete(e.pointerId) && e.type === 'pointerup' && travelled < 6 && e.currentTarget === canvas) press(e.clientX, e.clientY);
    canvas.classList.toggle('held', pointers.size > 0);
  };
  for (const surface of [canvas, names]) {
    surface.addEventListener('pointermove', move);
    surface.addEventListener('pointerup', release);
    surface.addEventListener('pointercancel', release);
  }
  canvas.addEventListener('pointerleave', (e) => { if (!names.contains(e.relatedTarget as Node | null)) hover = -1; });
  names.addEventListener('pointerleave', () => { hover = -1; });

  /** How far inside its close-up a target can be looked at. */
  const depth = (target: Target) => closerBy(target.body?.craft?.fine ?? (target.body?.craft ? 3.4 : 1.9), closest(target));
  /** The first of that way, in which the words make room and the target comes to the middle. */
  const entry = (target: Target) => Math.min(depth(target), closerBy(3.4, closest(target)));
  /** Whoever comes nearer to a spacecraft comes nearer to the part under the pointer. */
  let heldAt = 0;
  const onScreen = (x: number, y: number) => [(x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2] as const;
  function holdPart(x: number, y: number) {
    if (mode !== 'roam' || flight || swap || route || place > 0.02 || !(focus.globe instanceof Hull) || performance.now() - heldAt < 160) return;
    heldAt = performance.now();
    focus.globe.hold(...onScreen(x, y));
  }
  function zoom(by: number) {
    if (site) { if (site.view) site.view.zoomed = clamp(site.view.zoomed * Math.exp(by * 10), 0.45, 3); touch(); return; }
    if (flight || swap) return;
    if (sizes) return closeSizes();
    if (route) { route.wanted = clamp(route.wanted + by * 10, -2.4, 1); touch(); return; }
    // Close to a body the same movement changes the distance by the same share, whatever its size; farther out the journey speeds up.
    if (mode === 'roam') by = mix(closerBy(Math.exp(by * 10), closest(focus)), by, smooth(0, 0.07, Math.abs(place - rest(focus))));
    tour = null;
    goal = clamp(goal + by, rest(focus) - depth(focus), END);
    touch();
  }
  // On the whole page, so that a pinch over words does not enlarge the page itself.
  /** A trackpad reports exactly how far the fingers went; a wheel reports notches. */
  const onTrackpad = (e: WheelEvent) => {
    const notches = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
    return e.deltaMode === 0 && (e.deltaX !== 0 || (notches ? Math.abs(notches + 3 * e.deltaY) < 1 : !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 50));
  };
  addEventListener('wheel', (e) => {
    // A pinch means the sky wherever the pointer is, except over a page of text.
    const own = (e.target as Element).closest('dialog, #term, .sheet, #side');
    if (!e.ctrlKey && (own || (e.target as Element).closest('#list, #parts'))) return;
    e.preventDefault();
    if (own) return;
    // Two fingers on a trackpad turn the view, and a pinch zooms; a wheel has only one direction, and zooms.
    if (!e.ctrlKey && onTrackpad(e)) {
      const speed = place < 0.05 ? 0.0024 : 0.0042;
      turnBy(e.deltaX * speed, -e.deltaY * speed);
      yawSpeed = pitchSpeed = 0;
      if (!route?.lift) { tour = null; touch(); }
      return;
    }
    const lines = e.deltaMode === 1 ? 16 : 1;
    if (e.deltaY < 0) holdPart(e.clientX, e.clientY);
    zoom(clamp(e.deltaY * lines, -120, 120) * (e.ctrlKey ? PINCH / 100 : SCROLL));
  }, { passive: false });
  // Safari tells of a pinch on a trackpad in its own way; on a touch screen the fingers are followed above.
  let pinched = 1;
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(type, (e) => {
    e.preventDefault();
    const { scale } = e as Event & { scale: number };
    if (type === 'gesturechange' && !pointers.size && !(e.target as Element).closest('dialog, #term, .sheet, #side')) zoom(Math.log(pinched / scale) * PINCH);
    pinched = type === 'gesturechange' ? scale : 1;
  }, { passive: false });
  watchFull();
  // Once the page itself has come, so that it does not wait for what is kept beside it.
  offerApps(() => sidebar.show('more'));
  setTimeout(() => void keepOffline(), 4_000);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') step(-1);
    else if (e.key === '-') zoom(0.05);
    else if (e.key === '=' || e.key === '+') zoom(-0.05);
    else if (e.key === 'f') toggleFull();
    else if (e.key === 'Escape') { if (site) leaveSite(); else if (sizes) closeSizes(); else if (route) pick('#route .leave').click(); else if (sidebar.page) sidebar.turn(false); else { tour = null; goal = home(); } }
    else return;
    e.preventDefault();
  });
  buildRuler((at) => {
    if (flight || swap) return;
    if (sizes) return closeSizes();
    tour = null; goal = mix(rest(focus), END, at); touch();
  });
  const outward = () => place < (mode === 'stars' ? 0.46 : Math.max(0.6, Math.min(END - 0.03, rest(focus) + 0.06)));
  for (const button of document.querySelectorAll<HTMLElement>('#layers [data-layer]')) button.onclick = () => toggleLayer(button.dataset.layer as keyof typeof layers);
  pick('#layers .look').onclick = () => { setMode('stars'); sidebar.yield(); };
  for (const button of document.querySelectorAll<HTMLElement>('#parts button')) button.onclick = () => openPart(button.dataset.part as Part);
  tellLayers();
  hold(pick('#tour'), () => [t.ui.stop, t.ui.flyOut, t.ui.allTheWay, t.ui.toEarth]);
  /** The nearer one of the two views in which our galaxy and another stand side by side instead of one behind the other. */
  function sideOn(other: Target, frame: Quaternion, from: number) {
    const line = other.at.clone().sub(CENTER).applyQuaternion(frame.clone().invert()), side = Math.atan2(line.x, line.z) + Math.PI / 2;
    return side + Math.round((from - side) / Math.PI) * Math.PI;
  }
  pick('#leave').onclick = () => setMode('roam');
  pick('#tour').onclick = () => {
    if (site) return leaveSite(() => pick('#tour').click());
    if (flight || swap) return;
    if (sizes) return closeSizes(() => pick('#tour').click());
    touch();
    if (tour) { tour = null; goal = place; return; }
    const out = outward();
    const to = out ? (mode === 'stars' ? placeOf(figures.middle(figure).length() * 2.3 * PC_AU, closest(focus)) : END) : home();
    if (!out && mode === 'stars') face(figure);
    // Around a black hole there is nothing near to pass on the way out, so it is over sooner.
    const seconds = calm.matches ? 0.01 : mode === 'stars' ? (out ? 14 : 6) : out ? (isDrawn(focus.deep) ? 15 : 28) * (END - place) : 11;
    tour = { t: 0, from: place, to, seconds };
    note('use', 'journey');
    // The journey ends with our galaxy and the cluster side by side instead of one behind the other.
    if (to === END) {
tour.yaw = [yaw, sideOn(andromeda, GALACTIC, yaw), sideOn(virgo, SUPERGALACTIC, yaw)];
    }
  };

  // --- finding things on the screen ---
  const view = new Matrix4(), centre = new Vector3(), spot = new Vector4();
  let distancePc = 1;
  /** What the camera is close to, and the middle of the view as seen from it, with more digits than two places far from the Sun have between them. */
  let anchor: Vector3 | null = null;
  const fromAnchor = new Vector3();
  /** From the middle of the view to a place, in parsecs. */
  const offset = (at: Vector3, into: Vector3) => (at === anchor ? into.copy(fromAnchor).negate() : into.copy(at).sub(centre));
  /** A place as the camera sees it: `w` is how far ahead it is, 1 being the middle of the view. */
  const placed = (at: Vector3) => { const { x, y, z } = offset(at, way); return spot.set(x / distancePc, y / distancePc, z / distancePc, 1).applyMatrix4(view); };
  const way = new Vector3();
  const project = (at: Vector3): { x: number; y: number } | null => {
    placed(at);
    if (spot.w <= 0) return null;
    return { x: (spot.x / spot.w + 1) * 0.5 * innerWidth, y: (1 - spot.y / spot.w) * 0.5 * innerHeight };
  };
  /** How much of the way hangs on the Earth. It is let go only where the Earth and the craft stand at one place on the screen: before that the
   *  line would leave the Earth for an empty place, and nobody could tell why. */
  const holdOf = (route: Route, dt: number) => {
    if (route.tied) return 1;
    const held = trace.hold.value;
    if (held < 0.001) return 0;
    if (!route.lift) return held * Math.exp(-dt * 3);
    const home = project(placeAt(EARTH, route.time).divideScalar(PC_AU)), craft = project(wayOf(route.body).at(route.time).divideScalar(PC_AU));
    return home && craft ? Math.min(held, smooth(16, 44, Math.hypot(home.x - craft.x, home.y - craft.y))) : held;
  };
  /** Where the ruler begins. */
  let ground = 0;
  /** How far the view has left the close-up, from 0 to 1. */
  let left = 0;
  const starsOpen = () => left > 0.5 && place > 0.36 && place < 0.86 && !flight && !swap && !tour;

  /** On the way from a star to its name, or on it: the stars in between do not take its place. */
  function atName(x: number, y: number) {
    const at = hover >= 0 && starsOpen() && project(catalogue.star(hover).at);
    return !!at && x > at.x - 6 && x < at.x + 30 && Math.abs(y - at.y) < 13;
  }

  function findStar(x: number, y: number, reach: number): number {
    if (!starsOpen()) return -1;
    const m = view.elements, p = catalogue.places, size = (2 * reach) / innerHeight, aspect = innerWidth / innerHeight;
    const tx = (x / innerWidth) * 2 - 1, ty = 1 - (y / innerHeight) * 2, limit = starMaterial.uniforms.uLimit.value + 0.5;
    let best = -1, score = Infinity;
    for (let i = 0, j = 0; i < catalogue.count; i++, j += 3) {
      const px = (p[j] - centre.x) / distancePc, py = (p[j + 1] - centre.y) / distancePc, pz = (p[j + 2] - centre.z) / distancePc;
      const w = m[3] * px + m[7] * py + m[11] * pz + m[15];
      if (w <= 0) continue;
      const dx = ((m[0] * px + m[4] * py + m[8] * pz + m[12]) / w - tx) * aspect;
      if (dx > size || dx < -size) continue;
      const dy = (m[1] * px + m[5] * py + m[9] * pz + m[13]) / w - ty;
      if (dy > size || dy < -size) continue;
      const seen = catalogue.magnitudes[i] + 5 * Math.log10((w * distancePc) / 10);
      if (seen > limit) continue;
      const value = Math.hypot(dx, dy) / size + (seen - limit) * 0.12;
      if (value < score) { score = value; best = i; }
    }
    return best;
  }

  /** The photograph under the pointer, once there are any. */
  function deepAt(x: number, y: number): Target | null {
    if (flight || swap || tour) return null;
    let best: Target | null = null, gap = 1;
    for (const target of deeps) {
      const size = far.get(target.key), at = size && project(target.at);
      if (!size || !at || (target === focus && left < 0.5)) continue;
      const d = Math.hypot(at.x - x, at.y - y) / Math.max(size * (target.deep!.world ? 1 : 0.6), coarse.matches ? 24 : 14);
      if (d < gap) { gap = d; best = target; }
    }
    return best;
  }

  function press(x: number, y: number) {
    if (site) return;
    if (sizes) return sizes.view.at(x, y)?.go();
    // What lights up under the pointer can be pressed.
    if (mode === 'stars' && !starsOpen()) return sidebar.turn(false);
    const far = deepAt(x, y);
    if (far) return visit(far);
    if (mode === 'roam' && !flight && !swap && !route && place < 0.02 && focus.globe instanceof Hull && focus.globe.goTo(...onScreen(x, y))) {
      goal = Math.max(rest(focus) - depth(focus), Math.min(goal, rest(focus) - closerBy(1.6, closest(focus))) - closerBy(1.8, closest(focus)));
      return touch();
    }
    const found = atName(x, y) ? hover : findStar(x, y, coarse.matches ? 26 : 16);
    const body = bodyAt(x, y);
    if (body) return visitOrLand(body);
    if (place > 0.05 && found >= 0) visit(asTarget(catalogue.star(found)));
    // The open sky closes the menu.
    else sidebar.turn(false);
  }
  /** The body of the solar system under the pointer. In a close-up only its own moons or planet stand near it. */
  function bodyAt(x: number, y: number): Target | null {
    if (mode !== 'roam' || !focus.body || place > 0.4 || flight || swap) return null;
    let nearest: Target | null = null, gap = 1;
    for (const target of solar) {
      if (!bulk.has(target.key) || missing(target) || covered.has(target.key) || (target === focus && place < 0.05)) continue;
      const at = project(target.at), d = at ? Math.hypot(at.x - x, at.y - y) / Math.max(22, bulk.get(target.key)!) : Infinity;
      if (d < gap) { gap = d; nearest = target; }
    }
    // What the close-up covers cannot be reached through it.
    const at = place < 0.05 && nearest && project(focus.at), within = at && Math.hypot(at.x - x, at.y - y) < (bulk.get(focus.key) ?? 0);
    return within && depths.get(nearest!.key)! > depths.get(focus.key)! ? null : nearest;
  }
  const visitOrLand = (target: Target) => {
    if (route) { const { body } = route; return target.body === body ? undefined : leaveRoute(() => visitOrLand(target)); }
    if (target.key === focus.key) { tour = null; goal = rest(target); target.globe.face(toward, up, time); } else visit(target);
  };

  /** Pixels for each point of the screen; fewer where the graphics card cannot keep up. */
  const pace = new Pace((next) => { share = next; resize(); }, coarse.matches);
  let share = pace.first;
  function resize() {
    const ratio = Math.max(Math.min(1, devicePixelRatio), Math.min(devicePixelRatio, 2) * share);
    renderer.setPixelRatio(ratio);
    // On a large screen the picture is worth more than the last bit of smoothness.
    if (coarse.matches) Hole.thrift = Pulsar.thrift = Comet.thrift = Math.min(1, share ** 2);
    renderer.setSize(innerWidth, innerHeight, false);
    edges?.resize(drawn.width, drawn.height);
    galaxy.resize(innerWidth * ratio, innerHeight * ratio);
    camera.aspect = near.aspect = lent.aspect = innerWidth / innerHeight;
    pixel.value = figures.pixel.value = ratio;
    starMaterial.uniforms.uPixel.value = ratio;
  }
  addEventListener('resize', () => { const fits = goal === fitted && mode !== 'roam'; measure(); resize(); if (fits) goal = home(); });
  resize();
  // An address may name another place than the Earth; the page then opens there.
  const bright = famous.find(({ key }) => key === asked), landing = landingOf(asked), opening = bright ? asTarget(bright) : [...solar, ...deeps].find(({ key }) => key === (landing?.world ?? asked)), sign = asked && !opening ? asked : null;
  if (opening && opening !== earth) standBy(opening);
  if (!sign) describe(focus);
  showMode(mode);
  if (sign) gaze(sign);
  if (landing) openSite(landing);

  const tongue = pick('#tongue div');
  tongue.append(...LANGUAGES.map(([code, name]) => {
    // Search engines follow links and press no buttons; inside an app there are no addresses.
    const word = Object.assign(document.createElement(linkIn(code) ? 'a' : 'button'), { textContent: name, lang: code });
    word.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); speak(code); };
    if (word instanceof HTMLAnchorElement) { word.hreflang = code; onPlace(() => { word.href = linkIn(code)!; }); }
    const mark = () => { word.ariaCurrent = String(code === language); };
    mark();
    onLanguage(mark);
    return word;
  }));
  const underline = underlined(tongue, '[aria-current=true]');
  onLanguage(underline);
  onLanguage(() => {
    if (route) { route.rule(); toldStop = ''; } else if (mode === 'stars') tellFigure(); else describe(flight?.to ?? focus);
  });

  // --- every frame ---
  const frame = new Quaternion(), toward = new Vector3(), up = new Vector3(), lookAt = new Vector3(), middle = new Vector3();
  let last = performance.now(), seenAt = -Infinity, time = 0, blocked: DOMRect[] = [], blockedAt = 0;

  /** Seen from far enough out, the galaxy's centre becomes the middle of the view; not while something else fills it. */
  const pullOf = (target: Target) => {
    if (!vast(target)) return HOMES[target.key] || elsewhere(target.deep) ? smooth(0.7, 1.1, place) : 1;
    if (!isRemote(target.deep!)) return smooth(rest(target), 1, place);
    // Another galaxy stays in the middle until its distance from ours fits into the view.
    const apart = target.at.distanceTo(CENTER);
    return clamp((distanceAt(place, closest(target)) / PC_AU - 0.3 * apart) / (1.3 * apart));
  };

  /** For those who asked their system for less motion the sky stands still: milliseconds between two pictures of it, and after the last touch before it does. */
  const STANDING = 250, CALM_AFTER = 2_500;
  /** On a battery the slow turning alone gets thirty pictures a second: the sky moves by less than a point in each, and more of them only make the device hot. */
  const DRIFTING = 1000 / 30;
  const pauseOf = (busy: boolean) => (busy ? 0 : calm.matches ? STANDING : coarse.matches ? DRIFTING : 0);
  let touchedAt = performance.now(), was = false;
  for (const kind of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'input', 'click', 'resize', 'focus']) addEventListener(kind, () => { touchedAt = performance.now(); }, { capture: true, passive: true });
  /** Whether more moves than the slow turning of the sky. A touch counts from the very next picture on. */
  const lively = () => !!flight || !!tour || !!swap || !!next || (!!sizes && sizeGain < 1) || !!site?.view?.moving || waits() || !!route?.moving || pointers.size > 0 || goal !== place
    || performance.now() - touchedAt < CALM_AFTER;

  /** The distance as a place on the journey from a planet. A spacecraft is so small that its own journey says little about the planets around it. */
  let level = 0;
  function levelOf(au: number, shown: Target) {
    if (route || (!shown.body?.craft && !flight?.from.body?.craft && !flight?.to.body?.craft)) return place;
    const planet = shown.body ? hostFor.get(shown)! : earth;
    return placeOf(au, closest(planet.body?.craft ? earth : planet));
  }

  /** While the picture of what is in view is on its way, a small world goes round where it will stand. After a while without an answer it no longer promises one. */
  let awaited: number | null = 0;
  /** What was shown in the last picture, if all of that was there. */
  let complete: Model | null = null;
  function expect(waiting: boolean) {
    if (waiting === (awaited !== null) && (awaited === null || last - awaited < 20_000)) return;
    awaited = waiting ? awaited ?? last : null;
    document.body.classList.add('up');
    begin(asked ?? 'earth');
    document.body.classList.toggle('here', awaited === null || last - awaited >= 20_000);
  }

  function tick(stamp: number) {
    const pause = pauseOf(lively());
    pace.see(stamp - seenAt);
    seenAt = stamp;
    // Half a picture early is better than one late.
    // Behind a page of the phone's nobody sees it.
    if (document.documentElement.classList.contains('covered') || stamp - last < pause - 4) { requestAnimationFrame(tick); return; }
    if (!pause && was) pace.beat(stamp - last);
    else if (pause === DRIFTING && !was) pace.beat(stamp - last, DRIFTING);
    was = !pause;
    const dt = Math.min(0.05, (stamp - last) / 1000);
    last = stamp;
    if (!calm.matches) time += dt;
    edges?.begin();
    Globe.prepare(renderer);
    Hull.prepare(renderer);
    route?.prepare(renderer);
    site?.view?.prepare(renderer);
    darken(dt);
    stepSizes(dt);

    // Whoever clicks again during a flight does not want to watch it to the end; it gathers speed instead of jumping to it.
    haste += ((next ? 2.4 : 1) - haste) * (1 - Math.exp(-dt * 4));
    if (!flight && !swap && !tour && !route && !pointers.size && goal === place) warmNext();
    if (next && !flight && !swap) { const { run } = next; next = null; run(); }
    let closeAu = closest(focus), shown = focus, pull = pullOf(focus), fromPlace = rest(focus);
    ground = fromPlace;
    lookAt.copy(focus.at);
    let gliding: Flight['glide'];
    if (flight?.glide) {
      flight.t = Math.min(1, flight.t + (dt * hurry()) / flight.seconds);
      const { t, from, to } = flight;
      gliding = flight.glide;
      gliding.go(t);
      const turn = smooth(0.24, 0.76, t);
      closeAu = Math.exp(mix(Math.log(closest(from)), Math.log(closest(to)), turn));
      if (gliding instanceof Relay) gliding.away = distanceAt(mix(flight.start, flight.end, gliding.heed), closeAu) / PC_AU;
      place = goal = t === 1 ? flight.end : placeOf(Math.min(gliding.away, INSIDE) * PC_AU, closeAu);
      fromPlace = t < 0.5 ? rest(from) : rest(to);
      ground = mix(rest(from), rest(to), turn);
      pull = 0;
      shown = turn < 0.5 ? from : to;
      yawSpeed = pitchSpeed = 0;
      // It sets off from where the camera is, so nothing is left to make up for.
      if (!route) { drift.set(0, 0, 0); routeGain = Math.min(routeGain, 1 - smooth(0, 0.5, t)); }
      if (t === 1) { focus = to; flight = null; yaw = gliding.yaw; pitch = gliding.pitch; }
    } else if (flight) {
      flight.t = Math.min(1, flight.t + (dt * hurry()) / flight.seconds);
      const { t, from, to, top } = flight, { at, turn, close, au } = courseOf(flight, t);
      place = goal = at;
      closeAu = close;
      // Measured against the height of the flight, both ends cross the screen in one direction, without swinging back.
      const low = Math.min(1, au / top.au);
      // Measured from the end that is nearer: between galaxies the digits would not do for a planet.
      if (t < top.t) lookAt.lerpVectors(from.at, to.at, turn * low); else lookAt.lerpVectors(to.at, from.at, (1 - turn) * low);
      pull = mix(pullOf(from), pullOf(to), turn);
      fromPlace = t < 0.5 ? rest(from) : rest(to);
      ground = mix(rest(from), rest(to), turn);
      shown = turn < 0.5 ? from : to;
      if (flight.turn && !pointers.size) {
        const { by, ...start } = flight.turn, part = smooth(0.1, 0.9, t);
        yaw = start.yaw + by.yaw * part; pitch = start.pitch + by.pitch * part;
        yawSpeed = pitchSpeed = 0;
      }
      const across = t < top.t ? turn * low : 1 - (1 - turn) * low;
      if (route) drift.copy(route.near ? beyond(route) : middleOf(route.at, 0).divideScalar(PC_AU));
      lookAt.addScaledVector(drift, route ? across : 1 - across);
      routeGain = route ? smooth(0.35, 1, t) : Math.min(routeGain, 1 - smooth(0, 0.5, t));
      if (t === 1) { focus = to; flight = null; if (!route) drift.set(0, 0, 0); else route.begin(!calm.matches); }
    } else if (route) {
      route.tick(dt, calm.matches);
      // The last step may have ended it.
      if (route) {
        if (!route.near) {
          setTime(route.time);
          const { at, globe } = probeNow();
          at.copy(route.at).divideScalar(PC_AU);
          if (globe instanceof Hull) globe.epoch = route.time;
          trace.follow(route.time, holdOf(route, dt));
          drift.copy(middleOf(route.at, route.zoom).divideScalar(PC_AU));
        } else if (!route.short) {
          setTime(route.time);
          probeNow().at.copy(route.at).divideScalar(PC_AU).add(earth.at);
          trace.follow(route.time);
          // The view goes around the Sun with the Earth, or the loops would whirl around it.
          const at = earthTurn(route.time), by = turnedTo === null ? 0 : Math.atan2(Math.sin(at - turnedTo), Math.cos(at - turnedTo));
          yaw += by;
          bearing.yaw += by;
          spin += (smooth(0.15, 0.9, Math.abs(by) / Math.max(dt, 0.001)) - spin) * (1 - Math.exp(-dt * 5));
          turnedTo = at;
          // The Earth has moved on since the start of this picture.
          lookAt.copy(earth.at);
          drift.copy(beyond(route));
        }
        turnToBearing(route, dt);
        place = goal = placeOf(routeAu(), closest(route.near ? earth : sun));
        routeGain = 1;
      }
      lookAt.add(drift);
    } else if (tour) {
      tour.t = Math.min(1, tour.t + dt / tour.seconds);
      const t = tour.t;
      place = goal = mix(tour.from, tour.to, t * t * (3 - 2 * t));
      if (tour.yaw) { const [start, group, end] = tour.yaw; yaw = mix(mix(start, group, smooth(0.2, 1.08, place)), end, smooth(GROUP, END, place)); }
      else if (mode !== 'stars') yaw += dt * 0.05;
      else if (tour.to > tour.from) { aim = null; yaw += dt * 0.1; }
      if (t === 1) tour = null;
    } else {
      // A spring without overshoot: it sets off as gently as it arrives.
      if (calm.matches) place = goal;
      placeSpeed += ((goal - place) * 81 - placeSpeed * 18) * dt;
      place += placeSpeed * dt;
      if (Math.abs(goal - place) < 1e-5 && Math.abs(placeSpeed) < 1e-4) { place = goal; placeSpeed = 0; }
    }
    // On the way out of our galaxy the view turns so that its neighbour comes in beside it.
    if (inner && place >= 1.05 && goal > 1.1 && !flight && !tour && !route && mode === 'roam' && !focus.deep) aim = { yaw: sideOn(andromeda, GALACTIC, yaw), pitch };
    inner = place < 1.05;
    if (!flight && !route) {
      drift.multiplyScalar(Math.exp(-dt * 4));
      routeGain *= Math.exp(-dt * 4);
      lookAt.add(drift);
    }
    // Beside the star its planets go around, faster for whoever sees all of their ways; beside one of them everything waits.
    worlds.step(dt, focus === host && !flight && !calm.matches ? mix(0.04, 0.16, smooth(Math.log(0.01), Math.log(0.12), Math.log(distancePc * PC_AU))) : 0, !!amongWorlds());
    if (flight || tour || route) placeSpeed = 0;
    if (!aim) aimSpeed.yaw = aimSpeed.pitch = 0;
    if (!pointers.size) {
      // The speeds are those of one picture at sixty a second.
      yaw += yawSpeed * dt * 60; pitch = clamp(pitch + pitchSpeed * dt * 60, lowest(), highest());
      const slow = Math.exp(-dt * 3.5);
      yawSpeed *= slow; pitchSpeed *= slow;
      if (!calm.matches && place > 0.12 && left > 0.5 && (mode !== 'stars' || place > 0.45)) yaw += dt * 0.012;
      if (aim) {
        const far = Math.atan2(Math.sin(aim.yaw - yaw), Math.cos(aim.yaw - yaw)), high = clamp(aim.pitch, lowest(), highest()) - pitch;
        if (calm.matches) { yaw += far; pitch += high; } else {
          aimSpeed.yaw += (far * 25 - aimSpeed.yaw * 10) * dt;
          aimSpeed.pitch += (high * 25 - aimSpeed.pitch * 10) * dt;
          yaw += aimSpeed.yaw * dt; pitch += aimSpeed.pitch * dt;
        }
      }
    }

    // A narrow screen has to stand farther back to see the whole galaxy.
    const back = mix(1, Math.max(1, 1.15 / camera.aspect), smooth(0.8, 1, place) * pull);
    const rests = mode === 'roam' && !flight && !swap && !tour && !route && !site && !sizes && !pointers.size && !calm.matches && goal === place && Math.abs(place - rest(focus)) < 0.002;
    crane += ((rests ? 1 : 0) - crane) * (1 - Math.exp(-dt * (rests ? 0.5 : 5)));
    craned = crane < 0.001 ? 0 : craned + dt * crane;
    // What can be looked at part by part keeps its distance.
    const still = focus.deep?.world ? 0.4 : 1;
    const push = 1 - (focus.body?.craft?.fine ? 0 : 0.035) * crane * (1 - Math.cos(craned * 0.14));
    let au = gliding ? Math.min(gliding.away, INSIDE) * PC_AU : distanceAt(place, closeAu) * back * push;
    if (route?.lift) launch = route.lift;
    if (launch) {
      if (dusk === 1 && route?.lift) liftGain = 1;
      liftGain = clamp(liftGain + (route?.lift ? dt * 1.1 : -dt * 3));
      launch.end = au * AU_KM;
      // One camera for both pictures: beside the Earth at first, in the end where the whole way is seen from.
      const nearer = Math.exp(mix(Math.log(au), Math.log(Math.min(au, launch.away / AU_KM)), ease(liftGain)));
      lookAt.sub(earth.at).multiplyScalar((nearer / au) ** 1.6).add(earth.at);
      au = nearer;
      place = placeOf(au, closeAu);
      if (!liftGain) launch = null;
    }
    const nearness = route?.nearness ?? 0;
    if (nearness > 0) {
      const { target, middle, away } = closeUpOf(route!), nearer = Math.exp(mix(Math.log(au), Math.log(Math.min(au, away)), nearness));
      lookAt.sub(middle).multiplyScalar((nearer / au) ** 1.6).add(middle);
      au = nearer;
      shown = target;
      place = placeOf(au, closest(sun));
    } else if (told) {
      const hull = solar.find((s) => s.key === told!.scene.key)?.globe;
      if (hull instanceof Hull) { hull.thrust = 0; hull.blow = null; }
      for (const { globe } of solar) if (globe instanceof Globe) globe.sun = null;
      told = null;
    }
    distancePc = au / PC_AU;
    const lightYears = distancePc * PC_LY;
    figureGain += ((mode === 'stars' || layers.stars ? 1 : 0) - figureGain) * (1 - Math.exp(-dt * 4));
    starGain += ((mode === 'stars' ? 1 : 0) - starGain) * (1 - Math.exp(-dt * 4));
    figures.pick(mode === 'stars' ? figure : '');
    figures.step(calm.matches ? 1 : 1 - Math.exp(-dt * 6));
    const out = launch || nearness ? 1 : Math.max(route?.near ? routeGain : 0, smooth(0, 0.075, flight ? Math.abs(place - fromPlace) : place - fromPlace));
    left = out;
    const slot = stageSlot(shown);

    // The power above 1 lets whatever is looked at move only towards the middle while it comes nearer.
    // Far out, the galaxy's own plane becomes level and its centre the middle.
    frame.identity().slerp(GALACTIC, smooth(Math.log(400), Math.log(40_000), Math.log(lightYears)));
    frame.slerp(SUPERGALACTIC, smooth(GROUP, END, place));
    // In step with the distance, so that our galaxy never leaves the view on the way out.
    middle.lerpVectors(CENTER, toAndromeda, clamp((lightYears - GALAXY) / (NEIGHBOURS - GALAXY))).lerp(toVirgo, clamp((lightYears - NEIGHBOURS) / (REALM - NEIGHBOURS)));
    lookAt.lerp(middle, pull * Math.min(1, lightYears / GALAXY) ** 1.6);
    centre.copy(lookAt);
    anchor = null;
    // Only upwards: from below, the disc of a black hole would seem to turn inside out.
    const lift = clamp(pitch + raise(place) + 0.015 * still * crane * (1 - Math.cos(craned * 0.17)), -1.5, 1.5), side = yaw + 0.036 * still * crane * Math.sin(craned * 0.21);
    toward.set(Math.cos(lift) * Math.sin(side), Math.sin(lift), Math.cos(lift) * Math.cos(side)).applyQuaternion(frame);
    up.set(0, 1, 0).applyQuaternion(frame);
    if (gliding) {
      toward.set(0, 0, 1).applyQuaternion(gliding.turn);
      up.set(0, 1, 0).applyQuaternion(gliding.turn);
      centre.copy(gliding.eye).addScaledVector(toward, -distancePc);
      if (gliding instanceof Dive) { anchor = gliding.anchor; fromAnchor.copy(gliding.beside).addScaledVector(toward, -distancePc); }
    }
    launch?.aim(toward, up, ease(liftGain));
    if (launch?.stays && route?.lift && liftGain === 1) { yaw = Math.atan2(toward.x, toward.z); pitch = Math.asin(clamp(toward.y, -1, 1)) - raise(place); yawSpeed = pitchSpeed = 0; }
    // Before it is high up, the line may still be drawn elsewhere, and the flight is then told from its best side.
    else if (launch && route?.lift && launch.t > 15) { yaw += apartFrom(launch.bearing) * (liftGain === 1 ? 1 : 1 - Math.exp(-dt * 7)); yawSpeed = 0; }
    veil = launch ? Math.max(1 - liftGain, launch.reveal) : 1;
    level = levelOf(au, shown);
    const there = shown.globe.ready;
    // The first picture of a place only counts once nothing is left out of it.
    expect(site ? waits() || (!!card && awaited !== null && card.partial) : mode === 'roam' && place < 0.3 && (!there || (!!card && awaited !== null && complete !== shown.globe)));
    const inSky = figureGain * smooth(0.3, 0.36, place) * (1 - smooth(0.4, 0.46, place));
    // On a flight the next target already comes in at the place where it will stay, instead of by way of the middle.
    // Whoever comes nearer than the close-up brings the body to the middle.
    const closer = flight || swap ? 0 : smooth(0, entry(focus) * 0.6, fromPlace - place);
    let holdX = (slot.x ?? 0) * (1 - out) * (1 - closer), holdY = slot.y * (1 - out) * (1 - closer);
    if (gliding) {
      const { hold } = gliding, b = stageSlot(flight?.to ?? focus), comes = flight ? (kin(flight.from, flight.to) ? gliding.heed : smooth(0.2, 0.85, flight.t)) : 1;
      holdX = mix(hold.x, b.x ?? 0, comes);
      holdY = mix(hold.y, b.y, comes);
    } else if (flight) {
      const { t, from, to, end } = flight, a = stageSlot(from), b = stageSlot(to);
      const leaves = t < 0.5 ? 1 - out : 0, comes = smooth(0.38, 0.78, t) * (1 - smooth(0, 0.075, end - rest(to)));
      holdX = (a.x ?? 0) * leaves + (b.x ?? 0) * comes;
      holdY = a.y * leaves + b.y * comes;
    }
    held.x = holdX; held.y = holdY;
    lifted += ((layout.raised ? 0.3 : 0) - lifted) * (1 - Math.exp(-dt * 7));
    const y = holdY + (layout.phone ? 0.37 : 0) * routeGain + 0.23 * inSky * starGain
      + 0.2 * smooth(0.08, 0.16, place) * (1 - 0.8 * routeGain) * (1 - starGain) + lifted;
    camera.fov = mix(FOV, camera.aspect < 0.8 ? 84 : 52, smooth(0.3, 0.36, place) * starGain);

    camera.position.copy(toward);
    camera.up.copy(up);
    camera.lookAt(0, 0, 0);
    // The open panel moves the middle of the picture; a globe that already stands on the right moves less.
    aside += (sidebar.width / innerWidth - aside) * (1 - Math.exp(-dt * 7));
    const x = holdX + routeGain * (layout.phone ? 0 : 0.26) + aside * mix(0.4, 1, out);
    held.shift = x - holdX;
    shifted(camera, y, x);
    camera.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    relay = flight && relayNow(flight);

    // The naked-eye limit near home; exposure opens up as the crowd gets farther away.
    const uniforms = starMaterial.uniforms;
    uniforms.uDistance.value = distancePc;
    uniforms.uLimit.value = 6.3 + Math.max(0, 5 * Math.log10(distancePc / 22)) * 0.6 + 1.1 * starGain;
    uniforms.uGain.value = mix(0.34, 1, out) * (1 - smooth(Math.log(4_000), Math.log(32_000), Math.log(lightYears)));
    uniforms.uNear.value = Math.exp(mix(Math.log(45), Math.log(4), smooth(Math.log(50), Math.log(1_800), Math.log(lightYears))));
    if (!route) spin = 0;
    uniforms.uGain.value *= (1 - 0.8 * spin) * mix(1, 0.32, smooth(0.4, 0.52, place) * starGain);
    // All hundred thousand surround the Sun: whoever flies past sees them as a cloud, which must not turn into a white wall.
    if (flight && (flight.from.deep || flight.to.deep)) {
      const under = smooth(0, 0.12, flight.t) * (1 - smooth(0.88, 1, flight.t)), sunward = spot3.copy(centre).addScaledVector(toward, distancePc).length();
      uniforms.uGain.value *= 1 - 0.985 * under * smooth(Math.log(12), Math.log(350), Math.log(Math.max(1, sunward)));
    }
    figures.gain.value = figureGain * smooth(0.02, 0.05, place + 0.05 * (1 - starGain)) * (1 - smooth(0.72, 0.84, place));
    figures.lines.visible = figures.gain.value > 0.003;
    // From far outside all hundred thousand would be drawn onto the same few pixels, too faint to see.
    starField.visible = uniforms.uGain.value > 0.002 || figures.lines.visible;
    starField.position.copy(centre).divideScalar(-distancePc);
    starField.scale.setScalar(1 / distancePc);
    // Too small to see, or far out of the view, it need not be drawn; a point of light then stands for it.
    const drawn = centre.distanceTo(CENTER) < distancePc * 60 ? 1 - smooth(Math.log(2e7), Math.log(4e7), Math.log(lightYears)) : 0;
    const pixels = innerHeight * pixel.value, eye = spot3.copy(centre).addScaledVector(toward, distancePc);
    // Halfway between two of the deep sky there is nothing near, so whatever is far away shows sooner than it does at rest.
    halfway = flight?.from.deep && flight.to.deep ? smooth(0.04, 0.2, flight.t) * (1 - smooth(0.6, 0.92, flight.t)) : 0;
    // The same is true on the way between a black hole and a planet.
    const amid = halfway || (flight && gliding instanceof Dive ? smooth(0.04, 0.2, flight.t) * (1 - smooth(0.6, 0.92, flight.t)) : 0);
    if (amid && gliding && !(gliding instanceof Relay)) {
      // The galaxy is all around the camera then, unless the way is short or so near the Sun that the band is there.
      // The eye gets used to the light near its middle, and more so where the whole disc is seen from its edge.
      const far = smooth(Math.log(100), Math.log(600), Math.log(flight!.from.at.distanceTo(flight!.to.at))) * smooth(Math.log(60), Math.log(600), Math.log(Math.max(1, eye.length() * PC_LY)));
      const inward = spot4.copy(CENTER).sub(eye), reach = inward.length(), within = 1 - smooth(500, 3_000, Math.abs(inward.dot(NORTH)));
      const ahead = smooth(0, 0.9, -inward.dot(toward) / Math.max(reach, 1)) * within * smooth(500, 3_000, reach);
      const used = mix(0.8, 1, smooth(500, 6_000, reach)) * (1 - 0.7 * ahead);
      galaxyGain = eased(galaxyGain, amid * far * used, dt);
      galaxy.update(eye.addScaledVector(toward, -Galaxy.INSIDE), Galaxy.INSIDE, galaxyGain, pixels, 0.45);
    } else {
      galaxyGain = eased(galaxyGain, smooth(Math.log(4_500), Math.log(42_000), Math.log(lightYears)) * drawn, dt);
      galaxy.update(centre, distancePc, galaxyGain, pixels);
    }
    const outside = (end?: Target) => !!end?.deep && isRemote(end.deep);
    const remote = flight && (gliding instanceof Dive ? outside(flight.from) || outside(flight.to) : flight.from.deep && flight.to.deep && isGalaxy(flight.from.deep) && isGalaxy(flight.to.deep)) ? amid : 0;
    // Between two ends of such a flight lie hundreds of millions of light-years without a single known galaxy.
    if (flight && gliding instanceof Dive && (outside(flight.from) || outside(flight.to))) {
      const ends = [flight.from, flight.to], here = eye.copy(centre).addScaledVector(toward, distancePc), away = ends.map((end) => Math.max(1e-9, here.distanceTo(end.at))), shown = smooth(0.02, 0.08, flight.t) * (1 - smooth(0.9, 0.98, flight.t));
      passing.forEach((one, i) => one.update(ends[i].at, away[i], away[1 - i], centre, distancePc, outside(ends[i]), shown));
    } else for (const one of passing) one.hide();
    nearby.update(centre, distancePc, Math.max(remote, smooth(1.02, 1.16, place)) * (1 - starGain));

    system.position.copy(centre).divideScalar(-distancePc);
    system.scale.setScalar(1 / au);
    // Lines that nobody would see out there can be switched off; a flight that is retraced needs them.
    const settle = 1 - Math.exp(-dt * 4);
    wayGain += ((layers.orbits || route ? 1 : 0) - wayGain) * settle;
    windGain += ((layers.wind || route ? 1 : 0) - windGain) * settle;
    // Two kinds of lines at once are hard to tell apart: beside the figures the ways step back.
    const ways = veil * (1 - inSky) * (route ? 1.2 : mix(1.2, 0.5, figureGain)) * (launch ? smooth(Math.log(0.008), Math.log(0.2), Math.log(au)) : smooth(0.06, 0.16, level)) * (1 - smooth(0.34, 0.42, level));
    orbitGain.value = ways * wayGain;
    system.visible = ways > 0.002 || (!!route?.near && !route.short);
    // Another family comes into view softly, not in the picture in which the flight turns to it.
    const home = shown.body && planetFor.get(shown)!;
    if (home !== atHome) { atHome = home; kinGain = 0; }
    kinGain = swap || !shown.body ? 0 : kinGain + (1 - kinGain) * (1 - Math.exp(-dt * 3));
    const family = home;
    const moons = kinGain * (1 - starGain) * mix(0.5, 1, smooth(0.012, 0.045, level)) * (1 - smooth(0.085, 0.12, level));
    // Right beside a spacecraft its way is millions of times larger than the view, more than the graphics card can place without trembling.
    const wide = shown.body?.craft ? (beside.get(shown)?.length() ?? 0) * PC_AU : 0;
    // Behind a moon its planet is drawn larger than it stands there, and the ways would not fit it.
    if (relay) lineGain = flight!.from === relay.planet ? 1 - smooth(0.1, 0.5, flight!.t) : flight!.to === relay.planet ? smooth(0.5, 0.9, flight!.t) : 0;
    else lineGain += (1 - lineGain) * settle;
    // The Moon would run around dozens of times.
    moonGain.value = (1 - ease(clamp(sizeGain * 2))) * (route?.near ? (route.short ? 2.2 : 1 - spin) : 1) * lineGain * moons * wayGain * (wide ? smooth(Math.log(1 / 3_000), Math.log(1 / 400), Math.log(au / wide)) : 1);
    moonWays.visible = !!family && !nearness && moonGain.value > 0.002;
    // Whoever looks at a moon or a spacecraft itself wants it to keep still; the sky behind it would turn.
    circle(family || null, dt, !sizes && !!family && focus === family && !flight && !route && !calm.matches && level < 0.12);
    if (family && moonWays.visible) {
      for (const way of moonWays.children) way.visible = way.name === family.key;
      if (relay) {
        moonWays.position.copy(standing(relay.behind));
        moonWays.scale.setScalar((relay.behind.radius * HALF) / relay.planet.radius);
      } else {
        moonWays.position.copy(family.at).sub(centre).divideScalar(distancePc);
        moonWays.scale.setScalar(1 / au);
      }
    }
    // The edge of the solar wind, wherever it is in view; brighter while a flight is retraced.
    craftGain += ((layers.crafts ? 1 : 0) - craftGain) * settle;
    const seen = smooth(HELIOPAUSE * 0.95, HELIOPAUSE * 1.7, au) * (1 - starGain) * (1 - smooth(0.34, 0.4, place));
    trace.shellGain.value = veil * seen * windGain * mix(0.5, 1, routeGain);
    trace.crafts = Math.max(craftGain, routeGain);
    trace.gain.value = route?.short ? 0 : routeGain * veil * (1 - smooth(0.3, 0.6, nearness));
    trace.size.value = innerHeight;
    trace.show();
    calmDown(dt);
    for (const line of system.children) if (line.userData.body) line.visible = !route || !!route.near || !(line.userData.body as Body).minor;
    dotGain.value = veil * (launch ? 1 : smooth(0.05, 0.12, level)) * (1 - inSky);
    const apparent = (shown.radius / au) / HALF;
    solar.forEach((target, i) => {
      dotPlaces.setXYZ(i, (target.at.x - centre.x) / distancePc, (target.at.y - centre.y) / distancePc, (target.at.z - centre.z) / distancePc);
      const isSun = target === sun, hidden = target === shown && apparent > 0.012;
      dotSizes.setX(i, hidden || offRoute(target) || missing(target) || !apartNow(target, shown) ? 0 : isSun ? mix(46, 16, smooth(0.3, 0.46, place)) * (1 - smooth(1.02, 1.08, place)) : (target.body!.planet ? 5 : target.body!.minor ? 7 : 15) * steady(target) * (1 - smooth(0.33, 0.4, place)));
    });
    dotPlaces.needsUpdate = dotSizes.needsUpdate = true;

    // The band is what is seen from here: beside a nebula far away it would be a wrong picture behind another one.
    const abroad = Math.log(Math.max(1, centre.length() * PC_LY));
    // Its photograph may only arrive during a flight; it then comes gently as well.
    bandGain = eased(bandGain, (heavens.ready ? 1 : 0) * (1 - 0.85 * spin) * (1 - smooth(Math.log(60), Math.log(600), abroad)) * mix(1, 0.5, smooth(0.08, 0.2, place)) * (1 - smooth(Math.log(300), Math.log(3_000), Math.log(lightYears))), dt);
    heavens.update(camera, bandGain * 0.34);
    since = dt;
    // The ground of another world covers all of the sky.
    if (site?.view?.ready) {
      const { moving } = site.view;
      if (!dusk || !calm.matches) site.view.step(calm.matches ? 0 : dt);
      // The dust has settled, and with it the hardest part to draw.
      if (moving && !site.view.moving) pace.again();
      renderer.clear();
      site.view.draw(renderer, time);
      edges?.finish();
      card?.finish();
      glass.draw(renderer);
      card?.send();
      if (card) complete = there && !card.partial ? shown.globe : null;
      siteWords();
      requestAnimationFrame(tick);
      return;
    }
    joint(shown);
    drawGlobes(shown, slot, x, y, dt);
    galaxy.paint(renderer, camera);
    for (const { globe, at } of turns) globe.ahead?.(renderer, near, at, toward, up, time);
    renderer.clear();
    renderer.render(sky, camera);
    for (const { globe, at } of turns) globe.draw(renderer, stage, near, at, toward, up, time);
    turns.length = 0;
    if (nearness && route!.scene!.pass) {
      const probe = probeNow(), at = project(probe.at) ?? { x: -1e4, y: -1e4 };
      flyby.draw(renderer, camera, shown.body!, nearness, route!.passed, route!.soon, spot3.copy(shown.at).sub(centre).divideScalar(distancePc), au, { ...at, radius: bulk.get(probe.key) ?? 1 }, layout.phone ? 0 : pick('#card').offsetLeft + pick('#card').offsetWidth);
    }
    if (launch) {
      const at = project(earth.at);
      launch.draw(renderer, liftGain, at ? { x: (at.x / innerWidth) * 2 - 1, y: 1 - (at.y / innerHeight) * 2 } : { x, y }, time);
    }
    edges?.finish();
    card?.finish();
    glass.draw(renderer);
    card?.send();
    if (card) complete = there && !card.partial ? shown.globe : null;
    words(gliding ? au : au / push, shown, out, stamp);
    requestAnimationFrame(tick);
  }

  let haste = 1;
  const hurry = () => haste;
  /** Where each thing was last drawn, and what is left of a step that it would have made. */
  const drawnAt = new Map<Model, { slot: Slot; count: number; off: { x: number; y: number; size: number; bright: number; solid: number }; age: number }>();
  let since = 0, count = 0, joins = false, stood = '';
  /** Seconds in which a step between two ways of showing something is made up for. */
  const JOIN = 0.9;
  /** The same for a globe that fades in: a large one that is half there for long looks like a ghost. */
  const FADE = 0.4;
  /** From one kind of movement to the next the rules change by which things stand in the picture; the picture itself must not step. */
  function joint(shown: Target) {
    const stands = [shown.key, flight ? `${flight.from.key}>${flight.to.key}` : '', swap ? 'swap' : '', relay ? 'relay' : ''].join();
    joins = stands !== stood && !calm.matches;
    stood = stands;
    count++;
  }
  /** What stands in this picture, in the order in which it is drawn. */
  const turns: { globe: Model; at: Slot }[] = [];
  function put(globe: Model, slot: Slot) {
    const x = slot.x ?? 0, was = drawnAt.get(globe), now = was?.count === count - 1 ? was : undefined, off = now?.off ?? { x: 0, y: 0, size: 0, bright: 0, solid: 0 };
    let age = (now?.age ?? JOIN) + since;
    if (now && joins) {
      Object.assign(off, { x: now.slot.x! - x, y: now.slot.y - slot.y, size: Math.log(now.slot.radius / slot.radius), bright: now.slot.bright - slot.bright, solid: (now.slot.solid ?? 1) - 1 });
      age = 0;
    } else if (!now && joins && count > 1) {
      // What was not there before comes gently: a globe lets the sky through, anything else comes out of the dark.
      if (globe instanceof Globe) off.solid = -1;
      else off.bright = -slot.bright;
      age = 0;
    }
    const left = age < JOIN ? 1 - ease(age / JOIN) : 0;
    const at: Slot = left ? { ...slot, x: x + off.x * left, y: slot.y + off.y * left, radius: slot.radius * Math.exp(off.size * left), bright: slot.bright + off.bright * left, solid: 1 + off.solid * (1 - ease(Math.min(1, age / FADE))) } : { ...slot, x };
    drawnAt.set(globe, { slot: at, count, off, age });
    turns.push({ globe, at });
  }

  /** Small globes at their places in the sky, far ones first. What passes beside the camera takes its glow along softly. Sizes are in half screen heights. */
  function drawBalls(items: { globe: Model; at: Vector3; radius: (depth: number) => number; bright: number; close?: Pick<Slot, 'away' | 'rest'> }[]) {
    const seen = items.flatMap((item) => {
      placed(item.at);
      return spot.w > 0.01 ? [{ ...item, depth: spot.w, size: item.radius(spot.w), x: spot.x / spot.w, y: spot.y / spot.w }] : [];
    });
    // On a flight that leads close past a world, the light around it would fill the whole picture for a moment, like a flash.
    const passing = flight ? smooth(0, 0.12, flight.t) * (1 - smooth(0.8, 1, flight.t)) : 0;
    for (const { globe, size, bright, depth, x, y, close } of seen.sort((a, b) => b.depth - a.depth)) {
      const glow = 1 - passing * smooth(1.3, 2.6, size) * smooth(0.4, 1.1, Math.hypot(x, y));
      if (globe.ready && size * innerHeight > 1) put(globe, { radius: size, x, y, bright: bright * smooth(0.01, 0.45, depth), glow, ...close });
    }
  }

  /** Spacecraft are a layer that can be off; one that is being visited stays until the view has left it. */
  const missing = (target: Target) => !layers.crafts && !!target.body!.craft && target !== focus && target !== flight?.from && target !== flight?.to;
  /** Seen from afar a planet and its moons are one point: it belongs to the planet, or to the moon that was visited. */
  const apartNow = (target: Target, shown: Target) => {
    if (target === shown) return true;
    const at = project(target.at), clear = (other: Target) => { const b = project(other.at); return !!at && !!b && Math.hypot(at.x - b.x, at.y - b.y) > 26; };
    const planet = planetFor.get(target)!, host = hostFor.get(target)!;
    return (planet === target || clear(planet)) && (host === target || clear(host)) && (!kin(target, shown) || clear(shown));
  };
  /** Whether the planet does not stand in front of one of its moons or spacecraft. */
  function inSight(target: Target) {
    const planet = hostFor.get(target)!, eye = centre.clone().addScaledVector(toward, distancePc), way = target.at.clone().sub(eye), hub = planet.at.clone().sub(eye), far = way.length();
    const along = hub.dot(way) / far;
    return planet === target || along < 0 || along > far || hub.lengthSq() - along * along > (planet.radius / PC_AU) ** 2;
  }
  /** Radius in pixels of each planet in the view of the solar system. */
  const bulk = new Map<string, number>();
  /** Those of the family that stand behind another one of it. */
  const covered = new Set<string>(), depths = new Map<string, number>();
  /** How far the moons and the planet of what is shown have come into view. */
  let aside = 0, inner = true;
  /** At rest the camera itself moves a little, like one on a crane: how much of that there is, and for how long. */
  let crane = 0, craned = 0;
  /** How far the picture is lifted out of the way of a sheet. */
  let lifted = 0;
  /** Where in the picture whatever is visited stands. */
  const held = { x: 0, y: 0, shift: 0 };
  /** How bright a planet stands behind its moon. */
  const DIM = 0.62;
  let kinGain = 0, lineGain = 1, atHome: Target | undefined;
  /** The planets with their real surfaces, far larger than life but never in each other's way; near a planet, it and its moons at their real sizes. */
  /** The one that a planet stands behind. On the way from a planet to its moon that is the moon already. */
  const lensed = (shown: Target) => (flight ? (flight.to.body?.planet ? flight.to : flight.from) : shown);
  /** What a relay shows in this picture: the planet, and what is in front of it. */
  interface Scene { planet: Target; behind: Behind; small: Target; before: Slot }
  let relay: Scene | null = null;
  function relayNow({ from, to, t, glide }: Flight): Scene | null {
    if (!(glide instanceof Relay) || !glide.behind) return null;
    const planet = hostFor.get(from) === to ? to : hostFor.get(to)!, { hold, behind: start, arriving, grown } = glide, small = arriving ? to : from, slot = stageSlot(small);
    const goal = to === planet ? stageSlot(to) : to.body!.facing ? passedSlot() : behindSlot(planet, to), part = smooth(0.04, 0.96, t);
    const behind = { x: mix(start.x, goal.x ?? 0, part) + held.shift, y: mix(start.y, goal.y, part), radius: Math.exp(mix(Math.log(start.radius), Math.log(goal.radius), part)), bright: mix(start.bright, to === planet || above(to, planet) ? 1 : DIM, part) };
    const place = arriving ? { x: slot.x ?? 0, y: slot.y } : { ...hold };
    const before: Slot = { ...slot, x: place.x + held.shift, y: place.y, radius: (Math.tan(Math.asin(Math.min(0.92, small.radius / PC_AU / glide.eye.distanceTo(small.at)))) / HALF) * grown };
    // Out of its place on its orbit, or back to it.
    const free = from === planet ? 1 - smooth(0, 0.6, t) : to === planet ? smooth(0.4, 1, t) : 0;
    if (free > 0) {
      const scale = (behind.radius * HALF) / (planet.radius / PC_AU), at = small.at.clone().sub(planet.at).multiplyScalar(scale).add(standing(behind)), on = spot.set(at.x, at.y, at.z, 1).applyMatrix4(view);
      if (on.w > 0.05) { before.x = mix(before.x!, on.x / on.w, free); before.y = mix(before.y, on.y / on.w, free); }
    }
    return { planet, behind, small, before };
  }
  /** The point in front of the camera, one unit away, that is seen at a place in the picture. */
  function standing({ x, y }: { x: number; y: number }): Vector3 {
    const e = camera.projectionMatrix.elements;
    return new Vector3((x + e[8]) / e[0], (y + e[9]) / e[5], -1).applyMatrix4(camera.matrixWorld);
  }
  function drawRelay({ planet, behind, small, before }: Scene) {
    const half = innerHeight / 2, draw = (target: Target, slot: Slot) => {
      bulk.set(target.key, slot.radius * half);
      if (target.globe.ready && slot.radius * innerHeight > 1) put(target.globe, slot);
    };
    draw(planet, behind);
    draw(small, before);
    return true;
  }

  /** On their way between their places in the sky and beside each other. */
  function drawSizes(slots: Slot[], of: Target[]) {
    const half = innerHeight / 2, part = ease(sizeGain);
    of.map((target, i): { target: Target; slot: Slot } => {
      const at = project(target.at), size = (target === focus || target === hostFor.get(focus)) && bulk.get(target.key), to = slots[i];
      // What was not in the picture grows where it will stand, once the planet has left that place.
      if (!at || !size) return { target, slot: { ...to, radius: to.radius * smooth(0.62, 1, sizeGain) } };
      return { target, slot: between({ x: (at.x / innerWidth) * 2 - 1, y: 1 - (at.y / innerHeight) * 2, radius: size / half, bright: target === focus ? 1 : DIM }, to, part) };
    }).sort((a, b) => b.slot.radius - a.slot.radius).forEach(({ target, slot }) => { if (target.globe.ready && slot.radius * innerHeight > 0.6) put(target.globe, slot); });
  }

  function drawSystem(shown: Target) {
    const grown = veil * smooth(0.045, 0.1, level) * (1 - smooth(0.33, 0.39, place)) * (1 - starGain);
    bulk.clear();
    covered.clear();
    depths.clear();
    if (!shown.body) return false;
    if (relay) return drawRelay(relay);
    const au = distancePc * PC_AU, middle = project(sun.at), together = kinGain * (1 - starGain), half = innerHeight / 2;
    // The long lens is only for a moon's close-up; on the way there and back it opens and closes.
    const lens = flight?.glide ? 1 : flight ? (kin(flight.to, shown) && backdropOf(flight.to) ? smooth(0.45, 1, flight.t) : kin(flight.from, shown) && backdropOf(flight.from) ? 1 - smooth(0, 0.55, flight.t) : 0) : backdropOf(shown) ? 1 - smooth(0, 0.05, place) : 0;
    let room = Infinity;
    if (grown >= 0.02) for (const target of solar) {
      if (target === sun || offRoute(target) || !apartNow(target, shown)) continue;
      if (route && !route.short && target.body === route.body) { bulk.set(target.key, (layout.phone ? 17 : 24) * veil); continue; }
      const at = project(target.at);
      if (!at) continue;
      const gap = middle ? Math.hypot(at.x - middle.x, at.y - middle.y) : Infinity;
      // The Sun may grow until it nears the inner planets.
      if (target.key === 'mars') room = gap;
      bulk.set(target.key, Math.min(target.body!.minor ? 5 : Math.max(10, target.body!.dot / 2), gap * 0.28) * grown * steady(target));
    }
    if (grown >= 0.02) bulk.set(sun.key, clamp(room * 0.4, 5, 20) * grown);
    const nearness = route?.nearness ?? 0;
    // Beside the planet that catches it the engine is what matters, and it has to be seen.
    if (nearness) bulk.set(probeNow().key, (layout.phone ? 17 : 24) * (route!.scene!.pass?.caught ? mix(1, 1.7, ease(nearness) * (1 - route!.wide)) : 1));
    const eye = centre.clone().addScaledVector(toward, distancePc);
    const near = solar.filter((s) => s === shown || (!nearness && together > 0.01 && (kin(s, shown) || s === backdropOf(shown)))).flatMap((target) => {
      const depth = placed(target.at).w;
      if (depth <= 0.01) return [];
      // Measured at the edge of the disc.
      let size = Math.tan(Math.asin(Math.min(0.92, target.radius / au / depth)));
      // What passes beside the camera is close in depth but not in distance. Its inner edge counts: it must not swell back into the picture for a moment.
      const away = target.at.distanceTo(eye) / distancePc, aside = Math.acos(Math.min(1, depth / away));
      size = (Math.min(size, Math.tan(aside) - Math.tan(aside - Math.asin(Math.min(0.92, target.radius / au / away)))) / HALF) * half;
      if ((lens > 0 && target !== shown && target === backdropOf(shown)) || (target !== lensed(shown) && above(lensed(shown), target))) {
        const wanted = behindSlot(target, lensed(shown)).radius * half;
        // Low over the ground the planet would fill everything; it never does, so on the way out it only shrinks.
        size = above(lensed(shown), target) ? Math.min(size, wanted) : flight?.glide ? Math.max(size, wanted) : Math.exp(mix(Math.log(size), Math.log(wanted), lens));
      }
      depths.set(target.key, depth);
      // Seen from a little farther out a moon would be less than a pixel.
      if (target.body!.planet && apartNow(target, shown)) size = Math.max(size, 4 * smooth(0.012, 0.04, level) * together);
      if (size > 0.6) bulk.set(target.key, Math.max(bulk.get(target.key) ?? 0, size));
      return [{ target, depth, size, at: project(target.at)! }];
    });
    for (const a of near) for (const b of near) if (a.depth > b.depth && Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) < b.size) covered.add(a.target.key);
    // Far away a spacecraft is a dot; its model is only for a visit.
    const drawn = (s: Target) => !missing(s) && (!s.body!.craft || s.body === route?.body || s === shown || s === flight?.to || s === flight?.from)
      // The Earth of the launch hides this one.
      && !(launch && veil < 0.01 && (s === earth || kin(s, earth)));
    if (sizes) { drawSizes(sizes.view.slots(), sizes.of); return true; }
    const world = nearness && !route!.scene!.pass ? solar.find((s) => s.key === BESIDE[route!.scene!.key]) : undefined;
    if (world?.globe.ready) { const slot = behindSlot(world, shown); put(world.globe, { ...slot, x: slot.x! + held.shift - 0.26 * routeGain, bright: smooth(0.4, 1, nearness) }); }
    drawBalls(solar.filter((s) => bulk.has(s.key) && drawn(s)).map((target) => {
      const size = bulk.get(target.key)! / half;
      const close = target === focus && target.body!.craft?.fine && !flight && !swap && !route ? { away: au / target.radius, rest: nearest(target) / target.radius } : undefined;
      // The Earth of the launch gives way to this one.
      const comes = launch && (target === earth || kin(target, earth)) ? smooth(0.01, 1, veil) : 1;
      return { globe: target.globe, at: target.at, close, radius: () => size, bright: comes * (target === shown || target.body === route?.body || !(kin(target, shown) || target === backdropOf(shown)) ? 1 : Math.max(together * mix(target === sun || above(lensed(shown), target) ? 1 : DIM, 1, smooth(0.005, 0.04, place)), grown)) };
    }));
    return true;
  }

  /** How far a flight between two of the deep sky is from both, from 0 to 1, and the least size of both then, as a share of half the height. */
  let halfway = 0;
  const subject = (deep: Deep) => (isGalaxy(deep) ? 0.32 : 0.17);
  /** The glowing disc of a black hole is so many times as wide as the hole, which is what its size tells. */
  const DISC = 7;
  /** Radius in pixels of each photograph on the screen. */
  const far = new Map<string, number>();
  /** Photographs at their real places and sizes; those too small to see are shown larger while there is room. */
  function drawDeep() {
    far.clear();
    const among = smooth(0.6, 0.7, place) * (1 - starGain), au = distancePc * PC_AU, middle = project(sun.at), half = innerHeight / 2;
    const items: Parameters<typeof drawBalls>[0] = [];
    for (const target of deeps) {
      if (target.deep!.world) continue;
      const near = flight ? target === flight.from || target === flight.to : target === focus;
      const at = near || among > 0.01 ? project(target.at) : null;
      const remote = isRemote(target.deep!);
      if (!at || (!near && (HOMES[target.key] || elsewhere(target.deep) || (!remote && place > 1.14)))) continue;
      const bright = near ? 1 : among * (remote ? 1 : 1 - smooth(1.03, 1.14, place));
      const small = Math.min(12, middle ? Math.hypot(at.x - middle.x, at.y - middle.y) * 0.3 : 12) * (remote && target !== andromeda ? smooth(1.04, 1.18, place) : among);
      // The two ends of a flight stay large enough to be what it is about, or most of the way there would only be points. What it comes to is larger still in the end.
      const told = flight?.from.deep && target === flight.to ? smooth(0.04, 0.2, flight.t) : near ? halfway : 0;
      const least = mix(small, Math.max(small, half * subject(target.deep!)), told);
      const real = (depth: number) => target.radius / au / depth / HALF, hole = isDrawn(target.deep);
      const depth = placed(target.at).w, size = Math.max(real(depth) * half, least);
      // Whoever is inside of it, or passes close by, would only see its photograph as a wall of light.
      const within = flight && [flight.from, flight.to].some(({ key }) => HOMES[key] === target.key);
      if (!near && within) continue;
      // On the way between M87 and its black hole the galaxy comes and goes with its size; whoever looked at it from close by sees it go gently.
      const wall = within ? smooth(half * 0.8, half * (target.key === 'm1' ? 8 : 5), size) : smooth(half * 0.7, half * 1.8, size);
      const apart = !near ? 1 - wall : within ? 1 - wall * (target === flight!.from ? smooth(0, 0.12, flight!.t) : 1) : 1;
      if ((!near && size < 0.4) || !apart) continue;
      if (size > 3) far.set(target.key, size);
      const opened = hole ? Math.max(smooth(1, 5, real(depth) * half), told) : 0;
      if (opened < 1) items.push({ globe: pictures.get(target.key)!, at: target.at, radius: () => size / half, bright: bright * apart * (1 - opened) });
      if (opened > 0) items.push({ globe: target.globe, at: target.at, radius: (depth) => Math.max(real(depth), (told * subject(target.deep!)) / DISC), bright: opened });
    }
    drawBalls(items);
  }

  /** Whether the planets of the other star are what the view is about, and which of them is. */
  const amongWorlds = () => (flight ? [flight.to, flight.from] : [focus]).find(({ deep }) => deep?.world);
  /** The star and its planets at their real places and sizes; from farther away larger than life, but never in each other's way. */
  function drawWorlds() {
    const at = amongWorlds(), au = distancePc * PC_AU, grown = smooth(Math.log(0.012), Math.log(0.14), Math.log(au)), seen = at ? nearSystem(au) : 0;
    worlds.ways.visible = seen > 0.002;
    if (!at) return;
    worlds.ways.position.copy(host.at).sub(centre).divideScalar(distancePc);
    worlds.ways.scale.setScalar(1 / au);
    worlds.gain.value = seen * wayGain * mix(at === host ? 1.1 : 0.4, 0.9, grown) * (1 - starGain);
    const half = innerHeight / 2, real = (target: Target, depth: number) => (Math.tan(Math.asin(Math.min(0.92, target.radius / au / depth))) / HALF) * half;
    const middle = project(host.at), inner = project(system1[1].at), items: Parameters<typeof drawBalls>[0] = [];
    for (const target of system1) {
      const spotted = project(target.at), main = flight ? target === flight.to || target === flight.from : target === focus;
      if (!spotted || (!main && !seen && target !== host)) continue;
      const depth = placed(target.at).w;
      // What stands beside the viewer or behind has no size on the screen: worked out all the same, it would fill it.
      if (target !== focus && depth * distancePc < 0.3 * way.length()) continue;
      const gap = target !== host && middle ? Math.hypot(spotted.x - middle.x, spotted.y - middle.y) : inner ? Math.hypot(spotted.x - inner.x, spotted.y - inner.y) : 0;
      const least = target === host ? clamp(gap * 0.4, 3, 13) * grown : Math.min(mix(at === host ? 5.5 : 3.6, 9, grown) * shareOf(target.key), Math.max(1.5, gap * 0.28));
      // From farther out only a red point is left, as of every other star that is visited.
      const point = target === host ? 1 - smooth(0.7, 0.88, place) : 0, size = Math.max(real(target, depth), least * seen, 2.4 * point);
      if (size < 0.6) continue;
      far.set(target.key, size);
      items.push({ globe: target.globe, at: target.at, radius: () => size / half, bright: main ? 1 : Math.max(seen, point) });
    }
    drawBalls(items);
  }

  function drawGlobes(shown: Target, slot: Slot, x: number, y: number, dt: number) {
    const paint = (target: Target, at: Slot) => { if (target.globe.ready) put(target.globe, at); };
    for (const s of solar) if (s.body!.near !== undefined && s.globe instanceof Globe) (s.globe.hub ??= new Vector3()).copy(planetFor.get(s)!.at).sub(s.at).normalize();
    if (swap) {
      swap.t = Math.min(1, swap.t + (dt * hurry()) / (calm.matches ? 0.01 : 1.7));
      const t = ease(swap.t), { from, ahead } = swap;
      // A moon or a spacecraft comes and goes with the planet that stands behind it.
      const behind = (target: Target) => { const planet = beforeOf(target); return planet ? { planet, slot: { ...behindSlot(planet, target), bright: planet === sun || above(target, planet) ? 1 : DIM } } : null; };
      const leaving = behind(from), coming = behind(focus), late = smooth(0.1, 1, t), early = smooth(0, 0.9, t);
      const come = () => {
        if (coming) paint(coming.planet, ahead ? between(aheadSlot(), coming.slot, late) : between(passedSlot(), coming.slot, t));
        paint(focus, ahead ? between(aheadSlot(), slot, late) : between(passedSlot(), slot, t));
      };
      const go = () => {
        if (leaving) paint(leaving.planet, ahead ? between(leaving.slot, passedSlot(), t) : between(leaving.slot, aheadSlot(), early));
        paint(from, ahead ? between(stageSlot(from), passedSlot(), t) : between(stageSlot(from), aheadSlot(), early));
      };
      if (ahead) { come(); go(); } else { go(); come(); }
      if (swap.t === 1) swap = null;
      return;
    }
    drawDeep();
    drawWorlds();
    if (shown.deep) return;
    // Same size as the real distance gives, measured at the edge of the disc.
    const au = distancePc * PC_AU;
    const radius = Math.tan(Math.asin(Math.min(0.92, shown.radius / au))) / HALF;
    if (!drawSystem(shown) && radius * innerHeight > 1.2) paint(shown, { radius, x, y, bright: 1 });
  }

  /** The farthest first: around the Sun they crowd each other. */
  function nameDeep(labels: Label[]) {
    if (flight || place < 0.62) return;
    for (const target of [...deeps].reverse()) {
      const size = far.get(target.key), at = size && project(target.at);
      if (!size || !at || size < 6) continue;
      const wide = Math.min(size * 0.75, 90);
      labels.push({ ...at, x: at.x + 4 + wide, left: at.x - 4 - wide, text: target.name, main: target === focus, go: () => visitOrLand(target) });
    }
  }

  function stopsOf(target: Target): Stop[] {
    const { body } = target, deep = target.deep?.world ? undefined : target.deep, [close, , ...far] = t.stops, from = rest(target), at = (place: number) => (place - from) / (END - from);
    if (!deep) return [body?.craft ? t.ui.crafts : close, body ? t.ui.solarSystem : t.ui.interstellar, ...far].map((name, i, all) => [name, i / (all.length - 1)]);
    const [galaxy, group, realm] = far.slice(-3), first: Stop = [t.ui[deep.kind], 0];
    if (isRemote(deep)) return [first, [group, at(GROUP)], [realm, 1]];
    return [first, ...(deep.kind === 'satellite' ? [] : [[t.ui.interstellar, at((from + 1) / 2)] as Stop]), [galaxy, at(1)], [group, at(GROUP)], [realm, 1]];
  }

  const lightYearsNow = () => distancePc * PC_LY;
  /** Where the outline of the solar wind's edge is in view beside the words, for its name. */
  function rimAt() {
    const heart = centre.clone().divideScalar(-distancePc), eye = camera.position.clone().sub(heart), d = eye.length(), r = HELIOPAUSE / (distancePc * PC_AU);
    if (d <= r) return null;
    const side = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), top = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    // First down on the right, then around either way.
    for (const degrees of [-32, -24, -40, -16, -48, 24, 32, 16, 40, 48, 60, 75, 90, -60, -75, -90]) {
      const a = (degrees * Math.PI) / 180;
      const at = project(eye.clone().multiplyScalar(r * r / d / d).addScaledVector(side, Math.cos(a) * r * Math.sqrt(1 - (r / d) ** 2)).addScaledVector(top, Math.sin(a) * r * Math.sqrt(1 - (r / d) ** 2)).multiplyScalar(distancePc));
      if (at && at.x > innerWidth * (layout.phone ? 0.1 : 0.45) && at.x < innerWidth - 20 && at.y > 90 && at.y < innerHeight * (layout.phone ? 0.5 : 0.84)) return at;
    }
    return null;
  }

  /** The landing that the row was last opened for. */
  let rowOf: Landing | null = null;
  /** The landing whose neighbours have been fetched. */
  let aheadOf: Landing | null = null;
  /** What may come next is fetched before anyone goes there, so that the picture is dark only for a moment. */
  const fetchAhead = (...ones: (Landing | undefined)[]) => {
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    void import('./landers').then(({ fetchAhead }) => { for (const one of ones) if (one) fetchAhead(one.figure); }).catch(() => {});
  };
  // Passing over the row on the way elsewhere fetches nothing; resting on a landing does.
  let dwelling = 0;
  for (const kind of ['pointerover', 'pointerdown', 'focusin']) pick('#list').addEventListener(kind, ({ target }) => {
    clearTimeout(dwelling);
    const key = (target as Element).closest<HTMLElement>('button')?.dataset.key ?? null;
    if (site) dwelling = window.setTimeout(() => fetchAhead(landingOf(key)), kind === 'pointerdown' ? 0 : 100);
  }, { passive: true });
  /** Beside the ground there are the card, the address of the place, and the row, which leads from one landing to the next. */
  function siteWords() {
    const { one } = site!, here: Part = landingOf(one.key) ? 'landings' : 'crafts';
    if (rowOf !== one || part !== here) { rowOf = one; part = here; opened = null; }
    const shows = opened ?? part;
    showParts(shows);
    showList(`${shows}-${language}`, entriesOf(shows), one.key, travel);
    showCard(!unseen);
    drawLabels([], [], 0);
    markIndex(one.key);
    if (!unseen) follow(one.key);
    if (aheadOf !== one && site!.view!.landed) { aheadOf = one; const i = LANDINGS.indexOf(one); if (i >= 0) fetchAhead(LANDINGS[i + 1], LANDINGS[i - 1]); }
  }

  /** The words of a flight that is retraced: its stops in the sky, and beside it what happened at the last one. */
  function routeWords(route: Route, stamp: number) {
    const said = `${route.body.key}-${route.stop}`;
    if (!flight && !route.winding && !route.leaving && toldStop !== said) { toldStop = said; tellStop(); }
    showCard(!flight && !route.winding && !route.leaving);
    if (stamp - blockedAt > 400) {
      blockedAt = stamp;
      blocked = ['#route', '#card', '#menu', '#side'].map((s) => pick(s).getBoundingClientRect());
    }
    const labels: Label[] = [], probe = solar.find((s) => s.body === route.body)!;
    const put = (target: Target, main: boolean) => {
      const at = project(target.at), wide = bulk.get(target.key) ?? 2;
      if (at) labels.push({ ...at, x: at.x + 2 + wide, left: at.x + 4 - wide, around: main ? 30 : 20, text: target.name, detail: main && !route.near && trace.shellGain.value > 0.25 ? t.route.zones[zoneOf(route.body, route.time)] : undefined, main, id: target.key, go: () => visitOrLand(target) });
    };
    if (launch && veil < 0.5) {
      const at = launch.t > 9 && launch.spot;
      if (at) labels.push({ ...at, x: at.x + 12, left: at.x - 12, around: 22, text: probe.name, main: true, id: probe.key });
    } else if (route.nearness < 0.5 || (route.scene!.pass && route.thrust < 0.01)) put(probe, true); // Its name must not cover the flame of its engine.
    const { scene, nearness } = route;
    if (nearness > 0.5) {
      if (scene!.pass) {
        const planet = solar.find((s) => s.body === scene!.pass!.planet)!, end = nearness > 0.9 && project(flyby.end.clone().divideScalar(PC_AU).add(planet.at));
        if (end) labels.push({ ...end, x: end.x + 6, left: end.x - 6, around: 18, id: 'straight', text: scene!.pass!.caught ? t.route.unbraked : t.route.straight(planet.name) });
      }
    } else if (route.near && routeGain > 0.6 && veil > 0.6) put(earth, false);
    else if (routeGain > 0.6 && veil > 0.6) {
      route.keys.slice(0, -1).forEach((key, i) => {
        const at = i <= route.stop && (i > 0 || trace.hold.value < 0.6) && project((i ? wayOf(route.body).at(route.times[i]) : trace.start).divideScalar(PC_AU));
        if (at) labels.push({ ...at, x: at.x + 5, left: at.x - 5, around: 18, id: `stop-${key}`, text: nameOf(key), detail: String(new Date(route.times[i]).getUTCFullYear()), main: i === route.stop, go: () => route.go(i) });
      });
      const rim = trace.shellGain.value > 0.35 && rimAt();
      if (rim) labels.push({ ...rim, x: rim.x + 6, left: rim.x - 6, id: 'heliopause', text: t.ui.heliopause, detail: t.au(Math.round(HELIOPAUSE)), go: openGlossary });
      for (const target of solar) if (!target.body!.minor && apartNow(target, sun) && steady(target) > 0.6) put(target, false);
    }
    drawLabels(labels, blocked, layout.phone ? 9 : 16);
    canvas.classList.toggle('over', overDeep);
  }

  const fromSun = { key: 'sun', get name() { return t.names.sun; }, get detail() { return t.ui.solarSystem; }, color: SUN.glow };
  /** What each kind holds; the row below and the index beside it show the same. */
  const entriesOf = (kind: Part): Entry[] => {
    if (kind === 'crafts') return crafts.map(({ key, name, body }) => ({ key, name, detail: craftAway(body!), ball: `crafts/${body!.craft!.file}`, size: body!.dot }));
    if (kind === 'landings') return LANDINGS.map((one) => ({ key: one.key, name: t.landings[one.key][0], detail: `${t.names[one.world]}, ${one.day.slice(0, 4)}`, ball: `landers/${one.figure}`, size: 26 }));
    if (kind === 'stars') {
      const known = famous.map((s) => ({ key: s.key, name: s.name, detail: inWords((s.lightYears / PC_LY) * PC_AU), color: s.color, away: s.lightYears })), away = host.at.length() * PC_LY;
      const i = known.findIndex((s) => s.away > away);
      return [fromSun, ...known.slice(0, i), { key: host.key, name: host.name, detail: awayOf(host.deep!), color: HOST.color }, ...known.slice(i)].map(({ key, name, detail, color }) => ({ key, name, detail, color }));
    }
    if (kind === 'planets') return BODIES.map((b) => ({ size: b.dot, key: b.key, name: t.names[b.key], detail: b.orbit ? t.au(distanceOf(b)) : t.ui.centre, ball: `maps/${b.key}` }));
    return deeps.filter(({ deep }) => !deep!.world && isGalaxy(deep!) === (kind === 'galaxies')).map(({ key, name, deep }) => ({ key, name, detail: awayOf(deep!), ball: `deep/${key}`, size: isRemote(deep!) ? 36 : 24 }));
  };
  /** The star and its planets, for whoever is there. */
  const worldEntries = (): Entry[] => system1.map(({ key, name, deep }) => (key === host.key ? { key, name, detail: awayOf(deep!), color: HOST.color } : { key, name, detail: t.facts.year((deep!.world as World).days)[1], ball: `maps/${key}`, size: Math.round(24 * shareOf(key)) }));
  const figureEntries = (): Entry[] => CONSTELLATIONS.map(({ key }) => ({ key, name: t.constellations[key][0], detail: t.constellations[key][1], drawing: figures.drawing(key) }));
  const travel = (key: string) => {
    const landing = landingOf(key);
    if (landing) return openSite(landing);
    const star = famous.find((s) => s.key === key);
    if (star) visit(asTarget(star)); else visitOrLand([...solar, ...deeps].find((s) => s.key === key)!);
  };
  // The name leads back to where everything begins; held with a key it opens a page of its own, as every link does.
  const brand = pick<HTMLAnchorElement>('#brand');
  const lead = () => { brand.href = homeLink(); pick<HTMLAnchorElement>('#story').href = storyLink(); };
  lead();
  onLanguage(lead);
  brand.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (mode === 'stars') setMode('roam'); travel(EARTH.key); };
  onReturn((key) => { if (CONSTELLATIONS.some((c) => c.key === key)) gaze(key); else travel(key); });
  /** What sort of thing it is, in words, so that whoever looks for black holes finds them all. */
  const sortOf = (key: string) => {
    const landing = landingOf(key);
    if (landing) return `${siteKind(landing)} ${landing.latin} ${t.names[landing.world]} ${landing.agencies.join(' ')}`;
    const { body, deep } = [...solar, ...deeps].find((s) => s.key === key) ?? {};
    return deep ? `${t.ui[deep.kind]} ${deep.latin}` : body ? `${t.ui[body.kind ?? 'planet']} ${body.latin}` : '';
  };
  buildIndex(() => [...(['planets', 'crafts', 'landings', 'stars', 'deep', 'galaxies'] as const).map((kind): Chapter => ({
    part: kind, title: { planets: t.ui.solarSystem, crafts: t.ui.crafts, landings: t.ui.landings, stars: t.ui.suns, deep: t.ui.deepSky, galaxies: t.ui.galaxies }[kind],
    // Moons follow their planet; the asteroids stand where their orbits lie.
    entries: (kind === 'stars' ? entriesOf(kind).flatMap((entry): Entry[] => (entry.key === host.key ? [entry, ...worldEntries().slice(1).map((one) => ({ ...one, under: true }))] : [entry])) : kind !== 'planets' ? entriesOf(kind) : solar.filter((s) => !s.body!.craft).map(({ key, name, body }) => ({
      key, name, under: !!body!.planet, ball: `maps/${key}`, color: body!.glow, detail: body!.planet || !body!.kind ? '' : t.ui[body!.kind],
    }))).map((entry) => ({ ...entry, kind: sortOf(entry.key) })),
  })), ...(inApp ? [] : [{ part: 'figures', title: t.ui.stars, entries: figureEntries() } satisfies Chapter])], (key, kind) => { if (kind === 'figures') { gaze(key); return; } if (kind === 'crafts' && !layers.crafts) toggleLayer('crafts'); travel(key); });

  /** What the corner says: how far it is to the body that is visited, or to the one where the camera is going, counted from its ground. */
  let read = '', readAt = 0;
  function readout(au: number, shown: Target, stamp: number) {
    // Figures that change in every picture cannot be read.
    if (flight && stamp - readAt < 120) return read;
    const target = flight && !flight.to.deep ? flight.to : shown, away = flight?.glide instanceof Relay ? flight.glide.left * PC_AU : target === shown && !flight ? au : spot3.copy(centre).addScaledVector(toward, distancePc).sub(target.at).length() * PC_AU;
    const ground = (target.body && !target.body.craft) || target.deep?.world ? Math.max(0, away - target.radius) : away;
    readAt = stamp;
    return (read = inWords(flight ? Number((ground * AU_KM).toPrecision(2)) / AU_KM : ground));
  }
  const spot3 = new Vector3(), spot4 = new Vector3();
  /** Up close: the part of the space station in the middle of the picture, and since when. */
  let partSeen: StationPart | null = null, partSince = 0, partTold: StationPart | null = null;
  const nationName = (nation: Nation) => (nation === 'eu' ? t.facts.europe : new Intl.DisplayNames(language, { type: 'region' }).of(nation.toUpperCase())!);
  /** The card tells about the part that is looked at. */
  function tellPart(stamp: number) {
    const hull = closeUp(), best = hull && lookedAt(hull);
    document.body.classList.toggle('told', !!hull && !!partTold);
    if (best !== partSeen) { partSeen = best; partSince = stamp; }
    if (!hull) {
      if (partTold) { partTold = null; if (!flight && !swap && !route) setTimeout(() => { if (!partTold && !route) describe(flight?.to ?? focus); }, 320); }
      return;
    }
    if (partSeen !== partTold) showCard(false);
    else if (partTold) showCard(true);
    if (partSeen && partSeen !== partTold && stamp - partSince > 350) {
      partTold = partSeen;
      const seen = partSeen;
      fillSteady(() => fillCard(t.names.iss, ...t.parts[seen], (OWNERS[seen] ?? [] as Nation[]).map((nation, i): Fact => [i ? t.facts.builder : t.facts.owner, nationName(nation!), nation]), []));
    }
  }
  const lookedAt = (hull: Hull) => { const { eye, way } = hull.sight(held.x + held.shift, held.y); return firstOn(eye, way); };
  /** The space station, once the viewer has come close to it. */
  const closeUp = () => (focus.body?.key === 'iss' && focus.globe instanceof Hull && document.body.classList.contains('close') ? focus.globe : null);
  function nameParts(labels: Label[]) {
    const hull = closeUp();
    if (!hull) return;
    const { eye } = hull.sight(0, 0), all = PART_KEYS.flatMap((key) => { const at = isPlain(eye, key) && hull.spot(PARTS[key][0]); return at && Math.abs(at.x) < 1 && Math.abs(at.y) < 1 ? [{ key, ...at }] : []; });
    // What stands far behind the rest would seem to belong to what is before it.
    const reach = Math.min(...all.map(({ depth }) => depth)) * 1.9;
    for (const { key, x, y } of all.filter(({ depth }) => depth < reach).sort((a, b) => Number(b.key === partSeen) - Number(a.key === partSeen) || a.depth - b.depth)) {
      const at = { x: ((x + 1) / 2) * innerWidth, y: ((1 - y) / 2) * innerHeight };
      labels.push({ ...at, x: at.x + 8, left: at.x - 8, around: 18, id: `part-${key}`, text: t.parts[key][0], main: key === partSeen, go: () => {
        hull.goToPoint(PARTS[key][0]);
        goal = rest(focus) - closerBy(5, closest(focus));
      } });
    }
  }

  function words(au: number, shown: Target, out: number, stamp: number) {
    if (route) return routeWords(route, stamp);
    if (site) return;
    const settled = !flight && !swap && place - rest(focus) < 0.028 && rest(focus) - place < entry(focus) * 0.25 && mode === 'roam';
    if (!document.body.classList.contains('close')) showCard(settled || (!flight && !swap && (mode === 'stars' && Math.abs(place - SKY) < 0.03)));
    const headed = flight?.to ?? focus, here: Part = headed.deep && !headed.deep.world ? (isGalaxy(headed.deep) ? 'galaxies' : 'deep') : place > 1.08 ? 'galaxies' : place > 0.8 ? 'deep' : headed.star || headed.deep?.world || place > 0.4 ? 'stars' : headed.body?.craft ? 'crafts' : 'planets';
    if (here !== part) { part = here; opened = null; }
    const shows = opened ?? part;
    showParts(shows);
    const current = next?.key || headed.key, stop = bodyOf(current)?.planet ?? current;
    if (turning) { /* the old mode's list is still on the page */ } else if (mode === 'stars') {
      showList(`figures-${language}`, figureEntries(), figure, face);
    } else if (shows === 'stars' && !opened && headed.deep?.world) showList(`worlds-${language}`, worldEntries(), current, travel);
    else showList(`${shows}-${language}`, entriesOf(shows), shows === 'planets' ? stop : current, travel);
    markIndex(current);
    follow(mode === 'stars' ? figure : current);
    // The first sound takes the browser a moment, which nobody should see in the middle of a flight.
    if (!flight && !swap) board(headed.key);
    const beyond = !!headed.deep && isRemote(headed.deep);
    const from = beyond && pullOf(headed) < 0.6 ? t.from(shown.name) : place > GROUP + 0.08 ? t.ui.midwayVirgo : place > 1.08 ? t.ui.midway : place > 0.93 && place > rest(headed) + 0.04 ? t.ui.galaxy : t.from((flight && !flight.to.deep ? flight.to : shown).name);
    const distance = readout(au, shown, stamp);
    const { globe } = focus, coming = !flight && !swap && globe instanceof Hull && globe.arrived !== null ? t.details(globe.arrived) : '';
    // Until the next world is the larger one in the picture, the figures stay those of the last.
    if (said !== from + distance + coming && !(swap && swap.t < 0.5)) {
      said = from + distance + coming;
      pick('#where').replaceChildren(from, Object.assign(document.createElement('b'), { textContent: distance }), ...(coming ? [Object.assign(document.createElement('i'), { textContent: coming })] : []));
    }
    document.body.classList.toggle('close', mode === 'roam' && !flight && !swap && !!focus.body?.craft?.fine && rest(focus) - place > entry(focus) * 0.25);
    tellPart(stamp);
    // The ruler begins at what fills the view, wherever that is.
    moveRuler((place - ground) / (END - ground), distance, stopsOf(headed));
    const go = tour ? t.ui.stop : outward() ? (mode === 'stars' ? t.ui.flyOut : t.ui.allTheWay) : mode === 'stars' ? t.ui.toEarth : layout.phone && place > 1.08 ? t.ui.back : t.backTo(focus.name);
    // On the way it would name what is being left.
    if (!flight && pick('#tour').textContent !== go) pick('#tour').textContent = go;

    if (stamp - blockedAt > 400) {
      blockedAt = stamp;
      blocked = (['#list', '#parts', '#ruler', '#where', '#tour', '#menu', '.bar', ...(document.body.classList.contains('sided') ? ['.pane'] : []), '.aside', ...(mode === 'roam' && place > 0.02 && !(layers.stars && settled) && !partTold ? [] : ['#card'])]).map((s) => pick(s).getBoundingClientRect());
    }
    const labels: Label[] = [];
    corners = [];
    // Something small is marked while it is still too far away to be seen.
    const small = flight?.glide && kin(flight.from, flight.to) && flight.to.body!.planet ? flight.to : null, there = small && (relay ? relay.small === small : inSight(small)) && (bulk.get(small.key) ?? 0) < 9 && (relay ? { x: ((relay.before.x! + 1) / 2) * innerWidth, y: ((1 - relay.before.y) / 2) * innerHeight } : project(small.at));
    if (there) labels.push({ ...there, x: there.x + 10, left: there.x - 10, around: 20, text: small!.name, main: true, id: small!.key });
    else if (mode === 'stars' && place > 0.3 && place < 0.72) {
      const at = place > 0.45 && project(sun.at);
      if (at) labels.push({ ...at, x: at.x + 4, text: t.names.sun, main: true });
      const wanted = [...new Set(catalogue.figures[figure].flat())].map((i) => catalogue.star(i))
        .sort((a, b) => a.magnitude + 5 * Math.log10(a.lightYears) - b.magnitude - 5 * Math.log10(b.lightYears));
      for (const star of wanted) {
        const at = project(star.at);
        if (at) corners.push(at);
        if (at && catalogue.named.has(star.index)) labels.push({ ...at, x: at.x + 4, left: at.x - 4, text: star.name, detail: inWords((star.lightYears / PC_LY) * PC_AU), go: () => visit(asTarget(star)) });
      }
      if (hover >= 0 && starsOpen()) {
        const star = catalogue.star(hover), at = project(star.at);
        if (at) labels.push({ ...at, x: at.x + 4, text: star.name, detail: inWords((star.lightYears / PC_LY) * PC_AU), main: true, go: () => visit(asTarget(star)) });
      }
      if (place < 0.45) for (const c of CONSTELLATIONS) {
        const at = c.key !== figure && project(figures.middle(c.key));
        if (at) labels.push({ ...at, text: t.constellations[c.key][0], centre: true, go: () => face(c.key) });
      }
    } else if (place > 0.02 && place < 0.4 && !swap && mode !== 'stars' && shown.body) {
      const order = [...solar].sort((a, b) => Number(b.key === shown.key) - Number(a.key === shown.key) || Number(!!a.body!.minor) - Number(!!b.body!.minor));
      for (const target of order) {
        const at = (level > 0.06 || kin(target, shown)) && !missing(target) && !covered.has(target.key) && apartNow(target, shown) && project(target.at);
        if (at) labels.push({ ...at, x: at.x + 2 + (bulk.get(target.key) ?? 2), left: at.x + 4 - (bulk.get(target.key) ?? 2), around: 20, text: target.name, detail: trace.shellGain.value > 0.25 && hasRoute(target.body) ? t.route.zones[zoneOf(target.body!, now.getTime())] : undefined, main: target.key === shown.key, go: () => visitOrLand(target) });
      }
    } else if (place < 0.4 && !swap && mode !== 'stars' && amongWorlds()) {
      for (const target of system1) {
        const size = far.get(target.key), at = size && (target !== focus || place > 0.05) && !flight && project(target.at);
        // What stands right before or behind the star has no name of its own there.
        const sunward = at && target !== host && project(host.at), hidden = sunward && Math.hypot(sunward.x - at.x, sunward.y - at.y) < Math.max(far.get(host.key) ?? 0, (far.get(host.key) ?? 0) < 14 ? 34 : 0), front = at && target !== focus && placed(target.at).w > 1 && project(focus.at), covered = front && place < 0.1 && Math.hypot(front.x - at.x, front.y - at.y) < (far.get(focus.key) ?? 0);
        // No name may cover a planet that is hardly larger than its letters.
        if (at && size < 14) corners.push({ x: at.x, y: at.y });
        if (at && !hidden && !covered) labels.push({ ...at, x: at.x + 3 + size, left: at.x - 3 - size, around: 20, text: target.name, main: target === focus, go: () => visitOrLand(target) });
      }
    } else if (place >= 0.4 && place < 0.88) {
      const home = project(sun.at);
      if (home) labels.push({ ...home, x: home.x + 4, text: t.names.sun, main: true, go: () => visit(sun) });
      if ((focus.star || focus.deep?.world) && !flight) { const at = project(focus.at); if (at) labels.push({ ...at, x: at.x + 4, text: focus.name, main: true, go: () => { goal = 0; } }); }
      nameDeep(labels);
      if (hover >= 0 && starsOpen()) {
        const star = catalogue.star(hover), at = project(star.at);
        if (at) labels.push({ ...at, x: at.x + 4, text: star.name, detail: inWords((star.lightYears / PC_LY) * PC_AU), main: true, go: () => visit(asTarget(star)) });
      }
      const bright: { value: number; index: number }[] = [];
      for (const index of catalogue.named.keys()) {
        spot.fromArray(catalogue.places, index * 3);
        const d = Math.hypot(spot.x - centre.x - toward.x * distancePc, spot.y - centre.y - toward.y * distancePc, spot.z - centre.z - toward.z * distancePc);
        bright.push({ index, value: catalogue.magnitudes[index] + 5 * Math.log10(d / 10) });
      }
      bright.sort((a, b) => a.value - b.value);
      const most = labels.length + (place < 0.72 ? 24 : 12);
      for (const { index } of bright) {
        if (labels.length >= most) break;
        const at = project(new Vector3().fromArray(catalogue.places, index * 3));
        if (at && at.x > 0 && at.x < innerWidth && at.y > 0 && at.y < innerHeight) labels.push({ ...at, x: at.x + 4, text: starName(catalogue.named.get(index)!.latin), go: () => visit(asTarget(catalogue.star(index))) });
      }
    } else if (place >= 0.88) {
      const home = project(sun.at);
      if (home && place < 1.08) labels.push({ ...home, x: home.x + 4, text: t.ui.here, main: true, go: () => visit(sun) });
      const heart = place >= 1.08 && !flight && project(CENTER), wide = (GALAXY / 2.5 / lightYearsNow() / HALF) * (innerHeight / 2);
      if (heart) labels.push({ ...heart, x: heart.x + 6 + wide, left: heart.x - 6 - wide, text: t.stops[4], main: true, go: () => { if (focus.deep && isRemote(focus.deep)) return visit(sun, 1); tour = null; goal = 1; } });
      nameDeep(labels);
    }
    // The names of the constellations, in the part of the sky that no planet hides.
    if (layers.stars && mode === 'roam' && place < 0.4 && !flight && !swap) for (const { key } of CONSTELLATIONS) {
      const at = project(figures.middle(key));
      const free = at && solar.every((s) => { const radius = bulk.get(s.key), ball = radius && project(s.at); return !ball || Math.hypot(ball.x - at.x, ball.y - at.y) > radius; });
      if (free) labels.push({ ...at, text: t.constellations[key][0], centre: true, go: () => gaze(key) });
    }
    if (!there) nameParts(labels);
    // Beside a planet itself: its moons and spacecraft, small lights where they really are at this moment.
    const lit = settled && place <= 0.02 && !!focus.body && (!focus.body.planet || !!sitesOf(focus.key).length) && !focus.body.craft && focus !== sun && !sizes && !route && !tour;
    if (lit && !focus.body!.planet) for (const target of solar) {
      const at = target !== focus && kin(target, focus) && !missing(target) && inSight(target) && project(target.at);
      if (at && at.x > 0 && at.x < innerWidth && at.y > 0 && at.y < innerHeight) labels.push({ ...at, x: at.x + 4, left: at.x - 4, around: 20, text: target.name, lit: (bulk.get(target.key) ?? 0) < 4, go: () => visitOrLand(target) });
    }
    // And where something came down on its ground.
    const slot = lit && focus.globe instanceof Globe && drawnAt.get(focus.globe)?.slot;
    if (slot) for (const one of sitesOf(focus.key)) {
      const at = (focus.globe as Globe).spot(one.at, one.world === 'titan' ? 180 : 0, lent, slot, toward, up);
      if (at) labels.push({ x: ((at.x + 1) / 2) * innerWidth + 4, left: ((at.x + 1) / 2) * innerWidth - 4, y: ((1 - at.y) / 2) * innerHeight, around: 18, id: `site-${one.key}`, text: t.landings[one.key][0], lit: true, go: () => openSite(one) });
    }
    const parted = labels.some(({ id }) => id?.startsWith('part-'));
    drawLabels(labels, blocked, there ? 1 : parted ? (layout.phone ? 7 : 16) : lit || focus.deep?.world ? (layout.phone ? 9 : 18) : out < 0.5 ? 0 : layout.phone ? 12 : 26, corners);
    canvas.classList.toggle('over', overDeep || (hover >= 0 && starsOpen()));
  }

  if (import.meta.env.DEV) Object.assign(window, { astro: { view: () => ({ way: toward.toArray(), up: up.toArray(), held: { ...held }, place, au: distancePc * PC_AU, together: kinGain, yaw, pitch, bulk: [...bulk], balls: solar.flatMap((s) => { const b = drawnAt.get(s.globe); return b?.count === count ? [[s.key, b.slot.x, b.slot.y, b.slot.radius, b.slot.bright, b.age ? 0 : b.off]] : []; }) }), mode: setMode, face, visit: (key: string) => visit([...solar, ...deeps].find((s) => s.key === key) ?? asTarget(catalogue.find(key))), go: (p: number) => { place = goal = p; }, spot: (key: string) => { const target = [...solar, ...deeps].find((s) => s.key === key)!, at = project(target.at); return at && [at.x, at.y, far.get(key) ?? bulk.get(key) ?? 0]; }, route: (key: string) => openRoute(solar.find((s) => s.key === key)!), retraced: () => route, look: (a: number, b: number) => { yaw = a; pitch = b; }, state: () => ({ mode, place, home: home(), focus: focus.key, flight: !!flight, swap: !!swap }) } });
  requestAnimationFrame(tick);

  // Its shaders can be compiled while its picture is still on its way.
  const ball = balls.get(focus.key);
  if (card && ball) void card.compileAsync(ball.root, near);

  // What is not in the first picture gets ready once that is there.
  const readyRest = () => {
    // What is in view goes first where shaders compile beside the drawing.
    if (card && (card.partial || awaited !== null || unseen || next || waits())) { setTimeout(readyRest, 200); return; }
    // For `scripts/shaders.mjs`.
    if (import.meta.env.DEV) dispatchEvent(new Event('settled'));
    warm(renderer, sky, camera);
    galaxy.warm(renderer, camera);
    for (const body of BODIES.filter(({ lit, rings, star }) => lit || rings || star)) warm(renderer, balls.get(body.key)!.root, near);
    warm(renderer, [...pictures.values()][0].mesh, near);
    for (const { globe } of deeps) if (globe instanceof Hole || globe instanceof Pulsar) globe.warm(renderer, near);
  };
  setTimeout(readyRest, 400);
}

start().catch((error: unknown) => {
  console.error(error);
  const fail = pick('#fail');
  document.body.classList.add('up', 'here');
  fail.hidden = false;
  const [title, words, again] = fail.children as unknown as HTMLElement[];
  title.textContent = t.ui.lost;
  words.textContent = error instanceof NoGraphics ? t.ui.noGraphics : t.ui.failed;
  again.textContent = t.ui.again;
  again.onclick = () => location.reload();
});
