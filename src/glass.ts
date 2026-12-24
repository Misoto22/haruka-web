import { DoubleSide, FramebufferTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2, Vector4, type WebGLRenderer } from 'three';

/**
 * Liquid glass. A blur alone looks like fogged plastic: what makes glass is its rim, which bends what
 * lies behind it, splits its colours a little and catches the light. The browser cannot bend the page
 * for us everywhere, but behind these panes there is only the sky, which is ours: the finished picture
 * is copied and drawn once more through each pane, in the frame in which the page shows it.
 *
 * The bend at the rim, the frost gathered along a golden spiral and the studio light follow
 * Liquid Glass UI by Bilal Abdullah Gürşen (MIT, public/licences/liquid-glass-ui.txt), https://liquidglass.onemorethink.dev
 */
const VERTEX = /* glsl */ `
  uniform vec4 uPane; uniform vec2 uSize;
  void main() {
    // Room around the pane for its shadow.
    vec2 at = uPane.xy + position.xy * (uPane.zw + 60.0);
    gl_Position = vec4(at.x / uSize.x * 2.0 - 1.0, 1.0 - at.y / uSize.y * 2.0, 0.0, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D uSky; uniform vec4 uPane; uniform vec2 uSize; uniform float uRatio, uRound, uPower, uFrost, uGain, uEdge;
  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
  float shape(vec2 p) {
    vec2 q = abs(p) - uPane.zw + uRound;
    vec2 corner = max(q, 0.0);
    return min(max(q.x, q.y), 0.0) + pow(pow(corner.x, uPower) + pow(corner.y, uPower), 1.0 / uPower) - uRound;
  }
  vec3 sky(vec2 p, float lod) { vec2 at = (uPane.xy + p) / uSize; return textureLod(uSky, vec2(at.x, 1.0 - at.y), lod).rgb; }
  vec3 frosted(vec2 p, float sigma, float turn) {
    float lod = max(log2(sigma * uRatio * 0.7), 0.0);
    vec3 sum = vec3(0.0); float total = 0.0;
    for (int i = 0; i < 14; i++) {
      float f = float(i) + 0.5, r = sqrt(f / 14.0) * 2.0 * sigma, a = f * 2.39996323 + turn, w = exp(-0.5 * r * r / (sigma * sigma));
      sum += sky(p + r * vec2(cos(a), sin(a)), lod) * w;
      total += w;
    }
    return sum / total;
  }
  void main() {
    vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio - uPane.xy;
    float d = shape(p), px = 1.0 / uRatio, cover = 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);
    // Its shadow lies a little lower and never on the glass itself.
    float shadow = 0.16 * pow(1.0 - clamp(shape(p - vec2(0.0, 12.0)) / 46.0, 0.0, 1.0), 2.0) * (1.0 - cover);
    if (cover <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, shadow * uGain); return; }

    vec2 out_ = normalize(vec2(shape(p + vec2(0.5, 0.0)) - shape(p - vec2(0.5, 0.0)), shape(p + vec2(0.0, 0.5)) - shape(p - vec2(0.0, 0.5))) + 1e-6);
    float small = min(uPane.z, uPane.w), bevel = min(30.0, small * 0.8), t = clamp(-d / bevel, 0.0, 1.0);
    // The rim is round: it looks far inwards at its very edge, and straight through where it ends.
    float bend = pow(1.0 - t, 2.4) * min(74.0, small * 1.5);
    float sigma = uFrost * mix(0.1, 1.0, smoothstep(0.0, 1.0, t));
    vec2 at = p - out_ * bend;
    vec3 glass = frosted(at, sigma, fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 0.5);
    if (t < 1.0) {
      vec2 split = out_ * bend * 0.09;
      float lod = max(log2(sigma * uRatio), 0.0);
      vec3 middle = sky(at, lod);
      glass += vec3(sky(at - split, lod).r - middle.r, 0.0, sky(at + split, lod).b - middle.b) * (1.0 - t);
    }
    glass = max(mix(vec3(dot(glass, LUMA)), glass, 1.35), 0.0);
    // Words lie on it: what is bright behind it is held back, what is black gets a little body.
    float light = dot(glass, LUMA);
    glass *= mix(0.92, 0.46, smoothstep(0.08, 0.75, light)) + 0.2 * (1.0 - t) * (1.0 - t);
    glass += vec3(0.036, 0.040, 0.052) + 0.035 * (1.0 - (p.y / uPane.w * 0.5 + 0.5));

    // Light from the upper left, and what comes through the glass at the far side.
    vec2 lamp = normalize(vec2(-0.55, -0.83));
    float facing = dot(out_, lamp), rim = max(facing, 0.0) * max(facing, 0.0) * 0.85 + max(-facing, 0.0) * max(-facing, 0.0) * 0.28 + 0.02;
    float line = (1.0 - smoothstep(0.0, 0.9, abs(d + 0.6))) * uEdge;
    // It dies away without a border of its own: rim and middle are one piece of glass.
    float glow = pow(1.0 - t, 2.6);
    // The very edge also mirrors what stands beside the pane.
    vec3 beside = sky(p + out_ * (8.0 + 26.0 * (1.0 - t)), 4.0);
    glass += (vec3(0.62) + beside * 0.8) * line * rim + (beside * 0.3 + 0.02) * glow * (0.35 + rim) * uEdge;
    float alpha = cover * uGain;
    gl_FragColor = vec4(glass * alpha, alpha);
  }`;

/** A corner of the page's own shape; without it the browser draws a circle. */
const POWER = CSS.supports('corner-shape', 'superellipse(1.25)') ? 2 ** 1.25 : 2;

export class Glass {
  private readonly picture = Object.assign(new FramebufferTexture(1, 1), { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
  private readonly uniforms = {
    uSky: { value: this.picture }, uPane: { value: new Vector4() }, uSize: { value: new Vector2() },
    uRatio: { value: 1 }, uRound: { value: 0 }, uPower: { value: POWER }, uFrost: { value: 1 }, uEdge: { value: 1 }, uGain: { value: 1 },
  };
  private readonly mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
    // The page counts downwards, which turns the pane over.
    side: DoubleSide,
  }));
  private readonly camera = new OrthographicCamera();
  private readonly size = new Vector2();

  /** `frost` is how far a pane scatters the light, in pixels of the page; `edge`, how much its rim catches; one that lies `over` another shows that one too. */
  constructor(private readonly panes: { on: string; frost: number; edge?: number; over?: boolean }[]) {
    this.mesh.frustumCulled = false;
    document.documentElement.classList.add('glazed');
  }

  draw(renderer: WebGLRenderer) {
    let copied = false;
    for (const { on: where, frost, edge = 1, over } of this.panes) for (const on of document.querySelectorAll<HTMLElement>(where)) {
      if (!on.checkVisibility({ visibilityProperty: true })) continue;
      const box = on.getBoundingClientRect(), { uniforms } = this;
      // It fades with whatever holds it.
      let gain = 1;
      for (let one: HTMLElement | null = on; one && one !== document.body; one = one.parentElement) gain *= Number(getComputedStyle(one).opacity);
      if (box.right < 0 || box.width < 2 || gain < 0.004) continue;
      if (!copied || over) { this.copy(renderer); copied = true; }
      uniforms.uPane.value.set(box.x + box.width / 2, box.y + box.height / 2, box.width / 2, box.height / 2);
      uniforms.uRound.value = Math.min(parseFloat(getComputedStyle(on).borderTopLeftRadius) || 0, box.width / 2, box.height / 2);
      uniforms.uFrost.value = frost;
      uniforms.uEdge.value = edge;
      uniforms.uGain.value = gain;
      renderer.render(this.mesh, this.camera);
    }
  }

  private copy(renderer: WebGLRenderer) {
    const { size, picture, uniforms } = this, gl = renderer.getContext() as WebGL2RenderingContext;
    renderer.getDrawingBufferSize(size);
    if (picture.image.width !== size.x || picture.image.height !== size.y) {
      picture.dispose();
      Object.assign(picture.image, { width: size.x, height: size.y });
      picture.needsUpdate = true;
    }
    renderer.copyFramebufferToTexture(picture);
    const { __webglTexture: texture } = renderer.properties.get(picture) as { __webglTexture: WebGLTexture };
    renderer.state.bindTexture(gl.TEXTURE_2D, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    renderer.state.unbindTexture();
    renderer.getSize(uniforms.uSize.value);
    uniforms.uRatio.value = renderer.getPixelRatio();
  }
}
