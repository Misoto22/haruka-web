import { type Camera, type Material, type Object3D, Scene, ShaderMaterial, type WebGLRenderer, type WebGLRenderTarget } from 'three';

/** What still has to be drawn once. */
const cold: (() => void)[] = [];

/** The card only finishes a shader when something is drawn with it; a single pixel is enough. */
export function onOnePixel(renderer: WebGLRenderer, draw: () => void) {
  renderer.setScissor(0, 0, 1, 1);
  renderer.setScissorTest(true);
  draw();
  renderer.setScissorTest(false);
}

/** Gets the shaders of something ready before it is first seen, so that no movement has to wait for them. */
export function warm(renderer: WebGLRenderer, thing: Object3D, camera: Camera, into: WebGLRenderTarget | null = null) {
  const seen = new Set<string>(), parts: Object3D[] = [];
  thing.traverse((part) => {
    const { material } = part as Object3D & { material?: Material };
    if (!(material instanceof ShaderMaterial)) return;
    const kind = `${material.vertexShader}${material.fragmentShader}${material.blending}${material.side}`;
    if (seen.has(kind)) return;
    seen.add(kind);
    parts.push(part);
  });
  for (const part of parts) {
    // A copy shares shape and shader, and nothing has to leave its place.
    const copy = part.clone(false), scene = new Scene().add(copy), before = renderer.getRenderTarget();
    copy.visible = true;
    copy.frustumCulled = false;
    renderer.setRenderTarget(into);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(before);
    void compiled.then(() => {
      cold.push(() => {
        renderer.setRenderTarget(into);
        if (into) renderer.render(scene, camera); else onOnePixel(renderer, () => renderer.render(scene, camera));
        renderer.setRenderTarget(before);
      });
    });
  }
}

/** One at a time, while nothing moves. */
export function warmNext() { cold.shift()?.(); }
