import { CustomBlending, HalfFloatType, Mesh, NoBlending, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { smooth } from './curves';
import { frame, noise, type Model, type Slot } from './globe';
import { COPY_FRAGMENT, PULSAR_FRAGMENT, PULSAR_VERTEX, VEIL_VERTEX } from './glsl';
import { warm } from './warm';

/** How the pulsar is met, in the terms that `data/holes.json` has for the black holes. */
export const PULSAR = { key: 'crabpulsar', pitch: 0.3, radius: 0.06, dense: 1, mass: 1.4 };

const quad = new PlaneGeometry(2, 2);

/** A neutron star with the field around it, its two beams, and the wind that it drives into its nebula. It turns some 150 times slower than it should: thirty flashes a second would be no pleasure, and are dangerous to some. */
export class Pulsar implements Model {
  readonly ready = true;
  /** Light is added up along every ray, so a large screen gets no more rays than this. */
  private static readonly PIXELS = 1_000_000;
  /** Part of the rays that are followed; fewer where the graphics card cannot keep up, or fewer pixels alone would hardly help. */
  static thrift = 1;
  /** Half the width of the drawing, in radii of the star: all of the screen, also where the star stands off its middle. */
  private static readonly REACH = 52;
  private target: WebGLRenderTarget | null = null;
  private readonly room = new Scene();
  private readonly eye = new PerspectiveCamera();
  private readonly screen = new Vector2();
  private readonly mesh = new Mesh(quad, new ShaderMaterial({
    vertexShader: PULSAR_VERTEX, fragmentShader: PULSAR_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: NoBlending,
    uniforms: { uNoise: { value: noise }, uTime: { value: 0 }, uBright: { value: 1 }, uMagnet: { value: new Vector3() }, uOpen: { value: 1 } },
  }));
  private readonly copy = new Mesh(quad, new ShaderMaterial({
    vertexShader: VEIL_VERTEX, fragmentShader: COPY_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uMap: { value: null } },
  }));

  constructor() {
    this.copy.frustumCulled = false;
  }

  face() { /* It is the same from all sides. */ }

  private get into() { return this.target ??= new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }); }

  warm(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    warm(renderer, this.mesh, camera, this.into);
    warm(renderer, this.copy, camera);
  }

  ahead(renderer: WebGLRenderer, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    frame(camera, slot, toward, up, 0);
    const { eye, into } = this, { width, height } = renderer.getDrawingBufferSize(this.screen), scale = Math.min(1, Math.sqrt((Pulsar.PIXELS * Pulsar.thrift) / (width * height))), { uTime, uBright, uMagnet, uOpen } = this.mesh.material.uniforms;
    eye.copy(camera);
    uTime.value = time;
    uBright.value = slot.bright;
    // Thin lines and faint clouds are for whoever is close; from afar only light is left.
    uOpen.value = smooth(0.006, 0.045, slot.radius);
    // The poles of the field lie away from those that it turns around, so that the beams sweep the sky.
    const turn = (time * 2 * Math.PI) / 5, lean = 0.95;
    uMagnet.value.set(Math.sin(lean) * Math.cos(turn), Math.cos(lean), Math.sin(lean) * Math.sin(turn));
    // The nebula is all around whoever is inside of it.
    this.mesh.scale.setScalar(Math.max(Pulsar.REACH, 4 / slot.radius));
    this.mesh.quaternion.copy(camera.quaternion);
    into.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
    renderer.setRenderTarget(into);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.setClearAlpha(1);
    renderer.render(this.room.add(this.mesh), eye);
    renderer.setRenderTarget(null);
    this.copy.material.uniforms.uMap.value = into.texture;
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    renderer.render(scene.add(this.copy), camera);
    scene.remove(this.copy);
  }
}
