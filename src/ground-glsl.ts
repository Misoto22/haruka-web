/** Shaders for the ground of other worlds. All of them take light and give it back linear; the last lines bring it to the screen like everything else in the scene. */
const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return noise(p) * .5 + noise(p * 2.03 + 7.1) * .26 + noise(p * 4.1 + 3.7) * .14 + noise(p * 8.3 + 1.3) * .08; }`;
const OUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

export const SKY_VERTEX = /* glsl */ `
varying vec3 vWay;
void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
/** The air from the horizon to the zenith, and the Sun in it. Without air it is black. `uDeck` is a sea of clouds below, for worlds without ground. */
export const SKY_FRAGMENT = /* glsl */ `
varying vec3 vWay;
uniform vec3 uHigh, uLow, uSun, uGlow;
uniform float uAir, uDeck, uTime;
uniform vec3 uCloud, uShade;
${NOISE}
void main() {
  vec3 way = normalize(vWay);
  float up = max(0., way.y), sun = max(0., dot(way, uSun));
  vec3 colour = mix(uLow, uHigh, 1. - exp(-up * (uDeck > 0. ? 13. : 3.2)));
  colour += uGlow * (pow(sun, 6.) * .22 + pow(sun, 40.) * .5) * uAir;
  float disc = smoothstep(.99994, .99999, sun);
  colour += vec3(1., .96, .9) * (disc * 30. + pow(sun, 3000.) * 3. * (1. - uAir * .6));
  if (uDeck > 0.) {
    float down = max(.004, -way.y);
    vec2 at = way.xz / down;
    float wisps = fbm(vec3(at.x * .35 + uTime * .9, at.y * 1.6, 3.)), bands = noise(vec3(at.y * .55, 5., 1.));
    vec3 deck = mix(uShade, uCloud, smoothstep(.25, .75, wisps * .7 + bands * .45)) * (.08 + .62 * smoothstep(.25, .75, fbm(vec3(at.x * .9 + uTime * 2.2, at.y * 3.1, 8.))));
    float haze = exp(-down * 11.);
    colour = mix(colour, mix(deck, uLow * .75, haze), smoothstep(.002, -.012, way.y));
  }
  gl_FragColor = vec4(colour, 1.);
  ${OUT}
}`;

/** Dust and stones that fly: each leaves its place at its own moment and falls as the world pulls it. Where there is air, the air soon stops it. */
export const GRAIN_VERTEX = /* glsl */ `
attribute vec4 aFrom, aWay;
attribute vec2 aSize;
uniform float uClock, uPull, uDrag, uStreak, uThick;
uniform vec3 uWind;
varying vec2 vAt;
varying float vShare, vSeed, vThick;
void main() {
  float s = uClock - aFrom.w, life = aWay.w;
  vShare = s / life; vSeed = aSize.y; vAt = position.xy;
  if (s <= 0. || vShare >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vThick = uThick * smoothstep(0., .06, vShare) * pow(1. - vShare, 1.3);
  float run = uDrag > 0. ? (1. - exp(-uDrag * s)) / uDrag : s;
  vec3 at = aFrom.xyz + aWay.xyz * run + uWind * s;
  at.y -= .5 * uPull * s * run;
  vec3 pace = aWay.xyz * exp(-uDrag * s) - vec3(0., uPull * s, 0.);
  float size = aSize.x * (uStreak > 0. ? 1. : .35 + 2.2 * sqrt(vShare));
  vec4 eye = viewMatrix * vec4(at, 1.);
  vec2 along = (viewMatrix * vec4(pace, 0.)).xy;
  float fast = length(along);
  along = fast > .001 ? along / fast : vec2(0., 1.);
  vec2 off = uStreak > 0. ? along * position.y * (size + fast * uStreak) + vec2(along.y, -along.x) * position.x * size : position.xy * size;
  eye.xy += off;
  if (uStreak <= 0.) eye.z += size * .5;
  gl_Position = projectionMatrix * eye;
}`;
export const GRAIN_FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vShare, vSeed, vThick;
uniform vec3 uDust, uLit;
uniform float uStreak, uGlowing;
uniform sampler2D uPuff;
void main() {
  // Dozens of these lie over each other, so the noise is read from a small picture; a second reading bends the first one as the cloud ages.
  vec2 at = vAt * .21 + vSeed * vec2(17.3, 5.7);
  float r = length(vAt), alpha, torn = texture2D(uPuff, at + .1 * texture2D(uPuff, at * .5 + vShare * .11).rg).b;
  if (uStreak > 0.) alpha = smoothstep(1., .2, r);
  else alpha = smoothstep(1., .1, r) * smoothstep(.2, .75, torn + .35 * (1. - r));
  alpha *= vThick;
  vec3 colour = uDust * uLit * (.7 + .4 * vAt.y * step(uStreak, 0.) + .3 * vSeed);
  colour = mix(colour, mix(vec3(9., 2.2, .5), vec3(12., 9., 6.), pow(1. - vShare, 3.)), uGlowing);
  gl_FragColor = vec4(colour, alpha);
  ${OUT}
}`;

/** The fire of an engine, or air so hot that it shines: a cone that thins out towards its end. */
export const FIRE_VERTEX = /* glsl */ `
varying vec2 vUv2;
varying float vEdge;
void main() {
  vUv2 = uv;
  vec4 eye = modelViewMatrix * vec4(position, 1.);
  vEdge = abs(dot(normalize(normalMatrix * normal), normalize(eye.xyz)));
  gl_Position = projectionMatrix * eye;
}`;
export const FIRE_FRAGMENT = /* glsl */ `
varying vec2 vUv2;
varying float vEdge;
uniform float uTime, uPower;
uniform vec3 uHot, uCool;
${NOISE}
void main() {
  float along = 1. - vUv2.y, turn = vUv2.x * 6.28318;
  float torn = fbm(vec3(cos(turn) * 1.5, sin(turn) * 1.5 + 4., along * 5. - uTime * 9.));
  float body = pow(vEdge, 1.6) * pow(1. - along, 1.5) * smoothstep(0., .04, along + .02) * (.45 + torn);
  gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0., .5, along)) * body * uPower, 1.);
  ${OUT}
}`;
/** A flash, or the glow around something hot. */
export const FLASH_VERTEX = /* glsl */ `
varying vec2 vAt;
uniform float uSize;
void main() { vAt = position.xy; vec4 eye = modelViewMatrix * vec4(0., 0., 0., 1.); eye.xy += position.xy * uSize; gl_Position = projectionMatrix * eye; }`;
export const FLASH_FRAGMENT = /* glsl */ `
varying vec2 vAt;
uniform vec3 uHot;
uniform float uPower;
void main() {
  float r = length(vAt);
  gl_FragColor = vec4(uHot * uPower * (exp(-r * r * 9.) + .12 * smoothstep(1., 0., r)) * smoothstep(1., .7, r), 1.);
  ${OUT}
}`;
export const VEIL_VERTEX = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
export const VEIL_FRAGMENT = 'uniform float uDark; void main() { gl_FragColor = vec4(0., 0., 0., uDark); }';
