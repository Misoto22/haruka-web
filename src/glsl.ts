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
/** Grain finer than a pixel would only shimmer and cost time; its mean stands for it. */
float grainsTo(vec3 p, float pixel) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { if (pixel > .9) return s + a - .015625; s += a * grain(p); p = p * 2.07 + 11.3; pixel *= 2.07; a *= .5; }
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

export const GLOBE_VERTEX = /* glsl */ `
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPlace; varying vec3 vObject;
void main() {
  vUv = uv; vObject = position;
  vec4 w = modelMatrix * vec4(position, 1.);
  vPlace = w.xyz; vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const PLANET_FRAGMENT = /* glsl */ `
uniform sampler2D uNightMap, uRelief; uniform float uLit, uRough; uniform sampler2D uMap; uniform vec3 uLight, uLightObject, uRim; uniform float uBright, uGrain, uRinged, uTone;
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
    vec2 lean = vec2(texture2D(uRelief, vec2(vUv.x, .5 + .5 * vUv.y)).r, texture2D(uRelief, vec2(vUv.x, .5 * vUv.y)).r) * 2. - 1.;
    float pixel = length(fwidth(up));
    lean += .22 * (vec2(grainsTo(up * 900., pixel * 900.), grainsTo(up * 900. + 7., pixel * 900.)) - .48);
    l = dot(normalize(up - (east * lean.x + north * lean.y) * 1.6), uLightObject);
  }
  float day = smoothstep(-.32, .95, l);
  if (uRinged > 0.) {
    float t = -vObject.y / uLightObject.y;
    if (t > 0.) day *= 1. - .75 * ringBand(length((vObject + uLightObject * t).xz));
  }
  float edge = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 color = base * (.012 + 1.25 * day * day) + mix(uRim, vec3(1.), .25) * edge * day * .75;
  if (uLit > 0.) {
    float night = 1. - smoothstep(-.22, .16, l), lamps = texture2D(uNightMap, vUv).r;
    color += night * (base * vec3(.035, .05, .085) + (vec3(1., .62, .27) * lamps + vec3(1., .85, .6) * lamps * lamps) * 1.5 * (.4 + .6 * max(dot(n, v), 0.)) + uRim * edge * .1);
  }
  gl_FragColor = vec4(color * uBright, 1.);
  #include <colorspace_fragment>
}`;

export const STAR_FRAGMENT = /* glsl */ `
uniform vec3 uRim; uniform float uBright, uTime;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPlace; varying vec3 vObject;
${GRAIN}
void main() {
  float facing = max(dot(normalize(vNormalW), normalize(cameraPosition - vPlace)), 0.);
  vec3 drift = vec3(0., uTime * .012, uTime * .02);
  float swirl = grains(vObject * 3.2 + drift);
  float cells = grains(vObject * 17. + swirl * 3.5 - drift * 4.);
  float fine = grains(vObject * 70. + cells * 2. + drift * 9.);
  float heat = .30 + .75 * cells + .35 * fine + .5 * smoothstep(.52, .75, swirl);
  heat *= mix(.62, 1., pow(facing, .55));
  vec3 color = uRim * heat * heat * 1.25 + mix(uRim, vec3(1.), .55) * pow(max(heat - .72, 0.), 1.6) * 1.7;
  color += uRim * pow(1. - facing, 3.) * .8;
  color /= max(1., max(color.r, max(color.g, color.b)) * .92);
  gl_FragColor = vec4(color * uBright, 1.);
  #include <colorspace_fragment>
}`;

/** Light around a globe, from how close each view ray passes to its edge. */
export const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uRim, uLight; uniform float uBright, uHalo, uEven;
varying vec3 vPlace;
void main() {
  vec3 ray = normalize(vPlace - cameraPosition);
  vec3 near = cameraPosition - ray * dot(cameraPosition, ray);
  float gap = length(near) - 1.;
  if (gap < -.02) discard;
  float side = mix(smoothstep(-.75, .8, dot(normalize(near), uLight)), 1., uEven);
  float glow = (.2 * exp(-gap * 9.) + .7 * exp(-gap * 34.)) * (1. - smoothstep(.45, .68, gap));
  gl_FragColor = vec4(uRim * glow * side * uHalo * uBright, 1.);
  #include <colorspace_fragment>
}`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uLightObject; uniform float uBright;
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
  gl_FragColor = vec4(color * uBright * (.05 + .95 * shade), a);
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
uniform vec3 uColor, uEye, uProbe; uniform float uGain, uNow, uRadius, uDashed; varying float vDay; varying vec3 vAt;
void main() {
  vec3 way = vAt - uEye; float far = length(way); way /= far;
  float along = clamp(-dot(uEye, way), 0., far);
  float seen = smoothstep(.985, 1.01, length(uEye + way * along) / uRadius);
  // The hull itself stays free of its line.
  seen *= smoothstep(.75, 1.2, distance(gl_FragCoord.xy, uProbe.xy) / uProbe.z);
  float light = uDashed > 0. ? step(.45, fract(vDay * 22.)) * .34 * smoothstep(-1., -.6, vDay) * (1. - smoothstep(.55, .7, vDay)) : uNow > vDay ? 1. : .22;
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

/** Lengths are radii of the horizon. */
export const HOLE_FRAGMENT = /* glsl */ `
uniform sampler2D uStreaks; uniform vec3 uSide, uUp, uToward; uniform float uReach, uTime, uBright; varying vec2 vUv;
${NOISE}
// Discs near the hole lie level with the view's own up, so that a drag opens and closes them evenly; the picture is rolled a little.
const vec3 AXIS = vec3(0., 1., 0.);
const float INNER = 3., OUTER = 10., THICK = .022, ROLL = -.2;
/** Streaks that the disc winds up; two sets take turns, so that they never wind up for ever. */
float streaks(vec3 at, float r) {
  float angle = atan(at.z, at.x) / 6.2831853, sum = 0.;
  for (float i = 0.; i < 2.; i++) {
    float phase = fract(uTime / 40. + i * .5), turn = angle - (phase - .5) * 40. * .2546 * pow(r, -1.5);
    vec2 grain = textureLod(uStreaks, vec2(turn, (r - INNER) / (OUTER - INNER)), 0.).rg;
    sum += (1. - abs(phase * 2. - 1.)) * (i < .5 ? grain.r : grain.g);
  }
  return sum;
}
vec3 backdrop(vec3 d) {
  vec3 light = vec3(.055, .034, .02) * smoothstep(.35, .8, fbm(d * 3.));
  for (float i = 0.; i < 2.; i++) {
    vec3 q = d * (26. + 30. * i), cell = floor(q);
    vec3 at = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    float near = length(q - cell - .2 - .6 * at);
    light += step(.72, at.x) * (.2 + .8 * at.y * at.y) * exp(-near * near * 420.) * mix(vec3(1., .7, .45), vec3(.85, .92, 1.), at.z);
  }
  return light;
}
vec3 trace(vec2 p) {
  vec3 at = uSide * p.x + uUp * p.y + uToward * 16., way = -uToward, light = vec3(0.);
  vec3 spin = cross(at, way);
  float bend = 1.5 * dot(spin, spin), clear = 1., r = length(at);
  // Low rays have already been through the plane of the disc where the drawing begins.
  float passes = dot(at, AXIS) * dot(uToward, AXIS) < 0. ? 1. : 0.;
  bool caught = false;
  for (int i = 0; i < 260; i++) {
    float go = clamp((r - .7) * .1, .03, 1.2), over = dot(at, AXIS);
    // Short steps inside the disc, or its streaks would break up into facets.
    if (r > INNER * .8 && r < OUTER * 1.15) go = min(go, THICK * r * max(.55, .6 * abs(over) / (THICK * r) - .6));
    way -= at * (bend / pow(r, 5.)) * go;
    vec3 to = at + way * go;
    float next = length(to), under = dot(to, AXIS), rise = under - over;
    if (over * under < 0.) passes++;
    vec3 hit = over * under < 0. ? mix(at, to, over / (over - under)) : (at + to) * .5;
    float d = length(hit);
    // Which image of the disc this step belongs to; on the way in, the one that is about to come.
    float order = passes + (over * under > 0. && abs(under) < abs(over) ? 1. : 0.);
    // The first two images of the disc; light that goes round more often would only leave a hairline.
    if (order < 2.5 && d > INNER && d < OUTER) {
      // The disc has a thickness, and the share of it that lies on this step is known exactly, however long the step.
      float high = THICK * d, h = over / high, k = under / high;
      float share = abs(rise) > .02 * high ? (tanh(clamp(k, -9., 9.)) - tanh(clamp(h, -9., 9.))) / (k - h) : 1. - pow(tanh(clamp(h, -9., 9.)), 2.);
      float depth = share * length(to - at) / (2. * high);
      if (depth > .004) {
        vec3 along = normalize(way);
        float gas = smoothstep(INNER, INNER + .9, d) * pow(1. - smoothstep(INNER, OUTER, d), 1.4), grain = 3. * pow(streaks(hit, d), 2.2);
        // Seen from low down, the near half of the second image shrinks to a hairline with barbs at its ends, so it fades out.
        if (order > 1.5) gas *= mix(1., smoothstep(.12, .5, abs(dot(uToward, AXIS))), smoothstep(-.9, -.4, p.y));
        float cover = 1. - exp(-gas * depth * (2. + 5. * grain)), seen = cover * (.12 + 1.25 * grain) * pow(gas + 1e-5, .3);
        // The side that comes towards us is brighter.
        float speed = sqrt(.5 / (d - 1.)), shift = sqrt(1. - speed * speed) / (1. + speed * dot(normalize(cross(AXIS, hit)), along));
        float heat = pow(INNER / d, 1.25) * mix(1., shift, .6);
        vec3 glow = mix(vec3(.8, .16, .025), vec3(1., .46, .13), smoothstep(.2, .6, heat));
        glow = mix(glow, vec3(1., .84, .64), smoothstep(.55, 1.15, heat));
        light += clear * glow * seen * pow(shift, 1.3) * (.25 + 1.9 * heat * heat);
        clear *= 1. - cover;
      }
    }
    at = to; r = next;
    if (passes > 1.5 && abs(under) > 4. * THICK * next) passes = 3.;
    if (r < 1.02) { caught = true; break; }
    if (clear < .02 || (r > 17. && dot(at, way) > 0.)) break;
  }
  // Stars right behind the hole would be drawn out into stray hairlines.
  if (!caught) light += clear * backdrop(normalize(way)) * smoothstep(3.2, 5., length(p));
  return 1. - exp(-light * 1.2);
}
void main() {
  vec2 plain = (vUv * 2. - 1.) * uReach;
  float wide = length(plain) / uReach;
  if (wide >= 1.) discard;
  vec2 p = mat2(cos(ROLL), sin(ROLL), -sin(ROLL), cos(ROLL)) * plain, dx = dFdx(p), dy = dFdy(p);
  vec3 light;
  // Around the shadow everything is squeezed into thin arcs, which take more than one ray for each pixel.
  if (abs(length(p) - 2.85) < .4) light = (trace(p + dx * .125 + dy * .375) + trace(p - dx * .375 + dy * .125) + trace(p + dx * .375 - dy * .125) + trace(p - dx * .125 - dy * .375)) * .25;
  else light = trace(p);
  gl_FragColor = vec4(light * (1. - smoothstep(.6, 1., wide)) * uBright, 1.);
}`;

/** The streaks of a black hole's disc, by angle and distance; painted once. */
export const STREAKS_FRAGMENT = /* glsl */ `
varying vec2 vUv;
${NOISE}
void main() {
  float angle = vUv.x * 6.2831853, r = 3. + vUv.y * 7.;
  vec3 at = vec3(cos(angle) * 1.6, sin(angle) * 1.6, r * 6.5) * 1.3;
  gl_FragColor = vec4(fbm(at), fbm(at + vec3(0., 0., 40.)), 0., 1.);
}`;
/** Lays a picture over the whole view. */
export const VEIL_VERTEX = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const VEIL_FRAGMENT = /* glsl */ `uniform sampler2D uBefore, uMap; uniform float uPart; varying vec2 vUv;
void main() { vec4 c = texture2D(uMap, vUv); gl_FragColor = uPart < 1. ? mix(texture2D(uBefore, vUv), c, uPart) : c; }`;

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
export const AURORA_FRAGMENT = /* glsl */ `
uniform vec3 uLightObject, uEye; uniform float uBright, uTime;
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
    vec3 color = mix(vec3(.015, 1., .2), vec3(.3, .03, .5), smoothstep(.3, .95, high));
    sum += color * night * curtain * rays * smoothstep(0., .1, high) * exp(-high * 2.6);
  }
  // Seen along the curtain it is brighter, but stays green.
  // From above it is a thin veil, through which the ground shows; only edge on does it burn.
  float above = abs(dot(ray, normalize(vObject + ray * far * .5)));
  sum *= pow(far, .6) * mix(11., 1.1, smoothstep(.1, .6, above));
  float most = max(max(sum.r, sum.g), max(sum.b, 1e-4));
  gl_FragColor = vec4(sum / most * (1. - exp(-most)) * .5 * uBright, 1.);
  #include <colorspace_fragment>
}`;
