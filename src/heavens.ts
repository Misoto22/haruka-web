import { AdditiveBlending, type Camera, Matrix4, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { Surface } from './globe';
import { HEAVENS_FRAGMENT, HEAVENS_VERTEX } from './glsl';

/** The band of the Milky Way as it is seen from the solar system: a photograph at no distance, for the Galaxy itself is a model that only holds from outside. */
export class Heavens {
  readonly mesh: Mesh;
  private readonly look = new Surface('maps/milky-way', null, 1, true);
  private readonly uniforms = { uMap: this.look.map, uGain: { value: 0 }, uUnproject: { value: new Matrix4() } };

  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: HEAVENS_VERTEX, fragmentShader: HEAVENS_FRAGMENT, uniforms: this.uniforms, blending: AdditiveBlending, transparent: true, depthTest: false, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
    this.mesh.visible = false;
  }

  get ready() { return this.look.ready; }

  update(camera: Camera, gain: number) {
    this.mesh.visible = gain > 0.003 && this.look.ready;
    this.uniforms.uGain.value = gain;
    this.uniforms.uUnproject.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
  }
}
