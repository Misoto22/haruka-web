import { AdditiveBlending, BufferAttribute, BufferGeometry, LineSegments, Points, ShaderMaterial, Vector3 } from 'three';
import type { Catalogue } from './stars';

/** Names are in the locales. */
export const CONSTELLATIONS = [
  'Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc', 'Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Lyr', 'Aql', 'CMa', 'Peg', 'And', 'Oph', 'Cru',
].map((key) => ({ key }));

const SVG = 28;

export class Figures {
  readonly lines: LineSegments;
  readonly gain = { value: 0 };
  readonly pixel = { value: 1 };
  /** Light of each figure, on its way to the chosen one. */
  private readonly glow = { value: CONSTELLATIONS.map(() => 0) };
  private picked = -1;
  private readonly heart = new Map<string, Vector3>();

  /** A small sign of a figure: its own stars and lines, the way they stand in our sky. */
  drawing(key: string) {
    const { figures, places, magnitudes } = this.catalogue, pairs = figures[key], ahead = this.heart.get(key)!.clone().normalize();
    // Seen from the inside: up on the sky is up, and what lies to the left is on the left.
    const right = new Vector3().crossVectors(ahead, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, ahead);
    const stars = new Map([...new Set(pairs.flat())].map((i) => {
      const at = new Vector3().fromArray(places, i * 3).normalize(), depth = at.dot(ahead);
      return [i, { x: at.dot(right) / depth, y: -at.dot(up) / depth, bright: magnitudes[i] + 5 * Math.log10(Math.hypot(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]) / 10) }];
    }));
    const all = [...stars.values()], xs = all.map(({ x }) => x), ys = all.map(({ y }) => y), low = [Math.min(...xs), Math.min(...ys)], span = [Math.max(...xs) - low[0], Math.max(...ys) - low[1]];
    const scale = (SVG - 5) / Math.max(...span), put = ({ x, y }: { x: number; y: number }) => [SVG / 2 + (x - low[0] - span[0] / 2) * scale, SVG / 2 + (y - low[1] - span[1] / 2) * scale].map((n) => n.toFixed(1));
    const lines = pairs.map(([a, b]) => `M${put(stars.get(a)!)}L${put(stars.get(b)!)}`).join('');
    return `<svg viewBox="0 0 ${SVG} ${SVG}" aria-hidden="true"><path d="${lines}"/>${all.map((star) => { const [x, y] = put(star); return `<circle cx="${x}" cy="${y}" r="${Math.min(1.9, Math.max(0.8, 2.1 - star.bright * 0.3)).toFixed(2)}"/>`; }).join('')}</svg>`;
  }

  /** The star of a figure that is brightest in our sky. */
  brightest(key: string) {
    const { figures, places, magnitudes } = this.catalogue, seen = (i: number) => magnitudes[i] + 5 * Math.log10(Math.hypot(places[i * 3], places[i * 3 + 1], places[i * 3 + 2]) / 10);
    return figures[key].flat().reduce((best, i) => (seen(i) < seen(best) ? i : best));
  }

  constructor(private readonly catalogue: Catalogue) {
    const places: number[] = [], owner: number[] = [], end: number[] = [];
    CONSTELLATIONS.forEach(({ key }, n) => {
      const pairs = catalogue.figures[key];
      const members = [...new Set(pairs.flat())].map((i) => new Vector3().fromArray(catalogue.places, i * 3));
      const far = members.map((m) => m.length()).sort((a, b) => a - b)[members.length >> 1];
      const middle = members.reduce((sum, m) => sum.add(m.clone().normalize()), new Vector3()).normalize();
      this.heart.set(key, middle.multiplyScalar(far));
      for (const index of pairs.flat()) {
        places.push(...catalogue.places.subarray(index * 3, index * 3 + 3));
        owner.push(n);
        end.push(end.length % 2);
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
    geometry.setAttribute('aEnd', new BufferAttribute(new Float32Array(end), 1));
    geometry.setAttribute('aOwner', new BufferAttribute(new Float32Array(owner), 1));
    this.lines = new LineSegments(geometry, new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uGain: this.gain, uGlow: this.glow, uPixel: this.pixel },
      vertexShader: `attribute float aOwner, aEnd; uniform float uGlow[${CONSTELLATIONS.length}]; varying vec3 vColor; varying vec2 vWay;
        void main() {
          vColor = mix(vec3(.2, .36, .62), vec3(.5, .78, 1.), uGlow[int(aOwner + .5)]);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = 0.;
          // Even along the line on the screen, however far apart the two stars are.
          vWay = vec2(aEnd, 1.) * gl_Position.w;
        }`,
      // Fine dashes that stop short of the stars: a figure is only imagined, unlike the way of a planet.
      fragmentShader: `uniform float uGain, uPixel; varying vec3 vColor; varying vec2 vWay;
        void main() {
          float t = vWay.x / vWay.y, off = min(t, 1. - t) / max(length(vec2(dFdx(t), dFdy(t))), 1e-6) / uPixel;
          gl_FragColor = vec4(vColor * uGain * smoothstep(7., 9., off) * smoothstep(2.4, 3.2, abs(mod(off - 9., 9.) - 4.5) + 1.4), 1.);
        }`,
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = -1;
    const knots = new Points(geometry, new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uGain: this.gain, uGlow: this.glow, uPixel: this.pixel },
      vertexShader: `attribute float aOwner; uniform float uGlow[${CONSTELLATIONS.length}], uPixel; varying float vGlow;
        void main() {
          vGlow = uGlow[int(aOwner + .5)];
          gl_PointSize = 13. * uPixel;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = 0.;
          if (vGlow < .01) gl_Position = vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `uniform float uGain; varying float vGlow; void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4((vec3(1., .94, .85) * smoothstep(.34, .2, r) + vec3(.9, .55, .28) * pow(max(1. - r, 0.), 2.5) * .5) * uGain * vGlow, 1.);
        }`,
    }));
    knots.frustumCulled = false;
    this.lines.add(knots);
  }

  pick(key: string) {
    this.picked = CONSTELLATIONS.findIndex((c) => c.key === key);
  }

  /** Called every frame: light passes from one figure to the next. */
  step(near: number) {
    const { value } = this.glow;
    for (let i = 0; i < value.length; i++) value[i] += ((i === this.picked ? 1 : 0) - value[i]) * near;
  }

  /** Middle of the figure as seen from the Sun, in parsecs. */
  middle(key: string): Vector3 {
    return this.heart.get(key)!;
  }
}
