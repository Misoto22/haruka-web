import { BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3, type IUniform, type Object3D } from 'three';
import { smooth } from './curves';
import { PASSING_FRAGMENT, PASSING_VERTEX } from './glsl';

const COUNT = 9_000;
/** Yellow, white and blue, as the light of far galaxies and of stars is mixed. */
const COLORS = ['#ffd3a0', '#ffe9cf', '#ffffff', '#d9e4ff', '#a9c6ff'].map((color) => new Color().setStyle(color, 'srgb-linear'));

/**
 * Stars and galaxies to fly past on the way to or from something far outside of our galaxy, where no catalogue reaches.
 * They are made up. They stand still in space around one end of the flight; since the way there covers so many powers of ten,
 * every point has copies at all of them, and the one that is drawn is the one near the camera's own distance.
 */
export class Passing {
  private readonly points: Points<BufferGeometry, ShaderMaterial>;

  constructor(sky: Object3D, flat: object, uPixel: IUniform<number>, salt: number) {
    const way = new Float32Array(COUNT * 3), color = new Float32Array(COUNT * 3), traits = new Float32Array(COUNT * 2);
    for (let i = 0; i < COUNT; i++) {
      // Spread evenly over the sphere.
      const y = 1 - (2 * (i + 0.5)) / COUNT, ring = Math.sqrt(1 - y * y), turn = i * 2.39996 + salt;
      way.set([Math.cos(turn) * ring, y, Math.sin(turn) * ring], i * 3);
      const chance = (n: number) => { const x = Math.sin((i + salt) * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
      COLORS[Math.floor(chance(1) * COLORS.length)].toArray(color, i * 3);
      traits.set([chance(2), chance(3) ** 4], i * 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(way, 3));
    geometry.setAttribute('aColor', new BufferAttribute(color, 3));
    geometry.setAttribute('aTraits', new BufferAttribute(traits, 2));
    this.points = new Points(geometry, new ShaderMaterial({ ...flat, vertexShader: PASSING_VERTEX, fragmentShader: PASSING_FRAGMENT, uniforms: { uPixel, uGain: { value: 0 }, uReach: { value: 0 }, uScale: { value: 1 }, uGalaxies: { value: 1 }, uTall: { value: 1 } } }));
    this.points.frustumCulled = false;
    this.points.visible = false;
    sky.add(this.points);
  }

  hide() { this.points.visible = false; }

  /**
   * All in parsecs: the end of the flight that they stand around, how far the camera and the other end are from it, and what the camera looks at
   * from which distance. `inside`: this end lies in a galaxy of its own, whose stars come first.
   */
  update(end: Vector3, away: number, other: number, centre: Vector3, distance: number, inside: boolean, gain: number) {
    const reach = Math.log(away), stars = inside ? smooth(Math.log(1e-3), 0, reach) * (1 - smooth(Math.log(8e3), Math.log(6e4), reach)) : 0, galaxies = inside ? smooth(Math.log(3e3), Math.log(6e4), reach) : smooth(Math.log(2e5), Math.log(3e6), reach);
    const all = gain * Math.max(stars, galaxies) * smooth(-1, 1, Math.log(other / away));
    this.points.visible = all > 0.002;
    if (!this.points.visible) return;
    const { uTall, uGain, uReach, uScale, uGalaxies } = this.points.material.uniforms;
    // A larger picture shows them larger, too.
    uTall.value = Math.max(0.8, innerHeight / 850);
    uGain.value = all; uReach.value = reach; uScale.value = away / distance; uGalaxies.value = galaxies / Math.max(stars + galaxies, 1e-6);
    this.points.position.copy(end).sub(centre).divideScalar(distance);
    this.points.scale.setScalar(away / distance);
  }
}
