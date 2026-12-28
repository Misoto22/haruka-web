import { CustomBlending, HalfFloatType, Mesh, NoBlending, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, type Quaternion, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { bodyOf } from './bodies';
import { smooth } from './curves';
import { frame, noise, type Slot } from './globe';
import { COMA_FRAGMENT, COPY_FRAGMENT, PULSAR_VERTEX, VEIL_VERTEX } from './glsl';
import { Hull } from './hull';
import { AU_KM } from './units';

/** Half the length of the nucleus: what the view is made for. Its fact, the diameter, is that of a ball with as much in it. */
const REACH_KM = bodyOf('c67p')!.reachKm!;
export const COMET_REACH = REACH_KM / AU_KM;
/** How it is met: so far aside from the way to the Sun, and so high. */
const ASIDE = 1.55, HIGH = 0.12;
const UP = new Vector3(0, 1, 0), quad = new PlaneGeometry(2, 2);

/**
 * 67P/Churyumov–Gerasimenko. The nucleus has the shape that Rosetta measured (`scripts/comet.py`). It is shown as in early 2015, when the
 * Sun stood over its northern half and jets rose from the neck between its two parts; at this moment it may be far from the Sun and quiet.
 */
export class Comet extends Hull {
  /** Light is added up along every ray, so a large screen gets no more rays than this. */
  private static readonly PIXELS = 700_000;
  static thrift = 1;
  /** Half the width of the drawing in halves of the nucleus. */
  private static readonly REACH = 14;
  private readonly sunward = new Vector3();
  private readonly axes = { x: new Vector3(), y: new Vector3(), z: new Vector3() };
  private target: WebGLRenderTarget | null = null;
  private readonly room = new Scene();
  private readonly view = new PerspectiveCamera();
  private readonly screen = new Vector2();
  private readonly coma = new Mesh(quad, new ShaderMaterial({
    vertexShader: PULSAR_VERTEX, fragmentShader: COMA_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: NoBlending,
    uniforms: { uNoise: { value: noise }, uTime: { value: 0 }, uBright: { value: 1 }, uOpen: { value: 1 }, uSun: { value: this.sunward }, uX: { value: this.axes.x }, uY: { value: this.axes.y }, uZ: { value: this.axes.z } },
  }));
  private readonly copy = new Mesh(quad, new ShaderMaterial({
    vertexShader: VEIL_VERTEX, fragmentShader: COPY_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uMap: { value: null } },
  }));

  /** `at`: its place around the Sun, which moves. */
  constructor(private readonly at: Vector3) {
    super({ file: 'c67p', view: { middle: [0, 0, 0], reach: REACH_KM, metres: 1000 }, pose: [0, 0], launched: '', rocket: '', agencies: [] });
    this.copy.frustumCulled = false;
  }

  /** From where jets and shadows are seen best: the Sun stands aside, a little behind it. */
  static shotOf(at: Vector3): { yaw: number; pitch: number } { return { yaw: Math.atan2(-at.x, -at.z) + ASIDE, pitch: HIGH }; }

  protected override lamp(to: Vector3) { return to.copy(this.at).negate().normalize(); }
  protected override readonly around = { mirrored: 0, dim: 0.16 };
  /** It turns around the axis that it had then: 65 degrees from the Sun. */
  protected override turn(to: Quaternion, turned: number) {
    const sun = this.lamp(this.sunward), across = UP.clone().addScaledVector(sun, -UP.dot(sun)).normalize(), lean = (25 * Math.PI) / 180;
    const axis = across.multiplyScalar(Math.cos(lean)).addScaledVector(sun, Math.sin(lean));
    to.setFromAxisAngle(axis, turned * 0.45 + 2.2).multiply(to.clone().setFromUnitVectors(UP, axis));
  }

  override ahead(renderer: WebGLRenderer, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    super.ahead(renderer, camera, slot, toward, up, time);
    const { uTime, uBright, uOpen } = this.coma.material.uniforms, { width, height } = renderer.getDrawingBufferSize(this.screen), scale = Math.min(1, Math.sqrt((Comet.PIXELS * Comet.thrift) / (width * height)));
    uOpen.value = smooth(0.012, 0.09, slot.radius);
    if (!uOpen.value) return;
    const into = this.target ??= new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    frame(camera, slot, toward, up, 0);
    this.view.copy(camera);
    this.sway(this.axes);
    uTime.value = time;
    // Together with the nucleus, which would stand before it as a black shape.
    uBright.value = slot.bright * this.shown;
    this.coma.scale.setScalar(Math.max(Comet.REACH, 4 / slot.radius));
    this.coma.quaternion.copy(camera.quaternion);
    into.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
    renderer.setRenderTarget(into);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.setClearAlpha(1);
    renderer.render(this.room.add(this.coma), this.view);
    renderer.setRenderTarget(null);
    this.copy.material.uniforms.uMap.value = into.texture;
  }

  override draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    if (this.coma.material.uniforms.uOpen.value && this.copy.material.uniforms.uMap.value) {
      renderer.render(scene.add(this.copy), camera);
      scene.remove(this.copy);
    }
    super.draw(renderer, scene, camera, slot, toward, up, time);
  }
}
