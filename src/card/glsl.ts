/**
 * Shaders are written once, in the GLSL that three.js takes. Here they are put into the form that Vulkan wants, from which
 * `card/src/translate.rs` makes WGSL: all numbers in one block, every picture beside its sampler, and points as small squares.
 */

/** What three.js gives to every shader. */
const GIVEN: Record<string, string> = { modelMatrix: 'mat4', viewMatrix: 'mat4', projectionMatrix: 'mat4', modelViewMatrix: 'mat4', normalMatrix: 'mat3', cameraPosition: 'vec3' };
const CORNERS: Record<string, string> = { position: 'vec3', normal: 'vec3', uv: 'vec2' };

/** A number or a list of them in the block: where it begins, and how far apart those of a list are. */
export interface Room { type: string; at: number; count: number; step: number }
export interface Script {
  vertex: string;
  fragment: string;
  rooms: Map<string, Room>;
  /** Length of the block. */
  bytes: number;
  /** Pictures by name, in order, as `2D`, `3D`, `Cube` or `2DShadow`. */
  pictures: Map<string, string>;
  /** Those of them that the corners already look at. */
  early: Set<string>;
  /** What each corner brings, in order. */
  corners: Map<string, string>;
}

/** Size and alignment by the rules of `std140`. */
const SIZES: Record<string, [number, number]> = { float: [4, 4], int: [4, 4], uint: [4, 4], vec2: [8, 8], vec3: [12, 16], vec4: [16, 16], ivec2: [8, 8], mat3: [48, 16], mat4: [64, 16] };
const up = (v: number, to: number) => Math.ceil(v / to) * to;

export function scriptOf(vertex: string, fragment: string, points: boolean): Script {
  const woven: string[] = [], lists = new Set<string>(), passed = new Map<string, string>(), structs = new Map<string, string>();
  const uniforms = new Map<string, string>(), pictures = new Map<string, string>(), corners = new Map<string, string>(), varyings = new Map<string, string>();
  const pull = (text: string, word: string, take: (type: string, name: string, count: number) => void) => text.replace(new RegExp(`\\b(?:flat\\s+)?${word}\\s+(\\w+)\\s+([^;]+);`, 'g'), (_, type: string, names: string) => {
    for (const one of names.split(',')) { const [, name, count] = /^\s*(\w+)\s*(?:\[\s*(\d+)\s*\])?\s*$/.exec(one)!; take(type, name, Number(count ?? 0)); }
    return '';
  });
  /** Pictures and what is handed on cannot be lists there. */
  const apart = (into: Map<string, string>, type: string, name: string, count: number) => {
    if (!count) { into.set(name, type); return; }
    for (let i = 0; i < count; i++) into.set(`${name}_${i}`, type);
    lists.add(name);
  };
  const [first, second] = [vertex, fragment].map((source) => {
    let text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/^\s*precision \w+ \w+;/gm, '').replace(/\b(highp|mediump|lowp)\s+/g, '')
      .replace(/\btexture2D\s*\(/g, 'texture(').replace(/\bconst\s+in\b/g, 'in').replace(/^\s*uniform\s+\w+\s+\w+\[\s*0\s*\]\s*;/gm, '')
      .replace(/\bstruct\s+(\w+)\s*\{[^}]*\}\s*;/g, (all, name: string) => { structs.set(name, all); return ''; });
    text = pull(text, 'uniform', (type, name, count) => { if (type.startsWith('sampler')) apart(pictures, type.slice(7), name, count); else uniforms.set(name, count ? `${type}[${count}]` : type); });
    text = pull(text, 'attribute', (type, name) => {
      if (type === 'mat4') { woven.push(name); for (let i = 0; i < 4; i++) corners.set(`${name}_c${i}`, 'vec4'); } else corners.set(name, type);
    });
    text = pull(text, 'varying', (type, name, count) => apart(varyings, type, name, count));
    for (const name of lists) text = text.replace(new RegExp(`\\b${name}\\s*\\[\\s*(\\d+)\\s*\\]`, 'g'), `${name}_$1`);
    // Functions cannot take a picture together with its sampler, so they get both.
    const takers = new Set<string>();
    text = text.replace(/\b(\w+)\s*\(\s*sampler(2D|3D|Cube)(Shadow)?\s+(\w+)/g, (_, taker: string, kind: string, dark: string | undefined, name: string) => {
      takers.add(taker);
      passed.set(name, `${kind}${dark ?? ''}`);
      return `${taker}(texture${kind} ${name}_t, sampler${dark ?? ''} ${name}_s`;
    });
    for (const taker of takers) text = text.replace(new RegExp(`\\b${taker}\\s*\\(\\s*(\\w+)\\s*,`, 'g'), (all, name: string) => (/^texture(2D|3D|Cube)$/.test(name) ? all : `${taker}(${name}_t, ${name}_s,`));
    return text;
  });
  // Filled up to whole rows, or WGSL would lay lists of them closer together.
  for (const told of uniforms.values()) {
    const name = told.replace(/\[.*/, ''), struct = structs.get(name);
    if (!struct) continue;
    let size = 0;
    for (const [, type] of struct.matchAll(/(\w+)\s+\w+\s*;/g)) size = up(size, SIZES[type][1]) + SIZES[type][0];
    structs.set(name, struct.replace(/\}\s*;$/, `${Array.from({ length: (up(size, 16) - size) / 4 }, (_, i) => `float card${i}_;`).join(' ')} };`));
  }
  const all = `${first}\n${second}`, uses = (name: string, text: string) => new RegExp(`\\b${name}\\b`).test(text);
  for (const [name, type] of Object.entries(GIVEN)) if (uses(name, all) && !uniforms.has(name)) uniforms.set(name, type);
  for (const [name, type] of Object.entries(CORNERS)) if (uses(name, first) && !corners.has(name)) corners.set(name, type);
  // Size of what is drawn into; whether its rows count upwards (1) or downwards (-1); whether light becomes display values.
  uniforms.set('cardFrame', 'vec4');

  const rooms = new Map<string, Room>(), names: string[] = [], fields: string[] = [];
  let bytes = 0;
  const place = (name: string, type: string, count: number) => {
    const [size, align] = SIZES[type], at = up(bytes, count ? 16 : align), step = up(size, 16);
    rooms.set(name, { type, at, count, step });
    bytes = at + (count ? step * count : size);
  };
  for (const [name, told] of uniforms) {
    const [, type, many] = /^(\w+)(?:\[(\d+)\])?$/.exec(told)!, count = Number(many ?? 0), struct = structs.get(type);
    if (struct) {
      // The parts of each one are known by their full names, as three.js has them.
      const parts = [...struct.matchAll(/(\w+)\s+(\w+)\s*;/g)];
      for (let i = 0; i < Math.max(1, count); i++) { bytes = up(bytes, 16); for (const [, of, part] of parts) place(`${name}${count ? `[${i}]` : ''}.${part}`, of, 0); }
      bytes = up(bytes, 16);
      fields.push(`${type} ${name}${count ? `[${count}]` : ''};`);
    } else if (type === 'bool') {
      place(name, 'int', 0);
      fields.push(`int ${name}_i;`);
      names.push(`#define ${name} (${name}_i != 0)`);
    } else {
      place(name, type, count);
      // Lists of single numbers or pairs have wide gaps between them.
      const narrow = count && SIZES[type][0] < 16 && type !== 'vec3';
      fields.push(narrow ? `vec4 ${name}_v[${count}];` : `${type} ${name}${count ? `[${count}]` : ''};`);
      if (narrow) lists.add(`${name}:${type === 'float' ? 'x' : 'xy'}`);
    }
  }
  const widened = (text: string) => { for (const list of lists) { const [name, part] = list.split(':'); if (part) text = text.replace(new RegExp(`\\b${name}\\s*\\[((?:[^\\[\\]]|\\[[^\\]]*\\])*)\\]`, 'g'), `${name}_v[$1].${part}`); } return text; };

  // One that is only told of still costs time in the compiler.
  const seenBy = (text: string) => new Set([...pictures.keys()].filter((name) => new RegExp(`\\b${name}(_[ts])?\\b`).test(text))), early = seenBy(first), late = seenBy(second);
  const partsOf = (seen: Set<string>) => [...pictures].flatMap(([name, kind], i) => (seen.has(name) ? [`layout(set=0,binding=${2 * i + 1}) uniform texture${kind.replace('Shadow', '')} ${name}_t; layout(set=0,binding=${2 * i + 2}) uniform sampler${kind.endsWith('Shadow') ? 'Shadow' : ''} ${name}_s;`] : []));
  for (const [name, kind] of [...passed].filter(([name]) => !pictures.has(name)).concat([...pictures])) names.push(`#define ${name} sampler${kind}(${name}_t, ${name}_s)`);
  const headOf = (seen: Set<string>) => ['#version 450', ...structs.values(), `layout(std140,set=0,binding=0) uniform Uniforms { ${fields.join(' ')} };`, ...partsOf(seen), ...names, ''].join('\n');

  const mats = [...varyings].filter(([, type]) => type.startsWith('mat'));
  const lanes = [...varyings].flatMap(([name, type]) => (type.startsWith('mat') ? Array.from({ length: Number(type[3]) }, (_, i) => [`${name}_c${i}`, `vec${type[3]}`]) : [[name, type]]));
  const lane = (way: string) => [...lanes.map(([name, type], i) => `layout(location=${i}) ${/^u?int|^[iu]vec/.test(type) ? 'flat ' : ''}${way} ${type} ${name};`), ...mats.map(([name, type]) => `${type} ${name};`)].join('\n');
  const columns = (out: boolean) => mats.flatMap(([name, type]) => Array.from({ length: Number(type[3]) }, (_, i) => (out ? `${name}_c${i} = ${name}[${i}];` : `${name}[${i}] = ${name}_c${i};`))).join(' ');
  const main = (text: string) => widened(text).replace(/\bvoid\s+main\s*\(\s*(void)?\s*\)/, 'void drawn()');

  return {
    rooms, bytes: up(bytes, 16), pictures, early, corners,
    vertex: `${headOf(early)}${[...corners].map(([name, type], i) => `layout(location=${i}) in ${type} ${name};`).join('\n')}
${woven.map((name) => `mat4 ${name};`).join(' ')}
${lane('out')}
${points ? `layout(location=${lanes.length}) out vec2 cardCorner;` : ''}
float cardPoint = 1.;
${main(first).replace(/\bgl_VertexID\b/g, points ? 'gl_InstanceIndex' : 'gl_VertexIndex').replace(/\bgl_InstanceID\b/g, 'gl_InstanceIndex').replace(/\bgl_PointSize\b/g, 'cardPoint')}
void main() {
  ${woven.map((name) => `${name} = mat4(${name}_c0, ${name}_c1, ${name}_c2, ${name}_c3);`).join(' ')}
  drawn(); ${columns(true)}
  ${points ? 'vec2 at = vec2(float(gl_VertexIndex & 1), float(gl_VertexIndex >> 1)); cardCorner = vec2(at.x, 1. - at.y); gl_Position.xy += (at * 2. - 1.) * cardPoint / cardFrame.xy * gl_Position.w;' : ''}
  gl_Position.y *= cardFrame.z; gl_Position.z = (gl_Position.z + gl_Position.w) * .5;
}`,
    fragment: `${headOf(late)}${lane('in')}
${points ? `layout(location=${lanes.length}) in vec2 cardCorner;` : ''}
${/layout\s*\(\s*location\s*=\s*\d\s*\)\s*out/.test(second) ? '' : 'layout(location=0) out vec4 cardColor;'}
vec4 cardPlace;
vec4 cardShown(vec4 c) { return cardFrame.w > 0. ? vec4(mix(pow(max(c.rgb, 0.), vec3(.41666)) * 1.055 - .055, c.rgb * 12.92, vec3(lessThanEqual(c.rgb, vec3(.0031308)))), c.a) : c; }
${main(second).replace(/\bgl_PointCoord\b/g, 'cardCorner').replace(/\bgl_FragColor\b/g, 'cardColor').replace(/\bgl_FragCoord\b/g, 'cardPlace').replace(/\bdFdy\s*\(/g, '(-cardFrame.z) * dFdy(').replace(/#include <colorspace_fragment>/g, 'cardColor = cardShown(cardColor);')}
void main() { ${columns(false)} cardPlace = vec4(gl_FragCoord.x, cardFrame.z > 0. ? cardFrame.y - gl_FragCoord.y : gl_FragCoord.y, gl_FragCoord.zw); drawn(); }`,
  };
}
