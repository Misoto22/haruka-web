/** Shaders of the launch. Lengths are kilometres in the frame of the pad: y is up there, and the middle of the Earth R below. */
const SPACE = /* glsl */ `
uniform vec3 uEye, uSun, uShip; uniform float uFade, uTime, uFlown, uFire, uNight; uniform vec2 uSize;
const float R = 6371., TOP = 6371. + 90.;
const vec3 FIRE = vec3(1., .5, .16);`;

const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float clouds(vec2 p) { return value(p) * .5 + value(p * 2.1 + 7.) * .27 + value(p * 4.3 + 3.) * .15 + value(p * 9.1) * .08; }`;

/** Light scattered by the air. The way of the sunlight through it is C. Schüler's approximation of the Chapman function. */
const AIR = /* glsl */ `
const vec3 BLUE = vec3(5.8, 13.5, 33.1) * 1e-3; const float HAZE = 4e-3;
float thick(float r, float high, float c) {
  float x = r / high, h = (r - R) / high, s = sqrt(x);
  if (c >= 0.) return high * s / (s * c + 1.) * exp(-h) * 1.2533;
  float low = sqrt(max(0., 1. - c * c)) * x, most = R / high;
  return high * 1.2533 * max(0., 2. * sqrt(low) * exp(min(most - low, 40.)) - s / (1. - s * c) * exp(-h));
}
vec3 sunAt(vec3 at) {
  float r = max(length(at), R + .001), c = dot(at, uSun) / r;
  return exp(-BLUE * thick(r, 8., c) - HAZE * 1.1 * thick(r, 1.2, c));
}
vec3 air(vec3 way, float far, float steps, out vec3 left) {
  vec3 from = uEye + vec3(0., R, 0.);
  float r = length(from), b = dot(from, way), d = b * b - (r - TOP) * (r + TOP);
  left = vec3(1.);
  if (d <= 0.) return vec3(0.);
  float a = max(0., -b - sqrt(d)), z = min(far, -b + sqrt(d));
  if (z <= a) return vec3(0.);
  float power = r < TOP ? 2. : 1., rayleigh = 0., mie = 0., mu = dot(way, uSun);
  vec3 sumR = vec3(0.), sumM = vec3(0.);
  for (float i = 0.; i < steps; i++) {
    float u = (i + .5) / steps, t = a + (z - a) * pow(u, power), dt = (z - a) * power * pow(u, power - 1.) / steps;
    vec3 at = from + way * t;
    float h = max(0., length(at) - R), dr = exp(-h / 8.) * dt, dm = exp(-h / 1.2) * dt;
    rayleigh += dr; mie += dm;
    vec3 light = sunAt(at) * exp(-BLUE * rayleigh - HAZE * 1.1 * mie);
    sumR += light * dr; sumM += light * dm;
  }
  left = exp(-BLUE * rayleigh - HAZE * 1.1 * mie);
  float g = .76, pm = .1194 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5));
  return 20. * (sumR * BLUE * .0597 * (1. + mu * mu) + sumM * HAZE * pm);
}
// From above the bright air the picture is taken with a smaller opening.
vec3 film(vec3 c) { return pow(1. - exp(-c * mix(1.25, .75, smoothstep(5., 150., length(uEye)))), vec3(1. / 2.2)); }`;

export const SKY_VERTEX = /* glsl */ `
uniform mat4 uUnproject; varying vec3 vWay;
void main() { vec4 p = uUnproject * vec4(position.xy, .5, 1.); vWay = p.xyz / p.w; gl_Position = vec4(position.xy, 0., 1.); }`;
export const SKY_FRAGMENT = /* glsl */ `${SPACE}${AIR}
varying vec3 vWay;
void main() {
  vec3 way = normalize(vWay), left, from = uEye + vec3(0., R, 0.);
  // Behind the ground nobody sees it.
  float b = dot(from, way), r = length(from);
  if (b < 0. && b * b > (r - R + 1.) * (r + R - 1.)) discard;
  vec3 c = air(way, 1e9, 16., left);
  // The Sun itself, and the veil that a bright sky draws over the stars.
  float off = 1. - dot(way, uSun);
  c += left * (vec3(1., .95, .88) * 60. * smoothstep(7e-5, 2e-5, off) + vec3(1., .82, .6) * 1e-4 / (off + 3e-5));
  c += vec3(.0016, .0022, .004) * (1. - left) * uNight;
  c = film(c);
  float veil = clamp(max(1. - dot(left, vec3(.333)) , 0.) * .5 * uNight + max(c.r, max(c.g, c.b)) * 1.6, 0., 1.);
  gl_FragColor = vec4(c, veil) * uFade;
}`;

export const GROUND_VERTEX = /* glsl */ `
uniform vec3 uEye; varying vec2 vUv; varying vec3 vAt;
void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position - uEye, 1.); }`;
export const GROUND_FRAGMENT = /* glsl */ `${SPACE}${NOISE}${AIR}
uniform sampler2D uMap; uniform float uRim, uTall, uNear; uniform vec4 uHole; varying vec2 vUv; varying vec3 vAt;
float coverOf(float edge) { return edge > 1. ? 0. : 1. - smoothstep(.8, .99, edge) * uNear; }
void main() {
  vec3 to = vAt - uEye, n = normalize(vAt + vec3(0., R, 0.)), way = normalize(to), left;
  // Only the side of the ball that faces the viewer.
  if (dot(n, way) > .002) discard;
  // Where the next picture lies on top, this one need not be drawn.
  vec2 inner = abs(vUv - uHole.xy) * uHole.zw, edge = abs(vUv * 2. - 1.);
  float over = uHole.z > 0. ? coverOf(max(inner.x, inner.y)) : 0.;
  if (over >= 1.) discard;
  float cover = uRim > 0. ? coverOf(max(edge.x, edge.y)) : 1.;
  if (cover <= 0.) discard;
  vec3 base = texture2D(uMap, vUv).rgb;
  float far = length(to);
  // The sheet is made of flat pieces; the air is measured down to the round Earth.
  if (uEye.y > 2.) {
    vec3 from = uEye + vec3(0., R, 0.);
    float b = dot(from, way), r = length(from), d = b * b - (r - R) * (r + R);
    far = d > 0. ? -b - sqrt(d) : -b;
  }
  float near = 1. - smoothstep(.05, .5, far);
  // Closer than the photograph can show, grain takes over.
  if (near > 0.) base *= 1. + near * .5 * (clouds(vAt.xz * 700.) - .5) + near * .3 * (value(vAt.xz * 4000.) - .5);
  float c = dot(n, uSun), here = length(vAt);
  vec3 light = sunAt(n * (R + .01)) * 6.4 * max(c, 0.) + vec3(.55, .8, 1.25) * smoothstep(-.1, .4, c) + vec3(.034, .046, .075);
  // The shadows of the rocket and of its tower.
  if (here < .4 && uSun.y > .02) {
    vec2 s = normalize(uSun.xz), p = vAt.xz - uShip.xz, q = vAt.xz - vec2(-.0115, -.003);
    float climb = uSun.y / length(uSun.xz), h = -dot(p, s) * climb, k = -dot(q, s) * climb, soft = .0004 + here * .004;
    float dark = (1. - smoothstep(.0022, .0022 + soft, abs(p.x * s.y - p.y * s.x))) * smoothstep(uShip.y - .003, uShip.y, h) * (1. - smoothstep(uShip.y + uTall - .004, uShip.y + uTall, h));
    float tower = .45 * (1. - smoothstep(.0027, .0027 + soft, abs(q.x * s.y - q.y * s.x))) * step(0., k) * (1. - smoothstep(uTall, uTall + .004, k));
    light *= 1. - .72 * max(dark, tower);
  }
  light += uNight * vec3(1., .86, .66) * .5 * exp(-here * here / .016);
  vec3 fire = uShip - vAt;
  light += FIRE * uFire * .02 / (dot(fire, fire) + .0016) * smoothstep(12., 0., uShip.y);
  // Water throws the Sun back.
  float water = smoothstep(.0, .05, base.b - base.r) * smoothstep(1., 60., uEye.y);
  vec3 shine = sunAt(n * (R + .01)) * water * 3. * pow(max(dot(reflect(way, n), uSun), 0.), 90.);
  vec3 veil = air(way, far, 8., left);
  // While the launch fades, two pictures on top of each other must not hide more than one.
  gl_FragColor = vec4(film((base * light + shine) * left + veil), 1.) * cover * uFade * (1. - over) / (1. - over * uFade);
}`;

export const PUFF_VERTEX = /* glsl */ `${SPACE}
attribute float aBorn; attribute vec3 aFrom; attribute vec4 aDrift; varying vec2 vUv; varying float vAge, vSeed, vShow, vGlow, vHigh;
void main() {
  float age = uFlown - aBorn;
  vUv = position.xy; vAge = age; vSeed = fract(aBorn * 91.7 + aFrom.x * 7e3 + aDrift.x * 3e3);
  float size = aDrift.w * (.35 + .8 * sqrt(max(age, 0.)));
  vec3 at = aFrom + aDrift.xyz * (1. - exp(-max(age, 0.) * .4)) / .4;
  at.y = max(at.y, size * .3 - .002);
  vec3 to = at - uEye;
  vHigh = at.y;
  float away = length(to);
  vec3 f = at - uShip;
  vGlow = uFire * .55 / (1. + dot(f, f) / .0009);
  // What drifts into the viewer's face thins out.
  // The fire shines through whatever smoke is between it and the viewer.
  vec2 ahead = normalize(uShip.xz - uEye.xz);
  float beside = f.x * ahead.y - f.z * ahead.x, column = beside * beside / (.00011 + size * size * .3) + max(f.y, 0.) / .004;
  vShow = (aBorn > 4.7 ? smoothstep(.25, 1.7, age) : smoothstep(0., .5, age)) * (1. - .93 * uFire * exp(-column) * smoothstep(-.055, -.025, f.y)) * exp(-max(age, 0.) / 160.) * smoothstep(size * .7, size * 2.2, away) * (1. - smoothstep(35., 60., at.y));
  size = max(size, away * .0012);
  vec4 p = viewMatrix * vec4(to, 1.);
  p.xy += position.xy * size;
  gl_Position = age < 0. || vShow < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
}`;
export const PUFF_FRAGMENT = /* glsl */ `${SPACE}${NOISE}
uniform float uThick; varying vec2 vUv; varying float vAge, vSeed, vShow, vGlow, vHigh;
void main() {
  float r = length(vUv);
  if (r > 1.) discard;
  vec2 q = vUv * 1.7 + vSeed * 40.;
  float n = clouds(q + clouds(q * 1.4 + uTime * .05) * .9);
  float a = smoothstep(1., .25, r + (n - .5) * 1.1) * vShow * mix(.62, .3, smoothstep(3., 30., vAge)) * mix(1., uThick, smoothstep(.05, .3, vHigh));
  vec3 out3 = normalize(vec3(vUv + (n - .5) * .8, sqrt(max(0., 1. - r * r)) + .25)), sun = (viewMatrix * vec4(uSun, 0.)).xyz;
  float day = smoothstep(-.05, .3, uSun.y), lit = max(dot(out3, sun) * .5 + .5, 0.);
  vec3 c = mix(vec3(.03, .035, .05), mix(vec3(.42, .46, .54), vec3(1., .97, .92), lit * lit), day) * (.72 + .5 * n);
  c += uNight * vec3(.3, .25, .19) * exp(-vHigh / .05) * n;
  c += mix(FIRE, vec3(1., .78, .46), clamp(vGlow * 1.6 + n * .3, 0., 1.)) * vGlow * (.7 + 1.8 * n);
  // Bright smoke keeps its shape instead of running into white.
  c *= mix(1.12, 1.45, smoothstep(.2, 4., vHigh)) / (.62 + max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(mix(c * .5, c, clamp(day + vGlow * 2. + uNight * .2, 0., 1.)), 1.) * a * uFade;
}`;

export const FLAME_VERTEX = /* glsl */ `${SPACE}
uniform vec3 uShape; varying float vDown, vSide, vThin; varying vec2 vAt;
void main() {
  float down = -position.y, high = uShip.y * 1000. + 2.5, reach = uShape.y * uFire * (.93 + .07 * sin(uTime * 37. + uShape.z));
  // On the pad the fire ends at the ground and spreads there.
  float y = down * min(reach, high), left = clamp(y / max(reach, .01), 0., 1.);
  float wide = uShape.x * (1. + 1.1 * sin(min(left * 2.2, 1.57)) ) * (1. - .75 * smoothstep(.35, 1., left)) + (high < reach ? 2.6 * pow(down, 6.) : 0.);
  vec2 round = normalize(position.xz) * wide;
  vec4 p = modelViewMatrix * vec4(round.x, -y, round.y, 1.);
  vec3 n = normalize(normalMatrix * vec3(position.x, 0., position.z));
  vSide = abs(dot(n, normalize(p.xyz)));
  vThin = high < reach ? 1. - .85 * pow(down, 3.) : 1.;
  vDown = left; vAt = vec2(atan(position.z, position.x), y);
  gl_Position = projectionMatrix * p;
}`;
export const FLAME_FRAGMENT = /* glsl */ `${SPACE}${NOISE}
uniform vec3 uShape; varying float vDown, vSide, vThin; varying vec2 vAt;
void main() {
  float n = clouds(vec2(vAt.x * 1.6, vAt.y * .42 - uTime * 22.) + uShape.z);
  float heat = pow(vSide, 1.3) * (1. - smoothstep(.1, 1., vDown + (n - .5) * .5));
  vec3 c = mix(FIRE, vec3(1., .86, .56), smoothstep(.1, .75, heat)) * heat * 1.5;
  c += vec3(1., .96, .88) * smoothstep(.55, 1., heat);
  gl_FragColor = vec4(c, clamp(heat * .5, 0., 1.)) * uFade * smoothstep(0., .2, uFire) * vThin;
}`;

/** Whether the Earth stands before a place. */
const HIDDEN = /* glsl */ `
float hidden(vec3 at) {
  vec3 from = uEye + vec3(0., R, 0.), to = at - uEye; float far = length(to); to /= far;
  float b = dot(from, to), r = length(from), d = b * b - (r - R * .999) * (r + R * .999);
  return d > 0. && -b - sqrt(d) > 0. && -b - sqrt(d) < far - 2. ? 1. : 0.;
}`;
export const PATH_VERTEX = /* glsl */ `${SPACE}${HIDDEN}
attribute vec3 aNext; attribute float aSide, aWhen; varying float vShow, vSide;
void main() {
  vec4 a = projectionMatrix * viewMatrix * vec4(position - uEye, 1.), b = projectionMatrix * viewMatrix * vec4(aNext - uEye, 1.);
  vec2 way = (b.xy / b.w - a.xy / a.w) * uSize;
  way = length(way) > 1e-6 ? normalize(way) : vec2(1., 0.);
  a.xy += vec2(-way.y, way.x) * aSide * 2.6 / uSize * a.w;
  vSide = aSide;
  vShow = (1. - hidden(position)) * smoothstep(25., 140., length(uEye)) * (aWhen > uFlown ? 0. : 1.) * step(.01, a.w);
  gl_Position = a;
}`;
export const PATH_FRAGMENT = /* glsl */ `${SPACE}
varying float vShow, vSide;
void main() { float a = vShow * (1. - smoothstep(.35, 1., abs(vSide))) * uFade; gl_FragColor = vec4(vec3(.95, .66, .36) * a, a); }`;

export const SPARK_VERTEX = /* glsl */ `${SPACE}${HIDDEN}
varying vec2 vUv; varying float vShow, vSmall;
void main() {
  vUv = position.xy;
  vec4 p = projectionMatrix * viewMatrix * vec4(uShip - uEye, 1.);
  float away = length(uShip - uEye), small = smoothstep(1., 20., away);
  vSmall = small;
  vShow = (1. - hidden(uShip)) * mix(uFire * .4, mix(.8, 1., uFire), small);
  float size = mix(.09 / away / .3153, mix(12., 26., uFire) * uSize.y / 1500., small / (small + .02));
  size = away < 1.5 ? .05 / away / .3153 * uSize.y * .5 : max(size, 9. * uSize.y / 900.);
  p.xy += position.xy * size * 2. / uSize * p.w;
  gl_Position = p;
}`;
export const SPARK_FRAGMENT = /* glsl */ `${SPACE}
varying vec2 vUv; varying float vShow, vSmall;
void main() {
  float r = length(vUv); if (r > 1.) discard;
  float core = smoothstep(.22, .1, r) * vSmall, glow = pow(1. - r, 3.);
  gl_FragColor = vec4(vec3(1., .95, .86) * core + FIRE * glow * .7, core) * vShow * uFade;
}`;
