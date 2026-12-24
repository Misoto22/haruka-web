import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Mesh, type PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Body } from './bodies';
import type { Pass } from './flights';
import { smooth } from './curves';
import { BEND_FRAGMENT, BEND_VERTEX } from './glsl';
import { colorOf } from './theme';
import { ribbon } from './trace';
import { AU_KM } from './units';

/** The way of a probe past a planet, and beside it the straight one that it would have taken past nothing. In AU, around the planet. */
export class Flyby {
  private readonly scene = new Scene();
  private readonly shared = {
    uGain: { value: 0 }, uNow: { value: 0 }, uHeight: { value: 1 }, uRadius: { value: 1 }, uEye: { value: new Vector3() }, uProbe: { value: new Vector3() },
  };
  private readonly bent = this.line(new Color().setStyle(colorOf('accent'), 'srgb-linear'), 0);
  private readonly straight = this.line(new Color(1, 1, 1), 1);
  private told: Pass | null = null;
  /** Where the straight way ends. */
  readonly end = new Vector3();

  private line(color: Color, dashed: number) {
    const mesh = new Mesh(new BufferGeometry(), new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: BEND_VERTEX, fragmentShader: BEND_FRAGMENT,
      uniforms: { ...this.shared, uColor: { value: color }, uDashed: { value: dashed } },
    }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  load(pass: Pass) {
    if (this.told === pass) return;
    this.told = pass;
    const { points, times, at, half } = pass, share = times.map((time) => (time - at) / half);
    this.bent.geometry.dispose();
    ribbon(this.bent.geometry, share, points);
    // It leaves with the speed that the probe has where the picture begins.
    const [first, second] = points, pace = second.clone().sub(first).divideScalar(share[1] - share[0]), steps = 60;
    const way = Array.from({ length: steps + 1 }, (_, i) => -1 + (i / steps) * 1.7);
    this.straight.geometry.dispose();
    const line = way.map((u) => first.clone().addScaledVector(pace, u + 1));
    this.end.copy(line[steps]);
    ribbon(this.straight.geometry, way, line);
  }

  /** `eye` and `hub` are where the viewer and the planet are, `au` how far one unit of the picture is; `probe` is a place in pixels and a radius. */
  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, body: Body, gain: number, now: number, hub: Vector3, au: number, probe: { x: number; y: number; radius: number }) {
    const { scene, shared } = this, ratio = renderer.getPixelRatio(), size = renderer.getSize(new Vector2());
    scene.position.copy(hub);
    scene.scale.setScalar(1 / au);
    shared.uGain.value = smooth(0.55, 0.95, gain);
    shared.uNow.value = now;
    shared.uHeight.value = size.y;
    shared.uRadius.value = body.radiusKm / AU_KM;
    shared.uEye.value.copy(camera.position).sub(hub).multiplyScalar(au);
    shared.uProbe.value.set(probe.x * ratio, (size.y - probe.y) * ratio, probe.radius * ratio);
    if (shared.uGain.value > 0.003) renderer.render(scene, camera);
  }
}
