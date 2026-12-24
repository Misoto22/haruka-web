import { Color, Mesh, type MeshStandardMaterial, type Object3D, RepeatWrapping, type Texture, TextureLoader } from 'three';

/** What a surface is made of. NASA's files were painted for older programs: foil carries a drawn reflection and nothing shines. */
interface Finish {
  metal: number;
  rough: number;
  /** How deeply it is creased, and how large the picture of the creases is in metres. */
  crease?: number;
  size?: number;
  /** Colour in place of the picture, or of the one in the file. */
  colour?: string;
  /** Colour that the picture is multiplied by. */
  tint?: string;
  /** How uneven its colour is, from handling, stitching and the sun. */
  worn?: number;
  /** GLSL for places that the file leaves blank; it may set `diffuseColor`, `bare` (how much it is metal), `matt` (how rough it is) and `fold` (how deeply it is creased). `at` is the place in metres. */
  paint?: string;
}
const GOLD: Finish = { metal: 1, rough: 0.27, crease: 2.6, colour: '#e0a545' }, SILVER: Finish = { metal: 1, rough: 0.27, crease: 2.6, colour: '#cfd4da' };
const BLACK: Finish = { metal: 0.6, rough: 0.36, crease: 2.6, colour: '#25262b' }, METAL: Finish = { metal: 0.8, rough: 0.42 };
const CELLS: Finish = { metal: 0.45, rough: 0.24 }, CLOTH: Finish = { metal: 0, rough: 0.62, crease: 1.6, size: 1.4 };
/** Whatever the file only gives a colour: cloth, paint and covers, which are never as even as a computer's white. */
const PLAIN: Finish = { metal: 0, rough: 0.58, crease: 0.5, size: 0.9, worn: 0.3 };
/** Foil whose picture is a photograph of foil. */
const PICTURED: Finish = { metal: 0.85, rough: 0.34, crease: 1.6, tint: '#ffffff' };

/** By the names of the materials in the files. What is not here stays as it is. */
const FINISHES: Record<string, Record<string, Finish>> = {
  hubble: { hbltel_1: { metal: 0.85, rough: 0.33, crease: 1.5, size: 1.3, tint: '#fff1de' }, hbltel_2: { metal: 0.3, rough: 0.5, tint: '#d8d8d8' }, hbltel_4: { metal: 0.85, rough: 0.33, crease: 1.5, size: 1.3, tint: '#fff1de' }, hbltel_3: { ...CELLS, tint: '#c9b8a6' }, hbltel_wfc_1: { metal: 0.3, rough: 0.5, tint: '#d8d8d8' } },
  chandra: { AO_HRMA: METAL, foil_gold: GOLD, foil_silver: { ...SILVER, colour: '#b4b8bf' }, shiny_panel: CELLS },
  lro: { foil_silver_dish: SILVER, foil_gold: GOLD, tex_01: CELLS },
  parker: { foil_silver: SILVER, 'base metal': { ...METAL, crease: 0.6, colour: '#a3a5a8' }, foil_antenna: { metal: 0, rough: 0.5, worn: 0.3, colour: '#b9b9b4' }, black_krinkle: BLACK,
    // The skirt between shield and body, which the file gives no surface at all.
    '': SILVER,
    PSP: {
    ...PLAIN,
    // NASA left all of this white. The heat shield is carbon, with white ceramic only on the side of the Sun; the boxes behind it are wrapped in foil.
    paint: `float blank = max(smoothstep(.93, .98, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))), 1. - smoothstep(.02, .05, distance(diffuseColor.rgb, vec3(.258, .250, .209))));
      float shield = 1. - step(-1.34, at.z), sunward = shield * step(at.z, -1.44) * smoothstep(.6, .9, -normalize(vOut).z);
      vec3 cover = mix(vec3(.62, .65, .69), mix(vec3(.030, .031, .034), vec3(.50, .49, .465), sunward), shield);
      diffuseColor.rgb = mix(diffuseColor.rgb, cover, blank);
      bare = blank * (1. - shield); matt = mix(matt, mix(.3, .82, shield), blank); fold = mix(fold, mix(2.6, .25, shield), blank);`,
  } },
  messenger: { foil_gold: GOLD, foil_silver: SILVER, AO_heatshield: { ...CLOTH, tint: '#cfccc4', worn: 0.35 }, Mess_slv: METAL, Mess_tex_01: CELLS },
  magellan: { aluminum: METAL, 'tex_01.001': CLOTH, 'shiny_panel.001': CELLS },
  viking1: { blanket: CLOTH, gold: GOLD, silver: METAL, cells: CELLS },
  dawn: { black_krinkle: BLACK, foil_gold: GOLD, shiny_panel: CELLS },
  galileo: { 'rtga_top:gold_fo': { ...GOLD, colour: '#c98a3c' }, 'bus:black': BLACK, 'nozzles:silver': METAL, 'ribs:gold_mesh': METAL, light: METAL },
  juno: { foil_silver: PICTURED, foil_gold: PICTURED, black_krinkle: BLACK, solar_panels: CELLS, shiny_panels: CELLS, foil_ant: PICTURED },
  cassini: { foil_gold: PICTURED, foil_gold_2: GOLD, aluminum: METAL, black_krinkle: BLACK },
  // Its foil has creases of its own.
  newHorizons: { foil_gold: { metal: 1, rough: 0.3, colour: '#dda040' } },
  webb: { PaletteMaterial001: { metal: 0.85, rough: 0.26 }, PaletteMaterial002: { metal: 0.85, rough: 0.26 } },
  pioneer: { Pioneer_silver_01: METAL, foil_gold: GOLD, foil_silver: SILVER },
};

const WHOLE = new Set(['iss', 'hubble', 'webb']);

/** Creased foil: the picture of its slopes in NASA's New Horizons, laid on from three sides, as most models have no use for one on their skin. */
const CREASES = /* glsl */ `
varying vec3 vSkin;
varying vec3 vOut;
varying mat3 vTurn;
uniform vec2 uCrease;
uniform sampler2D uFoil;
uniform vec2 uWorn;
float bare, matt, fold;
/** Large soft stains, from 0 to 1. */
float stains() {
  vec3 p = vSkin * uWorn.y * .31;
  return clamp(.5 + .9 * (texture2D(uFoil, p.xy + p.z * .7, 3.).x + texture2D(uFoil, p.zx * 1.7 - p.y * .6, 3.).y - 1.), 0., 1.);
}
vec3 creases() {
  vec3 p = vSkin * uCrease.y, share = pow(abs(normalize(vOut)), vec3(4.));
  share /= share.x + share.y + share.z;
  vec2 x = texture2D(uFoil, p.zy).xy * 2. - 1., y = texture2D(uFoil, p.xz + .37).xy * 2. - 1., z = texture2D(uFoil, p.xy + .71).xy * 2. - 1.;
  return vec3(0, x.y, x.x) * share.x + vec3(y.x, 0, y.y) * share.y + vec3(z.xy, 0) * share.z;
}`;

let foil: Texture | null = null;
/** One picture for all of them. */
function foilMap(): Texture {
  if (!foil) {
    foil = new TextureLoader().load(`${import.meta.env.BASE_URL}crafts/foil.webp`);
    foil.wrapS = foil.wrapT = RepeatWrapping;
    foil.anisotropy = 8;
  }
  return foil;
}

/** Gives the surfaces of a model what they are made of. `metre` is a metre in the units in which the model is drawn. */
export function finish(file: string, model: Object3D, metre: number) {
  const done = new Set<MeshStandardMaterial>();
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    for (const material of [part.material].flat() as MeshStandardMaterial[]) {
      // The station, the telescopes with painted skins and whatever has creases of its own bring all of it along.
      const own = FINISHES[file]?.[material.name] ?? (WHOLE.has(file) || material.normalMap ? undefined : PLAIN);
      if (!own || done.has(material)) continue;
      done.add(material);
      material.metalnessMap = material.roughnessMap = null;
      material.metalness = own.metal;
      material.roughness = own.rough;
      if (own.colour) { material.map = null; material.color = new Color(own.colour); }
      if (own.tint) material.color = new Color(own.tint);
      if (!own.crease) continue;
      const crease = { value: [own.crease, 1 / ((own.size ?? 1) * metre)] }, worn = { value: [own.worn ?? 0, 1 / metre] };
      material.customProgramCacheKey = () => `creased${own.paint ?? ''}`;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uCrease = crease;
        shader.uniforms.uFoil = { value: foilMap() };
        shader.uniforms.uWorn = worn;
        shader.vertexShader = `varying vec3 vSkin;\nvarying vec3 vOut;\nvarying mat3 vTurn;\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
          vec3 stretch = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
          vSkin = position * stretch;
          vOut = normal / stretch;
          vTurn = mat3(modelViewMatrix[0].xyz / stretch.x, modelViewMatrix[1].xyz / stretch.y, modelViewMatrix[2].xyz / stretch.z);`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${CREASES}`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            bare = metalness; matt = roughness; fold = uCrease.x;
            vec3 at = vSkin * uWorn.y;
            ${own.paint ?? ''}
            float stain = uWorn.x * stains();
            diffuseColor.rgb *= 1. - stain * vec3(.86, .95, 1.08);
            matt = clamp(matt + stain * .35, .05, 1.);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = matt;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bare;')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec3 slope = vTurn * creases();
            normal = normalize(normal + fold * (slope - normal * dot(slope, normal)));`);
      };
    }
  });
}
