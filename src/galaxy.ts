import {
  AdditiveBlending, type Blending, BufferAttribute, BufferGeometry, type Camera, CustomBlending, Group, HalfFloatType, Matrix4, Mesh, NormalBlending, OneFactor,
  OneMinusSrcAlphaFactor, PlaneGeometry, Points, Quaternion, Scene, ShaderMaterial, Vector3, type WebGLRenderer, WebGLRenderTarget, ZeroFactor,
} from 'three';
import { GALAXY_FRAGMENT, GALAXY_VERTEX, VEIL_FRAGMENT, VEIL_VERTEX } from './glsl';
import { mix } from './curves';
import { warm } from './warm';

const RAD = Math.PI / 180;

/** J2000 equatorial direction in our ecliptic axes (y is the ecliptic north). */
export function toward(ra: number, dec: number): Vector3 {
  const x = Math.cos(dec * RAD) * Math.cos(ra * RAD), y = Math.cos(dec * RAD) * Math.sin(ra * RAD), z = Math.sin(dec * RAD);
  const tilt = 23.4392911 * RAD;
  return new Vector3(x, -y * Math.sin(tilt) + z * Math.cos(tilt), -(y * Math.cos(tilt) + z * Math.sin(tilt)));
}

/** Direction of the galactic north. */
export const NORTH = toward(192.85948, 27.12825);
/** Galactic centre, in parsecs from the Sun. */
export const CENTER = toward(266.40499, -28.93617).multiplyScalar(8_178);
/** Axes with y to a pole and x as near as may be to a direction. */
function axes(x: Vector3, north: Vector3) {
  const z = new Vector3().crossVectors(x, north).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z));
}
/** Galactic axes: x from the Sun to the centre, y to the galactic north. */
export const GALACTIC = axes(CENTER.clone().normalize(), NORTH);
/** Supergalactic axes: most galaxies around ours, and the Virgo Cluster, lie near one plane, and y points to its north. */
export const SUPERGALACTIC = axes(toward(42.31, 59.53), toward(283.76, 15.71));

/** Adds light without touching the alpha, where the dust notes how much it hides. */
const LIGHT = { blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A drawing, not a survey: a bar and four arms with the sizes astronomers give. */
export class Galaxy {
  readonly group = new Group();
  /** Light and dust are soft and lie many layers deep, so they are drawn small and laid over the stars. */
  private static readonly SOFT = 0.35;
  /** And on a large screen with no more pixels than this. */
  private static readonly PIXELS = 450_000;
  private share = Galaxy.SOFT;
  private readonly soft = new Group();
  private readonly mist = new Scene().add(this.soft);
  private readonly buffer = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly stars: BufferGeometry;
  private readonly materials: ShaderMaterial[] = [];
  /** Points that a picture of it needs when this many pixels lie between its middle and its edge; more only pile up on each other. */
  private static readonly FULL = 500;
  private static readonly REACH = 15_000;
  /** For a camera among its stars, which has no distance from a middle: what is nearer than a third of this fades. */
  static readonly INSIDE = 3_000;

  constructor() {
    const next = random(7);
    const bell = () => (next() + next() + next() + next() - 2) * 1.0;
    const arm = (loose: number): [number, number, number, number] => {
      const which = Math.floor(next() * 4);
      const r = 2_900 + 13_500 * next() ** 1.05;
      const main = which % 2 === 0 ? 1 : 0.55;
      // Seen from the north the Galaxy turns clockwise and its arms trail. The turn of 2.02 puts the Sun
      // between two arms: Perseus about 1.7 kpc farther out, Sagittarius about 1.3 kpc farther in.
      const angle = (which * Math.PI) / 2 - Math.log(r / 3_000) / Math.tan(12.8 * RAD) + 2.02 + 0.09 * Math.sin(r / 700 + which * 2);
      const spread = loose * (330 + r * 0.085);
      const fade = Math.min(1, Math.max(0, (16_400 - r) / 5_000));
      return [Math.cos(angle) * r + bell() * spread, Math.sin(angle) * r + bell() * spread, r, main * fade];
    };

    // Stars: bulge, old disc, arms.
    this.stars = this.cloud(120_000, AdditiveBlending, (put) => {
      const kind = next();
      if (kind < 0.16) {
        const r = 2_400 * next() ** 1.7, a = next() * Math.PI * 2;
        put(Math.cos(a) * r, bell() * 620 * Math.exp(-r / 2200), Math.sin(a) * r, 22 + 24 * next(), 1, 0.78, 0.52, 0.2);
      } else if (kind < 0.5) {
        const r = -Math.log(1 - next() * 0.985) * 3_900, a = next() * Math.PI * 2;
        put(Math.cos(a) * r, bell() * 260, Math.sin(a) * r, 20 + 26 * next(), 1, 0.84, 0.68, 0.26);
      } else {
        const [ax, az, r, light] = arm(1);
        const out = Math.min(1, r / 11_000), hot = next();
        put(ax, bell() * 130, az, 20 + 60 * next() ** 5, mix(1, 0.66, out) - 0.1 * hot, mix(0.88, 0.8, out), mix(0.76, 1, out), (0.45 + 0.75 * next()) * light);
      }
    });
    // Unresolved light.
    this.cloud(4_600, CustomBlending, (put) => {
      const kind = next();
      if (kind < 0.14) {
        // The bar, 27 degrees from the line to the Sun.
        const along = bell() * 2_700, across = bell() * 900, turn = 27 * RAD;
        put(along * Math.cos(turn) - across * Math.sin(turn), bell() * 420, along * Math.sin(turn) + across * Math.cos(turn), 1_500 + 1_700 * next(), 1, 0.7, 0.42, 0.0115);
      } else if (kind < 0.42) {
        const r = Math.min(13_000, -Math.log(1 - next()) * 4_200), a = next() * Math.PI * 2;
        put(Math.cos(a) * r, bell() * 200, Math.sin(a) * r, 3_000, 0.86, 0.68, 0.6, 0.013);
      } else {
        const [ax, az, r, light] = arm(0.85);
        const out = Math.min(1, r / 11_000);
        put(ax, bell() * 120, az, 800 + r * 0.14, mix(0.8, 0.36, out), mix(0.66, 0.5, out), mix(0.62, 0.95, out), 0.042 * light);
      }
    });
    // Dust along the inner edge of the arms.
    this.cloud(5_200, NormalBlending, (put) => {
      const [ax, az, r, light] = arm(0.4);
      const inward = 1 - 520 / r;
      put(ax * inward, bell() * 60, az * inward, 260 + 620 * next() ** 2, 1, 1, 1, 0.17 * Math.min(1, light * 1.6) * Math.min(1, Math.max(0, (r - 3_600) / 2_400)));
    }, 1);
    // Star-forming clouds.
    this.cloud(700, CustomBlending, (put) => {
      const [ax, az, , light] = arm(0.5);
      put(ax, bell() * 60, az, 150 + 300 * next() ** 2, 1, 0.32, 0.42, 0.34 * light);
    });
    const veil = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      vertexShader: VEIL_VERTEX, fragmentShader: VEIL_FRAGMENT, uniforms: { uMap: { value: this.buffer.texture }, uPart: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    veil.frustumCulled = false;
    veil.renderOrder = -9;
    this.group.add(veil);
    this.group.quaternion.copy(GALACTIC);
    this.soft.quaternion.copy(GALACTIC);
  }

  private cloud(
    count: number, blending: Blending,
    each: (put: (x: number, y: number, z: number, size: number, r: number, g: number, b: number, light: number) => void) => void, dust = 0,
  ) {
    const place = new Float32Array(count * 3), color = new Float32Array(count * 3), size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      each((px, py, pz, s, r, g, b, light) => {
        place.set([px, py, pz], i * 3);
        color.set([r * light, g * light, b * light], i * 3);
        size[i] = s;
      });
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('aColor', new BufferAttribute(color, 3));
    geometry.setAttribute('aSize', new BufferAttribute(size, 1));
    const material = new ShaderMaterial({
      vertexShader: GALAXY_VERTEX, fragmentShader: GALAXY_FRAGMENT, blending, ...LIGHT, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uGain: { value: 0 }, uDust: { value: dust }, uDistance: { value: 1 }, uHeight: { value: 1 } },
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = -10 + this.materials.length;
    this.materials.push(material);
    (blending === AdditiveBlending ? this.group : this.soft).add(points);
    return geometry;
  }

  resize(width: number, height: number) {
    this.share = Math.min(Galaxy.SOFT, Math.sqrt(Galaxy.PIXELS / (width * height)));
    this.buffer.setSize(Math.ceil(width * this.share), Math.ceil(height * this.share));
  }

  warm(renderer: WebGLRenderer, camera: Camera) { warm(renderer, this.mist, camera, this.buffer); }

  /** Before the sky itself is drawn. */
  paint(renderer: WebGLRenderer, camera: Camera) {
    if (!this.group.visible) return;
    renderer.setRenderTarget(this.buffer);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(this.mist, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0, 1);
  }

  /** `focus` and `distance` in parsecs; `fine` makes its stars smaller, which from among them would be soft discs. */
  update(focus: Vector3, distance: number, gain: number, height: number, fine = 1) {
    this.group.visible = gain > 0.002;
    this.group.position.copy(CENTER).sub(focus).divideScalar(distance);
    this.group.scale.setScalar(1 / distance);
    this.soft.position.copy(this.group.position);
    this.soft.scale.copy(this.group.scale);
    // All of its points on a handful of pixels would hold up the graphics card for longer than the whole sky.
    // They are in no order, so the first ones stand for all, each with the light of those left out.
    const share = Math.min(1, Math.max(0.004, ((Galaxy.REACH / distance) * height / Galaxy.FULL) ** 1.6));
    this.stars.setDrawRange(0, Math.ceil(this.stars.getAttribute('position').count * share));
    for (const { uniforms, blending } of this.materials) {
      uniforms.uGain.value = blending === AdditiveBlending ? gain / share : gain;
      uniforms.uDistance.value = distance;
      uniforms.uHeight.value = blending === AdditiveBlending ? height * fine : height * this.share;
    }
  }
}
