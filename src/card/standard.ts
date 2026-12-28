/** The materials that three.js brings along: which shader they need, and what goes into it. */
import {
  ACESFilmicToneMapping, BackSide, Color, type ColorRepresentation, type DirectionalLight, DoubleSide, type Fog, type FogExp2, type HemisphereLight, InstancedMesh, type IUniform, type Light, type Material, Matrix3, Matrix4, type Mesh, type MeshStandardMaterial, NormalBlending,
  type PointLight, type Scene, ShaderChunk, ShaderLib, type Side, type Texture, UniformsUtils, Vector3,
} from 'three';
import { getDFGLUT } from 'three/src/renderers/shaders/DFGLUTData.js';
import { assembled, type Counts } from './chunks';

/** What lights a scene, as three.js names it in its shaders. */
export interface Lit { counts: Counts; uniforms: Record<string, unknown>; environment: Texture | null; power: number; turn: Matrix3; fog: Fog | FogExp2 | null; mist: Color | null }

const MAPS = ['map', 'alphaMap', 'aoMap', 'bumpMap', 'normalMap', 'emissiveMap', 'metalnessMap', 'roughnessMap', 'lightMap'] as const;
type Skin = MeshStandardMaterial;
export const isStandard = (material: Material): material is Skin => 'isMeshStandardMaterial' in material;
export const isBasic = (material: Material) => 'isMeshBasicMaterial' in material;

/** `shadow`: the picture of depths that a lamp has, if it throws shadows here; `page`: whether this is drawn to the page itself. */
export function lit(lights: Light[], scene: Scene, view: Matrix4, shadow: (light: DirectionalLight) => Texture | null, page = false): Lit {
  const ambient = new Color(0, 0, 0), directional: unknown[] = [], points: unknown[] = [], hemispheres: unknown[] = [], thrown: unknown[] = [], depths: unknown[] = [], places: Matrix4[] = [];
  const at = (light: { matrixWorld: Matrix4 }) => new Vector3().setFromMatrixPosition(light.matrixWorld);
  // Those with shadows come first.
  for (const light of [...lights].sort((a, b) => Number(b.castShadow) - Number(a.castShadow))) {
    const { color, intensity } = light, strong = (of: ColorRepresentation) => new Color(of).multiplyScalar(intensity);
    if ('isAmbientLight' in light) ambient.add(strong(color));
    else if ('isDirectionalLight' in light) {
      const sun = light as unknown as DirectionalLight;
      directional.push({ direction: at(sun).sub(at(sun.target)).transformDirection(view), color: strong(color) });
      if (sun.castShadow) {
        const { shadow: { intensity: shadowIntensity, bias, normalBias, radius, mapSize, matrix } } = sun;
        thrown.push({ shadowIntensity, shadowBias: bias, shadowNormalBias: normalBias, shadowRadius: radius, shadowMapSize: mapSize });
        depths.push(shadow(sun));
        places.push(matrix);
      }
    } else if ('isPointLight' in light) { const { distance, decay } = light as unknown as PointLight; points.push({ position: at(light).applyMatrix4(view), color: strong(color), distance, decay }); }
    else if ('isHemisphereLight' in light) hemispheres.push({ direction: at(light).transformDirection(view), skyColor: strong(color), groundColor: strong((light as unknown as HemisphereLight).groundColor) });
  }
  const { environment = null, environmentIntensity: power = 1, environmentRotation, fog = null } = scene;
  return {
    counts: { directional: directional.length, point: points.length, hemisphere: hemispheres.length, shadows: thrown.length }, environment, power, fog,
    // It is mixed in after the picture was turned into display values, where there are any.
    mist: fog && (page ? fog.color.clone().convertLinearToSRGB() : fog.color),
    turn: environmentRotation ? new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(environmentRotation)).transpose() : new Matrix3(),
    uniforms: { ambientLightColor: ambient, directionalLights: directional, directionalLightShadows: thrown, directionalShadowMap: depths, directionalShadowMatrix: places, pointLights: points, hemisphereLights: hemispheres },
  };
}

interface Source { vertex: string; fragment: string; uniforms: Record<string, IUniform> }
const sources = new WeakMap<Material, Map<string, Source>>();

/** What `tonemapping_fragment` asks for. */
export const tonesOf = (toning: number) => (toning ? ['#define TONE_MAPPING', ShaderChunk.tonemapping_pars_fragment, `vec3 toneMapping(vec3 color) { return ${toning === ACESFilmicToneMapping ? 'ACESFilmic' : 'Linear'}ToneMapping(color); }`].join('\n') : '');

/** The shader of a material for one part; `shadows`: whether there are any, `toned`: how light is made to fit the screen. */
export function sourceOf(material: Material, part: Mesh, { counts, environment, fog }: Lit, side: Side, shadows: boolean, toned: number): Source {
  const skin = material as Skin, { attributes } = part.geometry, standard = isStandard(material), around = standard ? skin.envMap ?? environment : null, shaded = standard && shadows && counts.shadows > 0;
  const used = MAPS.filter((name) => skin[name]), flat = standard && (skin.flatShading || (!attributes.normal && !skin.normalMap)), copies = part instanceof InstancedMesh;
  const { point, directional, hemisphere } = counts, colored = copies && !!part.instanceColor, sheer = material.transparent || material.blending !== NormalBlending, toning = material.toneMapped ? toned : 0;
  const misty = !!fog && (skin as { fog?: boolean }).fog !== false, thickening = misty && 'density' in fog;
  const sizes = around ? around.mipmaps as unknown as { width: number }[] : null;
  const key = [material.version, side, used.map((name) => name + skin[name]!.channel), !!attributes.tangent, attributes.normal ? 1 : 0, material.vertexColors, attributes.color?.itemSize, flat, copies, colored, sheer, toning, material.alphaTest > 0, material.premultipliedAlpha, misty, thickening, standard && [shaded, point, directional, hemisphere, counts.shadows, sizes?.length, sizes?.[0]?.width]].join();
  let all = sources.get(material);
  if (!all) sources.set(material, all = new Map());
  const was = all.get(key);
  if (was) return was;

  const has = (name: string, yes: unknown) => (yes ? `#define ${name}` : ''), channels = new Set(used.map((name) => skin[name]!.channel));
  const shared = [
    ...Object.entries(material.defines ?? {}).map(([name, value]) => `#define ${name} ${String(value)}`),
    ...used.flatMap((name) => { const big = name.toUpperCase(), { channel } = skin[name]!; return [`#define USE_${big}`, `#define ${big}_UV uv${channel || ''}`]; }),
    has('USE_NORMALMAP_TANGENTSPACE', skin.normalMap), has('USE_TANGENT', attributes.tangent && skin.normalMap && !flat), ...[1, 2, 3].map((n) => has(`USE_UV${n}`, channels.has(n))),
    has('FLAT_SHADED', flat), has('DOUBLE_SIDED', side === DoubleSide), has('FLIP_SIDED', side === BackSide), has('USE_SHADOWMAP', shaded), has('SHADOWMAP_TYPE_PCF', shaded), has('USE_FOG', misty), has('FOG_EXP2', thickening),
    ...(around ? [`#define USE_ENVMAP`, '#define ENVMAP_TYPE_PMREM', '#define ENVMAP_MODE_REFLECTION', '#define ENVMAP_BLENDING_NONE', `#define ENVMAP_MAX_LOD ${sizes!.length - 1}.0`, `#define ENVMAP_SIZE ${sizes![0].width}.0`] : []),
  ];
  const alphas = material.vertexColors && attributes.color?.itemSize === 4, lib = standard ? ShaderLib.physical : ShaderLib.basic;
  const first = [...shared, has('HAS_NORMAL', attributes.normal), has('USE_COLOR', material.vertexColors), has('USE_COLOR_ALPHA', alphas), has('USE_INSTANCING', copies), has('USE_INSTANCING_COLOR', colored),
    'uniform bool isOrthographic;', copies ? 'attribute mat4 instanceMatrix;' : '', colored ? 'attribute vec3 instanceColor;' : '', ...[1, 2, 3].map((n) => (channels.has(n) ? `attribute vec2 uv${n};` : '')),
    attributes.tangent && skin.normalMap && !flat ? 'attribute vec4 tangent;' : '', alphas ? 'attribute vec4 color;' : material.vertexColors ? 'attribute vec3 color;' : ''];
  const second = [...shared, has('USE_COLOR', material.vertexColors || colored), has('USE_COLOR_ALPHA', alphas), has('USE_ALPHATEST', material.alphaTest > 0), has('PREMULTIPLIED_ALPHA', material.premultipliedAlpha), has('OPAQUE', !sheer),
    'uniform bool isOrthographic;', tonesOf(toning),
    'float luminance(const in vec3 rgb) { return dot(rgb, vec3(0.2126, 0.7152, 0.0722)); }'];

  const shader = { uniforms: UniformsUtils.clone(lib.uniforms) as Record<string, IUniform>, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  material.onBeforeCompile(shader as never, null as never);
  const made = { vertex: assembled(shader.vertexShader, first.join('\n'), counts), fragment: assembled(shader.fragmentShader, second.join('\n'), counts), uniforms: shader.uniforms };
  all.set(key, made);
  return made;
}

/** Brings what goes into the shader up to date. */
export function refresh(uniforms: Record<string, IUniform>, material: Material, side: Side, { uniforms: lamps, environment, power, turn, fog, mist }: Lit) {
  const skin = material as Skin, set = (name: string, value: unknown) => { if (name in uniforms) uniforms[name].value = value; else uniforms[name] = { value }; };
  set('opacity', material.opacity);
  set('diffuse', skin.color);
  if (fog) { set('fogColor', mist); if ('density' in fog) set('fogDensity', fog.density); else { set('fogNear', fog.near); set('fogFar', fog.far); } }
  if (material.alphaTest > 0) set('alphaTest', material.alphaTest);
  for (const name of MAPS) {
    const map = skin[name];
    if (!map) continue;
    if (map.matrixAutoUpdate) map.updateMatrix();
    set(name, map);
    set(`${name}Transform`, map.matrix);
  }
  if (!isStandard(material)) return;
  set('emissive', new Color().copy(skin.emissive).multiplyScalar(skin.emissiveIntensity));
  set('roughness', skin.roughness);
  set('metalness', skin.metalness);
  set('bumpScale', side === BackSide ? -skin.bumpScale : skin.bumpScale);
  set('normalScale', side === BackSide ? skin.normalScale.clone().negate() : skin.normalScale);
  set('aoMapIntensity', skin.aoMapIntensity);
  set('envMap', skin.envMap ?? environment);
  set('envMapIntensity', skin.envMap ? skin.envMapIntensity : power);
  set('envMapRotation', turn);
  set('dfgLUT', getDFGLUT());
  for (const name in lamps) set(name, lamps[name]);
}
