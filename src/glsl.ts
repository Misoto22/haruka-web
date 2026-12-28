export const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + 11.3; a *= .5; } return s; }
`;

/** The same sums of noise, looked up in a table instead of worked out for every pixel. */
export const GRAIN = /* glsl */ `
uniform sampler3D uNoise;
float grain(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / vec3(textureSize(uNoise, 0)), 0.).r; }
/** Grain finer than a pixel would only shimmer and cost time; its mean stands for it. It goes over into that softly, or an edge would run over the ground. */
float grainsTo(vec3 p, float pixel) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { if (pixel > .9) return s + a - .015625; s += a * mix(grain(p), .5, smoothstep(.4, .9, pixel)); p = p * 2.07 + 11.3; pixel *= 2.07; a *= .5; }
  return s;
}
float grains(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * grain(p); p = p * 2.07 + 11.3; a *= .5; } return s; }
`;

/** Saturn's rings by distance in planet radii: C, B, Cassini's gap, A with Encke's gap. */
export const RINGS = /* glsl */ `
float ringBand(float r) {
  float fine = .72 + .28 * noise(vec3(r * 95., 3., 7.)) * (.6 + .8 * noise(vec3(r * 310., 1., 2.)));
  float c = smoothstep(1.235, 1.26, r) * (1. - smoothstep(1.52, 1.53, r)) * .22;
  float b = smoothstep(1.52, 1.56, r) * (1. - smoothstep(1.945, 1.952, r)) * .95;
  float gap = smoothstep(1.95, 1.96, r) * (1. - smoothstep(2.02, 2.03, r)) * .1;
  float a = smoothstep(2.02, 2.03, r) * (1. - smoothstep(2.265, 2.272, r)) * .66;
  a *= 1. - .85 * smoothstep(.006, .003, abs(r - 2.214));
  return (c + b + gap + a) * fine;
}
`;

/** `uShape`: how wide it is at the equator and how high at the poles, in its mean radius; `vObject` is a place on the ball before that. */
export const GLOBE_VERTEX = /* glsl */ `
uniform vec2 uShape; varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPlace; varying vec3 vObject;
void main() {
  vUv = uv; vObject = position;
  vec4 w = modelMatrix * vec4(position * uShape.xyx, 1.);
  vPlace = w.xyz; vNormalW = normalize(mat3(modelMatrix) * (normal / uShape.xyx));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const PLANET_FRAGMENT = /* glsl */ `
uniform sampler2D uNightMap, uRelief; uniform float uLit, uRough; uniform sampler2D uMap; uniform vec3 uLight, uLightObject, uRim; uniform float uBright, uSolid, uGrain, uRinged, uTone, uAir;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPlace; varying vec3 vObject;
${NOISE}${GRAIN}${RINGS}
/** The map without the soft squares of plain enlargement (Catmull-Rom in nine reads). */
vec3 sharpMap(vec2 uv) {
  vec2 size = vec2(textureSize(uMap, 0)), dx = dFdx(uv), dy = dFdy(uv);
  float texels = max(length(dx * size), length(dy * size));
  vec3 plain = texture2D(uMap, uv).rgb;
  if (texels > 1.) return plain;
  vec2 at = uv * size, middle = floor(at - .5) + .5, f = at - middle;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 p0 = (middle - 1.) / size, p3 = (middle + 2.) / size, p12 = (middle + w2 / w12) / size;
  #define READ(x, y) textureLod(uMap, vec2(x, y), 0.).rgb
  vec3 sum = (READ(p0.x, p0.y) * w0.x + READ(p12.x, p0.y) * w12.x + READ(p3.x, p0.y) * w3.x) * w0.y
    + (READ(p0.x, p12.y) * w0.x + READ(p12.x, p12.y) * w12.x + READ(p3.x, p12.y) * w3.x) * w12.y
    + (READ(p0.x, p3.y) * w0.x + READ(p12.x, p3.y) * w12.x + READ(p3.x, p3.y) * w3.x) * w3.y;
  return mix(max(sum, 0.), plain, smoothstep(.7, 1., texels));
}
/** How steep the ground is in one direction, enlarged without steps: a slope that breaks off between two points of the map makes stairs of every edge. */
float slope(vec2 uv, float from) {
  vec2 size = vec2(textureSize(uRelief, 0)), here = vec2(uv.x, from + .5 * uv.y);
  float texels = max(length(dFdx(here) * size), length(dFdy(here) * size)), plain = texture2D(uRelief, here).r;
  if (texels > 1.) return plain;
  // B-spline in four reads, which must not reach into the other half.
  vec2 at = here * size - .5, middle = floor(at), f = at - middle, g = 1. - f;
  vec2 w0 = g * g * g / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3;
  vec2 low = (middle - .5 + w1 / (w0 + w1)) / size, high = (middle + 1.5 + w3 / (w2 + w3)) / size;
  low.y = max(low.y, from + .5 / size.y); high.y = min(high.y, from + .5 - .5 / size.y);
  #define SLOPE(x, y) textureLod(uRelief, vec2(x, y), 0.).r
  float smoothed = mix(mix(SLOPE(low.x, low.y), SLOPE(high.x, low.y), w2.x + w3.x), mix(SLOPE(low.x, high.y), SLOPE(high.x, high.y), w2.x + w3.x), w2.y + w3.y);
  return mix(smoothed, plain, smoothstep(.6, 1., texels));
}
void main() {
  vec3 n = normalize(vNormalW), v = normalize(cameraPosition - vPlace);
  vec3 base = sharpMap(vUv) * uTone;
  if (uGrain > 0.) {
    float pixel = length(fwidth(vObject));
    float relief = grainsTo(vObject * 34., pixel * 34.) - .48 + .6 * (grainsTo(vObject * 130., pixel * 130.) - .48);
    // Finer still, for a globe larger than its map; it fades before it could shimmer.
    float fine = pixel * 420.;
    if (fine < 1.) relief += .55 * (grainsTo(vObject * 420., fine) - .48) * (1. - smoothstep(.4, 1., fine));
    base *= 1. + uGrain * relief * .9;
  }
  float l = dot(n, uLight);
  if (uRough > 0.) {
    // The measured ground leans towards the light or away from it. The map holds slopes from -1 to 1; its smallest steps are 2.7 kilometres, and drawn roughness goes on from there.
    vec3 up = normalize(vObject), east = normalize(vec3(up.z, 0., -up.x) + 1e-6), north = cross(up, east);
    vec2 lean = vec2(slope(vUv, .5), slope(vUv, 0.)) * 2. - 1.;
    float pixel = length(fwidth(up));
    lean += .22 * uRough * (vec2(grainsTo(up * 900., pixel * 900.), grainsTo(up * 900. + 7., pixel * 900.)) - .48);
    l = dot(normalize(up - (east * lean.x + north * lean.y) * 1.6), uLightObject);
  }
  float day = smoothstep(-.32, .95, l);
  if (uRinged > 0.) {
    float t = -vObject.y / uLightObject.y;
    if (t > 0.) day *= 1. - .75 * ringBand(length((vObject + uLightObject * t).xz));
  }
  float edge = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 color = base * (.012 + 1.25 * day * day) + mix(uRim, vec3(1.), .25) * edge * day * .75 * uAir;
  if (uLit > 0.) {
    float night = 1. - smoothstep(-.22, .16, l), lamps = texture2D(uNightMap, vUv).r;
    color += night * (base * vec3(.035, .05, .085) + (vec3(1., .62, .27) * lamps + vec3(1., .85, .6) * lamps * lamps) * 1.5 * (.4 + .6 * max(dot(n, v), 0.)) + uRim * edge * .1);
  }
  gl_FragColor = vec4(color * uBright, uSolid);
  #include <colorspace_fragment>
}`;

/** A giant boils in a few cells as large as itself, which push its edge out of round. */
/** `uSeed` moves the pattern, so that no two stars look alike; `uCell` is how small its cells are, `uCalm` how smooth it is, `uSpots` how spotted, and `uFlat` how much its spin presses it flat. */
export const STAR_VERTEX = /* glsl */ `
uniform float uGiant, uTime, uFlat;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPlace; varying vec3 vObject;
void main() {
  vUv = uv; vObject = position;
  float t = uTime * .02;
  float swell = .5 + .25 * (sin(position.x * 3.1 + position.y * 2.3 + t) + sin(position.y * 3.7 - position.z * 2.9 - t * 1.3));
  vec3 squash = vec3(1., 1. - uFlat, 1.);
  vec4 w = modelMatrix * vec4(position * squash * (1. + uGiant * .05 * swell), 1.);
  vPlace = w.xyz; vNormalW = normalize(mat3(modelMatrix) * (normal / squash));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const STAR_FRAGMENT = /* glsl */ `
uniform vec3 uRim; uniform float uBright, uSolid, uTime, uGiant, uSeed, uCell, uCalm, uSpots, uFlat;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPlace; varying vec3 vObject;
${GRAIN}
void main() {
  vec3 own = vObject + uSeed;
  float facing = max(dot(normalize(vNormalW), normalize(cameraPosition - vPlace)), 0.);
  vec3 drift = vec3(0., uTime * .012, uTime * .02);
  float swirl = grains(own * 3.2 * uCell + drift);
  float cells = grains(own * 17. * uCell + swirl * 3.5 - drift * 4.);
  float fine = grains(own * 70. * uCell + cells * 2. + drift * 9.);
  float heat = .30 + .75 * cells + .35 * fine + .5 * smoothstep(.52, .75, swirl);
  // No boiling reaches the surface of a hot star: only broad, faint clouds are on it.
  heat = mix(heat, .94 + .5 * (swirl - .5) + .24 * (cells - .5) + .06 * (fine - .5), uCalm);
  if (uSpots > 0.) heat *= 1. - uSpots * .8 * smoothstep(.56, .68, grains(own * 2.3 + drift * .5) + .1 * (cells - .5));
  // The equator of a star that spins fast lies farther out, and is cooler.
  heat *= 1. - uFlat * .5 * (1. - vObject.y * vObject.y);
  heat *= mix(.62, 1., pow(facing, .55));
  vec3 color = uRim * heat * heat * 1.25 + mix(uRim, vec3(1.), .55) * pow(max(heat - .72, 0.), 1.6) * 1.7;
  color += uRim * pow(1. - facing, 3.) * .8;
  if (uGiant > 0.) {
    vec3 slow = vec3(0., uTime * .006, uTime * .009), at = own * 1.25;
    vec3 bent = at + .9 * vec3(grains(at * 1.7 + slow), grains(at * 1.7 + 9. - slow), grains(at * 1.7 + 23. + slow)) - .45;
    // Hot gas comes up in the middle of a cell and sinks along its dark edges.
    float cell = grains(bent * 1.5 + slow), lanes = 1. - abs(2. * grains(bent * 2.6 - slow) - 1.), froth = grains(bent * 11. + cell * 3. + slow * 6.), foam = grains(own * 46. + froth * 4. + slow * 14.);
    float hot = smoothstep(.12, .88, cell) * 1.05 + .5 * (froth - .5) + .22 * (foam - .5) - .24 * smoothstep(.6, 1., lanes) + .1;
    hot = clamp(hot, 0., 1.2) * mix(.42, 1.14, pow(facing, .7));
    vec3 deep = uRim * vec3(.42, .11, .05), glow = uRim * vec3(1.05, .62, .4), white = mix(uRim, vec3(1., .9, .7), .62);
    vec3 boil = mix(deep * (.45 + .3 * foam + .35 * froth), glow, smoothstep(.05, .62, hot));
    boil = mix(boil, white * 1.2, smoothstep(.54, 1., hot));
    color = mix(color, boil + deep * 1.6 * pow(1. - facing, 2.5), uGiant);
  }
  color /= max(1., max(color.r, max(color.g, color.b)) * .92);
  gl_FragColor = vec4(color * uBright, uSolid);
  #include <colorspace_fragment>
}`;

/** Light around a globe, from how close each view ray passes to its edge. */
export const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uRim, uLight, uAxis; uniform float uBright, uSolid, uHalo, uEven, uGiant, uTime, uSeed; uniform vec2 uShape;
varying vec3 vPlace;
${GRAIN}
/** Seen from where a flattened globe is a ball. */
vec3 round_(vec3 v) { return (v + uAxis * dot(v, uAxis) * (uShape.x / uShape.y - 1.)) / uShape.x; }
void main() {
  vec3 eye = round_(cameraPosition), ray = normalize(round_(vPlace) - eye);
  vec3 near = eye - ray * dot(eye, ray);
  float gap = length(near) - 1.;
  if (gap < -.02) discard;
  float side = mix(smoothstep(-.75, .8, dot(normalize(near), uLight)), 1., uEven);
  float glow = (.2 * exp(-gap * 9.) + .7 * exp(-gap * 34.)) * (1. - smoothstep(.45, .68, gap));
  if (uGiant > 0.) {
    // What a giant has blown off hangs around it in veils.
    vec3 way = normalize(near);
    float veil = grains(way * 2.6 + uSeed + gap * 1.8 - uTime * .008), wisp = grains(way * 7. + uSeed + gap * 5. - uTime * .02);
    glow = mix(glow, (.5 * exp(-gap * 5.5) * smoothstep(.25, .75, veil) * (.5 + wisp) * 1.7 + .6 * exp(-gap * 22.)) * (1. - smoothstep(.4, .68, gap)), uGiant);
  }
  gl_FragColor = vec4(mix(uRim, uRim * vec3(1., .5, .32), uGiant) * glow * side * uHalo * uBright, uSolid);
  #include <colorspace_fragment>
}`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uLightObject; uniform float uBright, uSolid, uUnder;
varying vec3 vObject;
${NOISE}${RINGS}
void main() {
  float r = length(vObject.xz);
  float a = ringBand(r);
  if (a < .004) discard;
  float along = dot(vObject, uLightObject);
  float off = length(vObject - uLightObject * along);
  float shade = along < 0. ? smoothstep(.97, 1.03, off) : 1.;
  vec3 color = mix(vec3(.55, .42, .29), vec3(.95, .82, .62), smoothstep(.1, .9, a));
  gl_FragColor = vec4(color * uBright * (.05 + .95 * shade) * (1. - .7 * uUnder), a * uSolid);
  #include <colorspace_fragment>
}`;

export const STARS_VERTEX = /* glsl */ `
attribute float aMagnitude; attribute vec3 aColor;
uniform float uDistance, uLimit, uPixel, uGain, uNear;
varying vec3 vColor; varying float vSize;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.);
  float parsecs = length(view.xyz) * uDistance;
  float magnitude = aMagnitude + 5. * log(max(parsecs, 1e-6) / 10.) / log(10.);
  float flux = pow(10., -.4 * (magnitude - uLimit));
  // What surrounds the point we look at stands out from the sky behind it.
  flux *= 1. + uNear * (1. - smoothstep(1.2, 3., parsecs / uDistance));
  float size = clamp(1.55 * pow(flux, .34), 1.5, 30.);
  vSize = size;
  vColor = aColor * min(1., .5 * pow(flux, .45)) * uGain;
  gl_PointSize = size * uPixel;
  gl_Position = projectionMatrix * view;
  gl_Position.z = 0.;
  if (parsecs < .004 || flux < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;

export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vColor; varying float vSize;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  if (r > 1.) discard;
  float core = smoothstep(3.2 / vSize, .6 / vSize, r);
  float glow = pow(1. - r, 3.) * .75;
  gl_FragColor = vec4(mix(vColor, vec3(max(vColor.r, max(vColor.g, vColor.b))), core * smoothstep(4., 12., vSize) * .8) * (core + glow), 1.);
}`;

export const ORBIT_VERTEX = /* glsl */ `
attribute float aBehind; varying float vBehind;
void main() { vBehind = aBehind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = 0.; }`;
export const ORBIT_FRAGMENT = /* glsl */ `
uniform vec3 uColor; uniform float uGain, uShift, uWhirl; varying float vBehind;
// A planet too fast to follow leaves an even ring.
void main() { gl_FragColor = vec4(uColor * uGain * mix(.1 + .9 * pow(1. - fract(vBehind - uShift), 3.2), .3, uWhirl), 1.); }`;

/** A line about two pixels wide: bright where the probe has been, faint where it will go. */
export const TRACE_VERTEX = /* glsl */ `
attribute vec3 aOther; attribute float aSide, aDay; uniform float uHeight; varying float vDay;
void main() {
  mat4 all = projectionMatrix * modelViewMatrix;
  vec4 a = all * vec4(position, 1.), b = all * vec4(aOther, 1.);
  float wide = projectionMatrix[1][1] / projectionMatrix[0][0];
  vec2 way = (b.xy / b.w - a.xy / a.w) * vec2(wide, 1.);
  way /= max(length(way), 1e-9);
  a.xy += vec2(-way.y / wide, way.x) * aSide * 2.2 / uHeight * a.w;
  vDay = aDay;
  gl_Position = a; gl_Position.z = 0.;
}`;
/** The same line, which as long as it is held hangs on the Earth of today instead of the places where the Earth was: so it takes over from the
 *  launch, and then unrolls along the Earth's way. `aHome` and `aHomeOther` are places of the Earth and the day. */
export const HELD_VERTEX = TRACE_VERTEX.replace('uniform float uHeight;', 'attribute vec4 aHome, aHomeOther; uniform vec3 uHome; uniform float uHold, uDay, uHeight; vec3 held(vec3 at, vec4 home) { return home.w < uDay ? at + (uHome - home.xyz) * uHold : at; }')
  .replace('vec4(position, 1.)', 'vec4(held(position, aHome), 1.)').replace('vec4(aOther, 1.)', 'vec4(held(aOther, aHomeOther), 1.)');
/** The same line close to a planet, which hides what lies behind it. */
export const BEND_VERTEX = TRACE_VERTEX.replace('varying float vDay;', 'varying float vDay; varying vec3 vAt;').replace('vDay = aDay;', 'vDay = aDay; vAt = position;');
export const BEND_FRAGMENT = /* glsl */ `
uniform vec3 uColor, uEye, uProbe; uniform float uGain, uNow, uRadius, uDashed, uSoon, uWords; varying float vDay; varying vec3 vAt;
void main() {
  vec3 way = vAt - uEye; float far = length(way); way /= far;
  float along = clamp(-dot(uEye, way), 0., far);
  float seen = smoothstep(.985, 1.01, length(uEye + way * along) / uRadius);
  // The hull itself stays free of its line.
  seen *= smoothstep(.75, 1.2, distance(gl_FragCoord.xy, uProbe.xy) / uProbe.z);
  float light = uDashed > 0. ? step(.45, fract(vDay * 22.)) * .34 * smoothstep(-1., -.6, vDay) * (1. - smoothstep(.55, .7, vDay)) : uNow > vDay ? 1. : .22 * (1. - smoothstep(uSoon, uSoon * 2., vDay));
  // It steps back behind the words.
  light *= mix(.2, 1., smoothstep(uWords * .7, uWords * 1.1, gl_FragCoord.x));
  gl_FragColor = vec4(uColor * light * uGain * seen, 1.);
}`;
/** Gas from an engine: bright in the middle and at its mouth, thinner the farther it gets. */
export const PLUME_VERTEX = /* glsl */ `
varying vec3 vOut, vEye; varying float vFar;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.);
  vFar = uv.y; vOut = normalMatrix * normal; vEye = -at.xyz;
  gl_Position = projectionMatrix * at;
}`;
export const PLUME_FRAGMENT = /* glsl */ `
uniform vec3 uColor; uniform float uThrust, uTime; varying vec3 vOut, vEye; varying float vFar;
void main() {
  float core = pow(abs(dot(normalize(vOut), normalize(vEye))), 2.2);
  float flicker = .93 + .07 * sin(uTime * 47. + vFar * 9.) * sin(uTime * 31.);
  float light = core * pow(1. - vFar, 1.7) * uThrust * flicker;
  gl_FragColor = vec4(mix(uColor, vec3(1.), exp(-vFar * 9.)) * light * 1.6, 1.);
}`;
export const TRACE_FRAGMENT = /* glsl */ `
uniform vec3 uColor, uOutside; uniform float uGain, uDay, uEdge, uStay; varying float vDay;
void main() {
  // Where a way goes round and round, the older turns fade.
  float lasting = uStay > 0. ? mix(.07, 1., exp(-max(uDay - vDay, 0.) / uStay)) : 1.;
  gl_FragColor = vec4(mix(uColor, uOutside, step(uEdge, vDay)) * uGain * (uDay > vDay ? lasting : uStay > 0. ? .04 : .2), 1.);
}`;

/** A bubble that shows where it is seen at a flat angle. Circles around its axis, dimmer on the far side, make a ball of it. */
export const SHELL_VERTEX = /* glsl */ `
attribute float aKnown; varying float vKnown; varying vec3 vOut, vEye, vWay;
void main() {
  vKnown = aKnown; vWay = normalize(position); vOut = normalMatrix * vWay;
  vec4 at = modelViewMatrix * vec4(position, 1.); vEye = at.xyz;
  gl_Position = projectionMatrix * at; gl_Position.z = 0.;
}`;
export const SHELL_FRAGMENT = /* glsl */ `
uniform float uGain; varying float vKnown; varying vec3 vOut, vEye, vWay;
float line(float turns) { return 1. - smoothstep(0., 1.4, abs(fract(turns - .5) - .5) / max(fwidth(turns), 1e-5)); }
void main() {
  float facing = -dot(normalize(vOut), normalize(vEye)), rim = 1. - abs(facing);
  float up = asin(clamp(vWay.y, -1., 1.)) / 3.14159265 * 6., round = atan(vWay.z, vWay.x) / 3.14159265 * 6.;
  // The two ends of a turn meet behind; there the step would look like a line of its own.
  float net = max(line(up), abs(round) > 5.98 ? 0. : line(round) * smoothstep(1., .9, abs(vWay.y)));
  gl_FragColor = vec4(vec3(.3, .52, 1.) * uGain * vKnown * (.035 + .55 * pow(rim, 5.) + net * (facing > 0. ? .17 : .05)), 1.);
}`;

export const DOT_VERTEX = /* glsl */ `
attribute vec3 aColor; attribute float aSize; uniform float uPixel; varying vec3 vColor; varying float vSize;
void main() { vColor = aColor; vSize = aSize; gl_PointSize = aSize * uPixel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = 0.; }`;
export const DOT_FRAGMENT = /* glsl */ `
uniform float uGain; varying vec3 vColor; varying float vSize;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float core = smoothstep(.34, .22, r);
  gl_FragColor = vec4((mix(vColor, vec3(1.), .35) * core + vColor * pow(max(1. - r, 0.), 3.) * .55) * uGain, 1.);
}`;

/** Galaxies too far away for a picture: soft discs, each tilted and turned in its own way. */
export const NEARBY_VERTEX = /* glsl */ `
attribute vec3 aColor; attribute float aSize; uniform float uPixel; varying vec3 vColor; varying vec3 vTilt;
void main() {
  float turn = fract(float(gl_VertexID) * .61803) * 6.2832;
  vTilt = vec3(cos(turn), sin(turn), 1. / mix(.3, 1., fract(float(gl_VertexID) * .7549)));
  vColor = aColor; gl_PointSize = aSize * uPixel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = 0.;
}`;
export const NEARBY_FRAGMENT = /* glsl */ `
uniform float uGain; varying vec3 vColor; varying vec3 vTilt;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  p = vec2(dot(p, vTilt.xy), dot(p, vec2(-vTilt.y, vTilt.x)) * vTilt.z);
  float r = dot(p, p);
  if (r >= 1.) discard;
  float edge = 1. - r;
  gl_FragColor = vec4((vColor * exp(-r * 5.) * .75 + mix(vColor, vec3(1.), .4) * exp(-r * 40.)) * edge * uGain, 1.);
}`;

/** Made-up stars and galaxies around one end of a flight (`Passing`); `uReach` is the logarithm of the camera's distance from it. */
export const PASSING_VERTEX = /* glsl */ `
attribute vec3 aColor; attribute vec2 aTraits;
uniform float uPixel, uTall, uReach, uScale, uGalaxies; varying vec3 vColor; varying vec3 vTilt;
const float RANGE = 7.;
void main() {
  float at = fract(aTraits.x - uReach / RANGE);
  vec4 view = modelViewMatrix * vec4(position * exp(RANGE * (at - .45)), 1.);
  float near = 1. / max(length(view.xyz) / uScale, .04);
  float turn = aTraits.x * 60.;
  vTilt = vec3(cos(turn), sin(turn), mix(1., 1. / mix(.35, 1., fract(aTraits.x * 37.)), uGalaxies));
  vColor = aColor * mix(.7 + .3 * aTraits.y, .8 + .2 * aTraits.y, uGalaxies) * smoothstep(mix(.02, .3, uGalaxies), mix(.4, .62, uGalaxies), at) * (1. - smoothstep(.85, 1., at)) * mix(1., clamp(near, .45, 1.6), .6);
  gl_PointSize = uPixel * uTall * mix(2.8 + 4.2 * aTraits.y, 8.5 + 24. * aTraits.y, uGalaxies) * clamp(pow(near, .5), .7, 2.4);
  gl_Position = projectionMatrix * view; gl_Position.z = 0.;
}`;
export const PASSING_FRAGMENT = /* glsl */ `
uniform float uGain; varying vec3 vColor; varying vec3 vTilt;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  p = vec2(dot(p, vTilt.xy), dot(p, vec2(-vTilt.y, vTilt.x)) * vTilt.z);
  float r = dot(p, p);
  if (r >= 1.) discard;
  gl_FragColor = vec4(vColor * (exp(-r * 4.) * .7 + exp(-r * 26.)) * (1. - r) * uGain, 1.);
}`;

export const GALAXY_VERTEX = /* glsl */ `
attribute vec3 aColor; attribute float aSize; uniform float uDistance, uHeight; varying vec3 vColor;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.);
  float px = aSize / uDistance * projectionMatrix[1][1] * uHeight * .5 / max(-view.z, 1e-4);
  gl_PointSize = clamp(px, 1.3, uHeight * .34);
  vColor = aColor * min(1., px / 1.3) * smoothstep(.02, .3, -view.z);
  gl_Position = projectionMatrix * view; gl_Position.z = 0.;
}`;
export const GALAXY_FRAGMENT = /* glsl */ `
uniform float uGain; uniform float uDust; varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = exp(-r * r * 4.) - .018;
  if (a <= 0.) discard;
  gl_FragColor = uDust > 0. ? vec4(0., 0., 0., vColor.r * a * uGain) : vec4(vColor * a * uGain, 1.);
}`;

export const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const PICTURE_FRAGMENT = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uTilt; uniform float uBright; varying vec2 vUv;
void main() {
  float r = length(vUv * 2. - 1.);
  if (r >= 1.) discard;
  // The soft light of a small copy of the picture stands for its depth.
  float high = sqrt(dot(textureLod(uMap, vUv, 5.).rgb, vec3(.33)));
  vec3 c = texture2D(uMap, vUv - uTilt.xy * (high - .35) * .07).rgb;
  c = pow(c, vec3(1. / 2.2));
  gl_FragColor = vec4(max(c - .045, 0.) * 1.05 * (1. - smoothstep(.5, 1., r)) * uBright, 1.);
}`;


/** The gas of a black hole's disc, by angle and distance; painted once. Red and green: threads, for two sets that take turns; blue and alpha: torn clouds, for the same two. */
export const STREAKS_FRAGMENT = /* glsl */ `
varying vec2 vUv;
${NOISE}
float threads(vec3 at) {
  // What crosses the threads bends them, so that they tear and join like smoke instead of running round like grooves.
  float torn = fbm(at * vec3(1.7, 1.7, .16) + 7.) - .5;
  float wide = fbm(at + vec3(0., 0., torn * 5.)), fine = fbm(vec3(at.xy * 2.2, at.z * 3.4 + torn * 16.) + 19.);
  return clamp(wide * .62 + fine * .42, 0., 1.);
}
void main() {
  float angle = vUv.x * 6.2831853;
  vec3 at = vec3(cos(angle) * 2.4, sin(angle) * 2.4, vUv.y * 44.), cloud = vec3(at.xy * 1.5, at.z * .24);
  gl_FragColor = vec4(threads(at), threads(at + vec3(0., 0., 90.)), fbm(cloud + 31.), fbm(cloud + 73.));
}`;

/**
 * Lengths are radii of the horizon. What makes one hole differ from another comes from `data/holes.json`.
 * First the bent ways of the light are followed, which only depend on where the viewer is; what they meet is kept in three pictures.
 * From those the flowing gas is then painted, quickly enough for every picture of the screen.
 * The Mac app draws the same in Metal, so nothing here but the view depends on three.js.
 */
const VIEW = /* glsl */ `
/** Where the disc begins and ends, its thickness as a share of the distance, and how much gas is in it. */
uniform vec4 uDisc;
uniform vec3 uToward; uniform float uReach, uRoll, uJet;
// Discs near the hole lie level with the view's own up, so that a drag opens and closes them evenly; the picture is rolled a little.
const vec3 AXIS = vec3(0., 1., 0.);
vec2 placeOn(vec2 uv) { return mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * (uv * 2. - 1.) * uReach; }`;

/**
 * What each ray meets. In `first` and `second`, for the two images of the disc, the plain one and the one that has gone round the hole: how far out, from
 * 0 at the inner edge to 1 at the rim; at which turn; how slantingly it goes through, below zero for the image that has gone round the hole; and by how much
 * its light is shifted. In `rest`: what shines behind everything, and how much of the beams is on the way.
 */
export const RAYS_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 first; layout(location = 1) out highp vec4 second; layout(location = 2) out highp vec4 rest;
uniform vec3 uSide, uUp; uniform float uShift; varying vec2 vUv;
/** From how far away it is seen: the nearer, the larger the near side of the disc. */
uniform float uAway;
/** A star beside it: the way to it, and half its width; and its colour. */
uniform vec4 uStar; uniform vec3 uStarlight;
${VIEW}
${NOISE}
const float FROM = 21.;
vec3 backdrop(vec3 d) {
  vec3 light = vec3(.055, .034, .02) * smoothstep(.35, .8, fbm(d * 3.));
  for (float i = 0.; i < 2.; i++) {
    vec3 q = d * (26. + 30. * i), cell = floor(q);
    vec3 at = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    float near = length(q - cell - .2 - .6 * at);
    light += step(.72, at.x) * (.2 + .8 * at.y * at.y) * exp(-near * near * 420.) * mix(vec3(1., .7, .45), vec3(.85, .92, 1.), at.z);
  }
  if (uDisc.w <= 0.) {
    // Nothing glows around it, so what it bends must be worth seeing: more stars, and the band of the Milky Way.
    float band = dot(d, normalize(vec3(.35, .8, -.48))), cloud = fbm(d * 7. + 3.), dust = smoothstep(.42, .72, fbm(d * 15. + 40.));
    light += (vec3(.42, .3, .2) * exp(-band * band * 34.) * cloud + vec3(.05, .07, .11) * cloud * cloud) * (1. - .75 * dust * exp(-band * band * 60.));
    vec3 q = d * 120., cell = floor(q), at = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    float near = length(q - cell - .2 - .6 * at);
    light += step(.45, at.x) * (.1 + .9 * at.y * at.y * at.y) * exp(-near * near * 60.) * mix(vec3(1., .75, .5), vec3(.8, .9, 1.), at.z) * (.5 + 2. * exp(-band * band * 34.));
  }
  if (uStar.w > 0.) {
    float off = acos(clamp(dot(d, uStar.xyz), -1., 1.)) / uStar.w, limb = sqrt(max(0., 1. - off * off)), out_ = max(0., off - 1.);
    float boils = off < 1. ? .84 + .32 * fbm(d * 46. / (uStar.w * 5.)) : 1.;
    // Its light falls off without an edge into the glow around it.
    light += uStarlight * mix(1.05 * exp(-out_ * 9.) + .16 * exp(-out_ * 1.6), (1.15 + .95 * limb) * boils, smoothstep(1.03, .95, off));
  }
  return light;
}
void main() {
  first = second = rest = vec4(0.);
  if (length(vUv * 2. - 1.) >= 1.) return;
  vec2 p = placeOn(vUv);
  vec3 beside = uSide * p.x + uUp * p.y, at = beside * (1. - FROM / uAway) + uToward * FROM, way = normalize(beside / uAway - uToward);
  vec3 spin = cross(at, way);
  float bend = 1.5 * dot(spin, spin), r = length(at), jet = 0.;
  // Low rays have already been through the plane of the disc where the drawing begins.
  float passes = dot(at, AXIS) * dot(uToward, AXIS) < 0. ? 1. : 0.;
  bool caught = false;
  for (int i = 0; i < 160; i++) {
    float go = clamp((r - .7) * .1, .03, 1.6), over = dot(at, AXIS);
    if (uJet > 0.) { float wide = .16 + .045 * abs(over); if (length(at - AXIS * over) < go + 3. * wide) go = min(go, wide * .7); }
    // The pull is taken in the middle of each step.
    vec3 half_ = at + way * go * .5;
    way -= half_ * (bend / pow(length(half_), 5.)) * go;
    vec3 to = half_ + way * go * .5;
    float next = length(to), under = dot(to, AXIS);
    if (over * under < 0.) {
      passes++;
      vec3 hit = mix(at, to, over / (over - under));
      float d = length(hit);
      // Light that goes round more often would only leave a hairline.
      if (uDisc.w > 0. && passes < 2.5 && d > uDisc.x && d < uDisc.y) {
        vec3 along = normalize(way);
        // The side that comes towards us is brighter.
        float speed = sqrt(.5 / (d - 1.)), shift = pow(sqrt(1. - speed * speed) / (1. + speed * dot(normalize(cross(AXIS, hit)), along)), uShift * 2.);
        vec4 met = vec4(log(d / uDisc.x) / log(uDisc.y / uDisc.x), atan(hit.z, hit.x) / 6.2831853, 1. / max(abs(dot(along, AXIS)), .035), shift);
        // Each image keeps its own place, or the edge between the two would show as a row of dots.
        if (passes < 1.5) first = met; else second = vec4(met.xy, -met.z, met.w);
      }
    }
    // Two thin beams along the axis, shot out from close to the hole.
    if (uJet > 0. && r < FROM) {
      float high = abs(dot(half_, AXIS)), off = length(half_ - AXIS * dot(half_, AXIS)), wide = .16 + .045 * high;
      jet += exp(-off * off / (wide * wide)) * smoothstep(1.1, 3.4, high) * exp(-high * .13) * go / (.3 + wide);
    }
    at = to; r = next;
    if (r < 1.02) { caught = true; break; }
    if (r > FROM + 1. && dot(at, way) > 0.) break;
  }
  // Close around the shadow the beams are seen in torn pieces.
  rest.a = jet * smoothstep(2.7, 4.4, length(p));
  // Below zero is the shadow.
  if (caught) rest.r = -1.;
  // Stars right behind the hole would be drawn out into stray hairlines, but a star beside it makes a ring of light.
  else rest.rgb = backdrop(normalize(way)) * smoothstep(uStar.w > 0. ? 2.62 : 3.2, uStar.w > 0. ? 3. : 5., length(p));
  // Light that has gone round the hole closely gathers in a thin ring at the edge of its shadow; it is painted with the gas.
}`;

/** The hole at this moment, from what its rays have met. */
export const HOLE_FRAGMENT = /* glsl */ `
uniform sampler2D uFirst, uSecond, uRest, uStreaks; uniform float uTime, uBright; varying vec2 vUv;
/** How fast it flows, how strongly it is streaked, and how bright it is. */
uniform vec3 uGas;
/** From its cool rim to its hot inner edge. */
uniform vec3 uCool, uWarm, uHot;
${VIEW}
${NOISE}
/** Threads and clouds that the disc winds up; two sets take turns, so that they never wind up for ever. The last is the size of what cannot be told apart. */
vec2 gasAt(float turn, float across, float r, float blur) {
  vec2 sum = vec2(0.);
  float level = log2(max(blur * 1024., 1.));
  for (float i = 0.; i < 2.; i++) {
    float phase = fract(uTime * uGas.x / 40. + i * .5), at = turn + (phase - .5) * 40. * .2546 * pow(r, -1.5);
    vec4 grain = textureLod(uStreaks, vec2(at + i * .37, across), level);
    sum += (1. - abs(phase * 2. - 1.)) * (i < .5 ? grain.rb : grain.ga);
  }
  return sum;
}
/** Light of one image of the disc, and how much of what is behind it still comes through. */
vec4 disc(vec4 met, float p) {
  if (met.z == 0.) return vec4(0., 0., 0., 1.);
  float INNER = uDisc.x, OUTER = uDisc.y, wide = log(OUTER / INNER), d = INNER * exp(met.x * wide), slant = abs(met.z), out_ = (d - INNER) / (OUTER - INNER);
  // A ray that comes in low passes through gas at many distances at once.
  float through = uDisc.z * sqrt(max(slant * slant - 1., 0.)) * .5 / wide, fine = min(fwidth(met.x), .05);
  vec2 grain = gasAt(met.y, met.x, d, max(through, fine));
  // Sets that lie over each other are paler than each alone; this gives them back what was dark and bright.
  float thread = pow(smoothstep(.3, .74, grain.x), 1.5), cloud = smoothstep(.3, .66, grain.y);
  float full = mix(.55, mix(.05, 1.75, thread) * mix(.4, 1.3, cloud), clamp(uGas.y * smoothstep(-.3, .12, out_), 0., 1.25));
  float gas = smoothstep(0., .16 + 2. * fine, met.x) * pow(1. - smoothstep(0., 1., out_), 1.25) * uDisc.w;
  // Towards the rim it is torn into wisps.
  full *= mix(1., smoothstep(.2, .75, cloud * .7 + thread * .5), smoothstep(.3, .9, out_));
  // Seen from low down, the near half of the second image shrinks to a hairline with barbs at its ends, so it fades out.
  if (met.z < 0.) gas *= mix(1., smoothstep(.12, .5, abs(dot(uToward, AXIS))), smoothstep(-.9, -.4, p * sign(dot(uToward, AXIS))));
  // Where the whole disc is squeezed into a pixel or two, it would only be a row of dots.
  if (met.z < 0.) gas *= 1. - smoothstep(.05, .22, fwidth(met.x));
  float cover = 1. - exp(-gas * slant * (.8 + 6. * full)), seen = cover * (.05 + 1.15 * full) * pow(gas + 1e-5, .25);
  float heat = pow(INNER / d, .85) * met.w;
  vec3 glow = mix(uCool, uWarm, smoothstep(.16, .5, heat));
  glow = mix(glow, uHot, smoothstep(.42, .95, heat));
  return vec4(glow * seen * met.w * uGas.z * (.3 + 2. * heat * heat), 1. - cover);
}
void main() {
  float wide = length(vUv * 2. - 1.);
  if (wide >= 1.) discard;
  vec2 p = placeOn(vUv);
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec4 near = disc(texelFetch(uFirst, here, 0), p.y), far = disc(texelFetch(uSecond, here, 0), p.y), rest = texelFetch(uRest, here, 0);
  float ring = (length(p) - 2.62) / .03, clear = near.a * far.a;
  vec3 light = near.rgb + near.a * far.rgb + clear * max(rest.rgb, 0.);
  if (uDisc.w > 0.) light += clear * mix(uWarm, uHot, .6) * exp(-ring * ring) * .7 * min(1., uGas.z);
  if (uJet > 0.) {
    float high = abs(p.y), knots = .5 + 1.1 * smoothstep(.35, .75, noise(vec3(p.x * 2.4 / (.25 + .06 * high), high * .8 - uTime * .9 * uGas.x, sign(p.y) * 9.)));
    // Both beams are nearly as fast as light, so the one that comes towards us is the brighter one.
    float toUs = min(pow(1. - .9 * sign(p.y) * dot(uToward, AXIS), -2.5), 2.5);
    light += mix(near.a, 1., .35) * uJet * toUs * mix(vec3(.6, .75, 1.), vec3(1., .82, .66), smoothstep(1., 14., high)) * rest.a * knots * .2;
  }
  // Brighter than white is kept: the glow around it is made from that.
  gl_FragColor = vec4(min(light, 12.) * (1. - smoothstep(.62, 1., wide)) * uBright, (rest.r < 0. ? 1. : 1. - clear) * uBright);
}`;

/** Makes a small, soft copy: one step along `uStep`, in shares of the picture. */
export const SOFT_FRAGMENT = /* glsl */ `uniform sampler2D uBefore, uMap; uniform float uPart; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 p) { return mix(texture2D(uBefore, p).rgb, texture2D(uMap, p).rgb, uPart); }
void main() {
  vec3 sum = at(vUv) * .1964;
  sum += (at(vUv + uStep * 1.411) + at(vUv - uStep * 1.411)) * .2969 + (at(vUv + uStep * 3.294) + at(vUv - uStep * 3.294)) * .0945 + (at(vUv + uStep * 5.176) + at(vUv - uStep * 5.176)) * .0104;
  gl_FragColor = vec4(sum, 1.);
}`;

/** Lays a picture over the whole view. */
export const VEIL_VERTEX = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const VEIL_FRAGMENT = /* glsl */ `uniform sampler2D uBefore, uMap; uniform float uPart; varying vec2 vUv;
void main() { vec4 c = texture2D(uMap, vUv); gl_FragColor = uPart < 1. ? mix(texture2D(uBefore, vUv), c, uPart) : c; }`;
/** The hole over the whole view, with the light that spills over in a lens: close around what is bright, far around it, and in a flat streak. */
export const LENS_FRAGMENT = /* glsl */ `uniform sampler2D uBefore, uMap, uNear, uFar; uniform float uPart, uGlow; varying vec2 vUv;
void main() {
  vec3 light = mix(texture2D(uBefore, vUv).rgb, texture2D(uMap, vUv).rgb, uPart);
  light += uGlow * (texture2D(uNear, vUv).rgb * .16 + texture2D(uFar, vUv).rgb * .2);
  // Film: what is too bright turns white instead of a flat colour, and the dark stays dark.
  light *= .8;
  vec3 film = light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14);
  // Half of it keeps its colour up to the brightest, or all that is hot would be the same grey.
  float most = max(max(light.r, light.g), light.b) + 1e-4, lit = most * (2.51 * most + .03) / (most * (2.43 * most + .59) + .14);
  film = min(mix(film, light / most * lit, .55), 1.);
  // The shadow and the gas hide what is farther away.
  gl_FragColor = vec4(film, mix(texture2D(uBefore, vUv).a, texture2D(uMap, vUv).a, uPart));
}`;

/** A direction of the scene is turned from the ecliptic to the equator, where the picture was taken: 0h in the middle, eastwards to the left. */
export const HEAVENS_VERTEX = /* glsl */ `
uniform mat4 uUnproject; varying vec3 vWay;
void main() { vec4 p = uUnproject * vec4(position.xy, .5, 1.); vWay = p.xyz / p.w; gl_Position = vec4(position.xy, 0., 1.); }`;
export const HEAVENS_FRAGMENT = /* glsl */ `
uniform sampler2D uMap; uniform float uGain; varying vec3 vWay;
void main() {
  const float C = .917482, S = .397777, PI = 3.14159265;
  vec3 w = normalize(vWay), q = vec3(w.x, -w.z * C - w.y * S, w.y * C - w.z * S);
  vec3 c = textureLod(uMap, vec2(fract(.5 - atan(q.y, q.x) / (2. * PI)), .5 + asin(clamp(q.z, -1., 1.)) / PI), 0.).rgb * uGain;
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
  // Dark gradients would show steps.
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * step(.0005, c.r + c.g);
}`;

/** Northern and southern lights, a hundred to three hundred kilometres up, around the magnetic poles on the night side. */
/** A sheet that stands on the south pole and turns with the viewer. In radii: across, and up from the ground. */
export const GEYSER_VERTEX = /* glsl */ `
uniform vec3 uEye; varying vec2 vAt; varying vec2 vAcross;
void main() {
  vAt = vec2(position.x * 1.7, uv.y * 1.9);
  vAcross = normalize(vec2(-uEye.z, uEye.x) + 1e-5);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vAcross.x * vAt.x, -.9 - vAt.y, vAcross.y * vAt.x, 1.);
}`;
/** Jets along four parallel cracks, and the mist they feed. */
export const GEYSER_FRAGMENT = /* glsl */ `
uniform vec3 uEye; uniform float uBright, uSolid, uTime; varying vec2 vAt; varying vec2 vAcross;
${GRAIN}
void main() {
  float up = vAt.y - .1 + .5 * vAt.x * vAt.x, sum = 0.;
  if (up < -.06) discard;
  float high = max(up, 0.);
  for (float i = 0.; i < 20.; i++) {
    // Each opening at a place of its own along one of the cracks; seen from elsewhere they stand in another order.
    vec2 at = vec2(mod(i, 4.) * .085 - .13, fract(i * .618 + .2) * .46 - .23);
    float from = dot(at, vAcross), lean = from * 1.1 + (fract(i * .37) - .5) * .28, wide = .006 + .05 * high;
    float off = (vAt.x - from - lean * high - .03 * high * (grain(vec3(high * 3. - uTime * .16, i * 7., 2.)) - .5)) / wide;
    float beat = .55 + .9 * grain(vec3(high * 5. - uTime * .5, i * 3.7, uTime * .05));
    sum += exp(-off * off) * beat * (.5 + fract(i * .53)) / (1. + high * 9.);
  }
  float side = vAt.x / (.2 + high * .62), mist = exp(-side * side) * (.7 + .6 * grain(vec3(vAt.x * 3., high * 3. - uTime * .12, 5.)));
  float light = (sum * .6 * exp(-high * 2.) + mist * .2 * exp(-high * 1.9)) * smoothstep(-.06, .02, up) * (1. - smoothstep(.35, 1.7, high)) * (1. - smoothstep(1.2, 1.7, abs(vAt.x)));
  // From above the pole the sheet would be seen edge on.
  float level = length(uEye.xz) / length(uEye);
  light *= smoothstep(.25, .8, level);
  // The more the pole turns to the viewer, the more of the ground lies behind the sheet: its foot must not end there in a line.
  light *= mix(1., smoothstep(0., .5, up), smoothstep(.97, .8, level));
  gl_FragColor = vec4(mix(vec3(.62, .8, 1.), vec3(1.), min(light, 1.)) * (1. - exp(-light * 1.5)) * uBright, uSolid);
  #include <colorspace_fragment>
}`;

export const AURORA_FRAGMENT = /* glsl */ `
uniform vec3 uLightObject, uEye; uniform float uBright, uSolid, uTime;
varying vec3 vObject;
${GRAIN}
const vec3 POLE = vec3(.0481, .9868, .1543);
void main() {
  vec3 ray = normalize(vObject - uEye);
  float b = dot(vObject, ray), size = dot(vObject, vObject), hit = b * b - size + 1.;
  float far = b < 0. && hit > 0. ? -b - sqrt(hit) : -2. * b;
  if (far <= 0.) discard;
  // Nothing near either pole on this ray.
  if (max(abs(dot(normalize(vObject), POLE)), abs(dot(normalize(vObject + ray * far), POLE))) < .72) discard;
  vec3 sum = vec3(0.);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (float i = 0.; i < 18.; i++) {
    vec3 p = vObject + ray * far * (i + jitter) / 18.;
    float r = length(p), high = (r - 1.012) / .03;
    if (high < 0. || high > 1.) continue;
    vec3 n = p / r, pole = normalize(POLE * sign(n.y) - uLightObject * .07);
    float night = 1. - smoothstep(-.1, .34, dot(n, uLightObject));
    vec3 flat_ = normalize(n - pole * dot(n, pole));
    float wave = grains(flat_ * 2.3 + vec3(0., uTime * .02, sign(n.y) * 9.)), angle = acos(clamp(dot(n, pole), -1., 1.)) - .36 - (wave - .48) * .3;
    float curtain = exp(-angle * angle / .00045) + .55 * exp(-pow(angle + .055 + .04 * wave, 2.) / .0003) + .04 * exp(-angle * angle / .006);
    float rays = .35 + 1.3 * smoothstep(.3, .75, grain(flat_ * 60. + vec3(uTime * .25, wave * 9., 0.)));
    vec3 color = mix(vec3(.015, 1., .2), vec3(.6, .03, .1), smoothstep(.3, .95, high));
    sum += color * night * curtain * rays * smoothstep(0., .1, high) * exp(-high * 2.6);
  }
  // Seen along the curtain it is brighter, but stays green.
  // From above it is a thin veil, through which the ground shows; only edge on does it burn.
  float above = abs(dot(ray, normalize(vObject + ray * far * .5)));
  sum *= pow(far, .6) * mix(11., 1.1, smoothstep(.1, .6, above));
  float most = max(max(sum.r, sum.g), max(sum.b, 1e-4));
  gl_FragColor = vec4(sum / most * (1. - exp(-most)) * .5 * uBright, uSolid);
  #include <colorspace_fragment>
}`;

export const COPY_FRAGMENT = /* glsl */ `
uniform sampler2D uMap; varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  gl_FragColor = c;
}`;

export const PULSAR_VERTEX = /* glsl */ `
varying vec3 vPlace;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPlace = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

/** The star has radius 1 and turns around y; `uMagnet` points to a pole of its field. */
export const PULSAR_FRAGMENT = /* glsl */ `
uniform vec3 uMagnet; uniform float uTime, uBright, uOpen; varying vec3 vPlace;
${GRAIN}
const float PI = 3.14159265;
/** The wind that streams away in the plane that it turns in: its field changes sides twice a turn, which winds it into a spiral. */
vec3 wind(vec3 at) {
  float r = length(at.xz);
  if (r < 9. || r > 46.) return vec3(0.);
  float turn = atan(at.z, at.x) - uTime * 2. * PI / 5., arm = .5 + .5 * cos(2. * turn + r * .8), rough = grains(vec3(at.x / r * 4., r * .32 - uTime * .9, at.z / r * 4.));
  float crest = pow(arm, 5.) * (.35 + 1.3 * rough) + .10 * rough;
  return mix(vec3(.35, .62, 1.), vec3(.30, .28, .95), smoothstep(10., 40., r)) * crest * smoothstep(9., 13., r) * (1. - smoothstep(22., 45., r)) * 1.5;
}
/** The remains of the star that exploded, seen from inside: threads of glowing gas in front of a blue haze. */
vec3 nebula(vec3 way) {
  vec3 p = way * 2.4;
  float bend = grains(p * .9 + 4.), a = grains(p * 1.6 + bend * 2.2), b = grains(p * 3.1 - bend * 1.7 + 9.);
  float threads = pow(1. - abs(2. * a - .98), 9.) + .6 * pow(1. - abs(2. * b - .98), 12.), haze = grains(p * .7 + 17.);
  vec3 gas = mix(vec3(1., .34, .12), vec3(.25, .85, .55), smoothstep(.4, .62, grains(p * 1.1 + 31.)));
  return gas * threads * (.2 + haze) * .42 + vec3(.10, .17, .36) * haze * haze * .5;
}
void main() {
  vec3 eye = cameraPosition, ray = normalize(vPlace - eye);
  float middle = -dot(eye, ray);
  vec3 near = eye + ray * middle;
  float miss = length(near);
  float inside = 1. - miss * miss, hit = 1e9, solid = 0.;
  vec3 color = vec3(0.);
  if (inside > 0.) {
    hit = middle - sqrt(inside);
    vec3 at = eye + ray * hit;
    // Its gravity bends light so much that some of its far side can be seen: the picture of the ball is of more than half of it.
    vec3 n = normalize(at - normalize(eye) * .34);
    float facing = max(dot(at, -ray), 0.), pole = max(dot(n, uMagnet), dot(n, -uMagnet)), skin = grains(n * 2.6 + uTime * .04);
    float cap = smoothstep(.86, .985, pole);
    color = mix(vec3(.10, .24, .85), vec3(.55, .76, 1.), smoothstep(.3, .75, skin)) * (.45 + .55 * facing) * (.55 + .8 * skin);
    color = mix(color, vec3(3.4, 3.2, 3.8), cap) + vec3(.3, .48, 1.) * pow(1. - facing, 2.) * .9;
    // Its edge is soft by a pixel.
    solid = clamp((1. - miss) / max(fwidth(miss), 1e-5) + .5, 0., 1.);
    color *= solid;
  }
  vec3 glow = vec3(.45, .65, 1.) * mix(1., .25, solid) * (1.3 * exp(-max(miss - 1., 0.) * 1.7) + .34 * exp(-max(miss - 1., 0.) * .3));
  // The field, and the beams along its axis, are added up along the ray.
  vec3 side = normalize(cross(uMagnet, vec3(.31, .11, .94))), other = cross(uMagnet, side);
  float span = sqrt(max(24. * 24. - miss * miss, 0.));
  if (span > 0. && uOpen > .05) {
    const int STEPS = 40;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec3 lines = vec3(0.), beams = vec3(0.);
    for (int i = 0; i < STEPS; i++) {
      // Closer together where the ray passes the star, as the lines are finest there.
      float x = (float(i) + jitter) / float(STEPS) * 2. - 1., far = middle + span * x * pow(abs(x), .7), step = span * 3.4 * pow(abs(x), .7) / float(STEPS);
      if (far < .1 || far > hit) continue;
      vec3 p = eye + ray * far;
      float r = length(p), up = dot(p, uMagnet) / r, across = sqrt(max(1. - up * up, 1e-5));
      if (r < 1.) continue;
      // Every line of a dipole keeps the same r / sin², which tells the shells apart.
      float shell = r / (across * across), turn = atan(dot(p, side), dot(p, other)), order = log2(shell / 2.6) * 1.55, level = floor(order + .5), off = (order - level) / 1.55 * .69 * shell * across * across;
      float count = 7., lane = (fract(turn / (2. * PI) * count + level * .37) - .5) / count * 2. * PI * r * across;
      if (level >= 0. && level < 5.) {
        float wide = .15 + .03 * r, flow = .55 + .45 * sin(9. * up + uTime * 2.2 + level * 2.);
        lines += step * mix(vec3(.45, .75, 1.), vec3(.55, .35, 1.), level / 4.) * exp(-(lane * lane + off * off * .5) / (wide * wide)) * flow * (1.3 / (1. + r * .22));
      }
      float edge = across / (.085 + .05 / r), core = exp(-edge * edge);
      if (core > .004) beams += step * mix(vec3(.55, .75, 1.), vec3(.85, .92, 1.), core) * core * (.5 + 1.1 * grain(vec3(dot(p, side), dot(p, other), abs(up) * r - uTime * 7.8) * .9 + sign(up) * 5.)) * (1. - smoothstep(12., 24., r)) / (.35 + r * .16);
    }
    glow += (lines * .75 + beams * 1.7) * uOpen;
  }
  // The plane of the wind, and the jets above and below it.
  float to = -eye.y / ray.y;
  if (to > 0. && to < hit) glow += wind(eye + ray * to) * min(1., .22 / max(abs(ray.y), .05)) * uOpen;
  float high = near.y, slim = length(near.xz - ray.xz * dot(near.xz, ray.xz) / max(dot(ray.xz, ray.xz), 1e-4));
  glow += vec3(.42, .5, 1.) * exp(-pow(slim / (.5 + abs(high) * .06), 2.)) * smoothstep(2., 7., abs(high)) * (1. - smoothstep(16., 40., abs(high))) * (.3 + grain(vec3(near.xz * .7, high * .35 - sign(high) * uTime * 2.4))) * .5 * uOpen;
  if (hit > 1e8) glow += nebula(ray);
  color += glow;
  // What is too bright turns white, as in a camera.
  float most = max(color.r, max(color.g, color.b));
  color = mix(color, vec3(most), .5 * smoothstep(.8, 3., most)) / (1. + .55 * most) * 1.25;
  gl_FragColor = vec4(color * uBright, solid * uBright);
}`;

/**
 * What the Sun drives out of a comet: haze around it, jets from its sunlit ground, and the dust that streams away from the Sun.
 * Half its length is 1. `uX`, `uY` and `uZ` are the directions of its own axes; the nucleus itself is drawn over this.
 */
export const COMA_FRAGMENT = /* glsl */ `
uniform vec3 uSun, uX, uY, uZ; uniform float uTime, uBright, uOpen; varying vec3 vPlace;
${GRAIN}
/**
 * Gas from one place on the ground: it leaves in a narrow beam, spreads, and is torn on its way. Added up across the beam at once, where
 * the ray passes its middle; eye and ray in the comet's own directions.
 */
float jet(vec3 eye, vec3 ray, vec3 from, vec3 way, float power, float slim) {
  // Only ground on which the Sun shines gives off gas.
  float lit = smoothstep(-.1, .45, dot(uX * way.x + uY * way.y + uZ * way.z, uSun));
  if (lit <= 0.) return 0.;
  vec3 to = eye - from;
  float along = dot(ray, way), across = max(1. - along * along, .02), far = (along * dot(to, way) - dot(to, ray)) / across;
  vec3 q = to + ray * max(far, 0.);
  float high = dot(q, way);
  if (high < -.1 || high > 11.) return 0.;
  vec3 side = q - way * high;
  float wide = .03 + slim * max(high, 0.), off = length(side) / wide;
  if (off > 3.) return 0.;
  // Threads that run along the beam, and clouds that rise in it.
  vec3 at = from * 40. + side / wide * 1.3;
  float torn = grain(at + way * (high * 1.4 - uTime * .22)) * .5 + grain(at * 2.6 + way * (high * 2.6 - uTime * .5)) * .3 + grain(at * 6. + way * (high * 6. - uTime * 1.1)) * .2;
  return power * lit * exp(-off * off) * (.12 + 2.1 * torn * torn) * smoothstep(-.1, .06, high) * (1. - smoothstep(6., 11., high)) * wide * 1.77 / sqrt(across) / (.08 + high * high * .8 + high * .4);
}
/** How much sunlight is left behind one half of the nucleus. */
float shade(vec3 p, vec3 middle, float wide) {
  vec3 to = uX * middle.x + uY * middle.y + uZ * middle.z - p;
  float along = dot(to, uSun);
  return along < 0. ? 1. : smoothstep(wide * .8, wide * 1.25, length(to - uSun * along));
}
void main() {
  vec3 eye = cameraPosition, ray = normalize(vPlace - eye);
  float middle = -dot(eye, ray);
  vec3 near = eye + ray * middle;
  float miss = max(length(near), .32);
  // Thinner with the square of the way: seen through all of it, that leaves the way alone.
  float toSun = dot(ray, uSun), ahead = dot(near, uSun) / miss;
  float haze = .040 / miss * (1. + .45 * ahead) * exp(-miss * .10);
  float dust = 0., gas = 0.;
  vec3 o = vec3(dot(eye, uX), dot(eye, uY), dot(eye, uZ)), d = vec3(dot(ray, uX), dot(ray, uY), dot(ray, uZ));
  dust += jet(o, d, vec3(-.21, .42, 0.), vec3(.28, .94, .18), 1., .085) + jet(o, d, vec3(-.17, .32, .13), vec3(.05, .90, .43), .8, .07) + jet(o, d, vec3(-.25, .58, -.13), vec3(-.05, .99, -.12), .7, .06)
    + jet(o, d, vec3(-.14, .13, .27), vec3(.22, .62, .75), .8, .09) + jet(o, d, vec3(-.65, .52, .04), vec3(-.30, .95, .10), .5, .05) + jet(o, d, vec3(.42, .46, -.15), vec3(.28, .92, -.27), .55, .07)
    + jet(o, d, vec3(.27, .20, .31), vec3(-.12, .93, .35), .6, .045) + jet(o, d, vec3(.88, .08, .12), vec3(.93, .33, .13), .5, .10) + jet(o, d, vec3(-.83, .11, .08), vec3(-.90, .38, -.2), .5, .09)
    + jet(o, d, vec3(.31, .15, .57), vec3(.1, .45, .88), .6, .08);
  const int STEPS = 22;
  const float REACH = 13.;
  float span = sqrt(max(REACH * REACH - miss * miss, 0.)), jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  if (span > 0.) for (int i = 0; i < STEPS; i++) {
    // Closer together where the ray passes the nucleus.
    float x = (float(i) + jitter) / float(STEPS) * 2. - 1., far = middle + span * x * abs(x), step = span * 4. * abs(x) / float(STEPS) + .01;
    if (far < .05) continue;
    vec3 p = eye + ray * far;
    float down = -dot(p, uSun), off = length(p + uSun * down), light = shade(p, vec3(-.62, .03, .02), .5) * shade(p, vec3(.48, -.03, -.04), .6);
    // The pressure of sunlight turns all of it round and carries it off.
    float wide = .9 + .30 * max(down, 0.), stream = smoothstep(-.6, 2.5, down) * exp(-off * off / (wide * wide)) / (wide * wide);
    // It thins out towards the end of what is added up, so that no edge shows.
    float thin = 1. - smoothstep(.45, 1., length(p) / REACH);
    stream *= thin;
    if (stream > .002) stream *= .35 + 1.5 * grain(vec3(dot(p, uY), dot(p, uZ), dot(p, uX)) * 1.5 + uSun * (down * -1.2 + uTime * .10));
    dust += step * light * (stream * .06 + .012 / (1. + dot(p, p)));
    gas += step * exp(-off * off / .5) * smoothstep(.4, 4., down) * thin * .02;
  }
  // Dust shines brightest for whoever looks towards the Sun through it.
  float against = 1. + 2.2 * pow(max(toSun, 0.), 6.);
  vec3 color = (vec3(1., .90, .77) * (haze + dust) * against + vec3(.42, .64, 1.) * gas) * uOpen;
  color = 1. - exp(-color * 1.6);
  gl_FragColor = vec4(color * uBright, 0.);
  #include <colorspace_fragment>
}`;
