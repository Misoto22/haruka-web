import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Mesh, type PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Body } from './bodies';
import { passedAt, type Pass } from './flights';
import { smooth } from './curves';
import { BEND_FRAGMENT, BEND_VERTEX } from './glsl';
import { colorOf } from './theme';
import { ribbon } from './trace';
import { AU_KM } from './units';

/** The way of a probe past a planet, and beside it the one that it would have taken past nothing, or without braking. In AU, around the planet. */
export class Flyby {
  private readonly scene = new Scene();
  private readonly shared = {
    uGain: { value: 0 }, uNow: { value: 0 }, uHeight: { value: 1 }, uSoon: { value: 1 }, uWords: { value: 0 }, uRadius: { value: 1 }, uEye: { value: new Vector3() }, uProbe: { value: new Vector3() },
  };
  private readonly bent = this.line(new Color().setStyle(colorOf('accent'), 'srgb-linear'), 0);
  private readonly free = this.line(new Color(1, 1, 1), 1);
  private told: Pass | null = null;
  /** Where that other way ends. */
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
    const { at, half } = pass, share = (time: number) => (time - at) / half;
    // The probe flies on a curve through the places of the table, and so does its line.
    const times = pass.times.flatMap((time, i, all) => (i ? [1, 2, 3].map((n) => all[i - 1] + ((time - all[i - 1]) * n) / 3) : [time]));
    this.bent.geometry.dispose();
    ribbon(this.bent.geometry, times.map(share), times.map((time) => passedAt(pass, time)));
    // The dashes are as long as the shader makes them in a way that is told from -1 to 0.7. On the way out of a catch the view
    // draws back a hundred times as far, and they grow with the distance.
    const { free, caught } = pass, along = [0];
    for (let i = 1; i < free.length; i++) along.push(along[i - 1] + free[i].distanceTo(free[i - 1]) / (caught ? free[i].length() : 1));
    this.free.geometry.dispose();
    this.end.copy(free[free.length - 1]);
    ribbon(this.free.geometry, along.map((s) => -1 + (1.7 * s) / along[along.length - 1]), free);
  }

  /** `soon` is how far ahead the way to come is shown, in the time that `now` counts. `eye` and `hub` are where the viewer and the planet are, `au` how far one unit of the picture is; `probe` is a place in pixels and a radius, `words` how far from the left the words reach, in pixels. */
  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, body: Body, gain: number, now: number, soon: number, hub: Vector3, au: number, probe: { x: number; y: number; radius: number }, words: number) {
    const { scene, shared } = this, ratio = renderer.getPixelRatio(), size = renderer.getSize(new Vector2());
    scene.position.copy(hub);
    scene.scale.setScalar(1 / au);
    shared.uGain.value = smooth(0.55, 0.95, gain);
    shared.uNow.value = now;
    shared.uSoon.value = soon;
    shared.uWords.value = Math.max(1e-3, words * ratio);
    shared.uHeight.value = size.y;
    shared.uRadius.value = body.radiusKm / AU_KM;
    shared.uEye.value.copy(camera.position).sub(hub).multiplyScalar(au);
    shared.uProbe.value.set(probe.x * ratio, (size.y - probe.y) * ratio, probe.radius * ratio);
    if (shared.uGain.value > 0.003) renderer.render(scene, camera);
  }
}
