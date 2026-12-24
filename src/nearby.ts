import { BufferAttribute, BufferGeometry, Color, Points, type ShaderMaterial, type Vector3 } from 'three';
import { smooth } from './curves';
import { CENTER, toward } from './galaxy';

/** Right ascension and declination in degrees, millions of parsecs, absolute blue magnitude, and type from -5 (elliptical) to 11 (irregular). */
type Row = [ra: number, dec: number, away: number, magnitude: number, type: number];

/** Old stars are yellow, young ones blue. */
const COLORS: [upTo: number, color: string][] = [[0, '#ffd3a0'], [4, '#ffe9cf'], [7, '#d9e4ff'], [11, '#a9c6ff']];
const MILKY_WAY = { magnitude: -20.8, type: 4 };

/** The galaxies around ours as points of light, brighter and larger the more light they give. Loaded when somebody first comes near. */
export class Nearby {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private asked = false;

  constructor(material: ShaderMaterial) {
    this.points = new Points(new BufferGeometry(), material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  private async load() {
    this.asked = true;
    try {
      const answer = await fetch(`${import.meta.env.BASE_URL}galaxies.json`);
      if (!answer.ok) throw new Error(`galaxies.json: ${answer.status}`);
      const rows = (await answer.json()) as Row[];
      const place = new Float32Array((rows.length + 1) * 3), color = new Float32Array(place.length), size = new Float32Array(rows.length + 1);
      const put = (i: number, at: Vector3, magnitude: number, type: number) => {
        const light = smooth(-7, -21, magnitude);
        at.toArray(place, i * 3);
        new Color().setStyle(COLORS.find(([upTo]) => type <= upTo)![1], 'srgb-linear').multiplyScalar(0.45 + 0.55 * light).toArray(color, i * 3);
        size[i] = 5.5 + 13.5 * light * light;
      };
      rows.forEach(([ra, dec, away, magnitude, type], i) => put(i, toward(ra, dec).multiplyScalar(away * 1e6), magnitude, type));
      put(rows.length, CENTER, MILKY_WAY.magnitude, MILKY_WAY.type);
      const { geometry } = this.points;
      geometry.setAttribute('position', new BufferAttribute(place, 3));
      geometry.setAttribute('aColor', new BufferAttribute(color, 3));
      geometry.setAttribute('aSize', new BufferAttribute(size, 1));
    } catch (error) {
      // The photographs are there without them; the next visit out here asks again.
      console.warn(error);
      setTimeout(() => { this.asked = false; }, 10_000);
    }
  }

  /** `focus` and `distance` in parsecs. */
  update(focus: Vector3, distance: number, gain: number) {
    if (gain > 0 && !this.asked) void this.load();
    this.points.visible = gain > 0.002 && !!this.points.geometry.getAttribute('position');
    this.points.position.copy(focus).divideScalar(-distance);
    this.points.scale.setScalar(1 / distance);
    this.points.material.uniforms.uGain.value = gain;
  }
}
