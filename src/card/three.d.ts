declare module 'three/src/renderers/shaders/DFGLUTData.js' {
  import type { DataTexture } from 'three';
  /** How much light a surface gives back, by its roughness and the angle. */
  export function getDFGLUT(): DataTexture;
}
