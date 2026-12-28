import { cardOf } from './card/which';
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
  uniform sampler2D uSky; uniform vec4 uFrom, uPane; uniform vec2 uSize; uniform float uRatio, uRound, uPower, uFrost, uGain, uEdge;
  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
  float shape(vec2 p) {
    vec2 q = abs(p) - uPane.zw + uRound;
    vec2 corner = max(q, 0.0);
    return min(max(q.x, q.y), 0.0) + pow(pow(corner.x, uPower) + pow(corner.y, uPower), 1.0 / uPower) - uRound;
  }
  vec3 sky(vec2 p, float lod) { vec2 at = (uPane.xy + p - uFrom.xy) / uFrom.zw; return textureLod(uSky, vec2(at.x, 1.0 - at.y), lod).rgb; }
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
  /** Whether it looks at the picture (`edges.ts`). The one for old browsers does not. */
  static readonly looks: boolean = true;
  /** What lies behind each pane: only that piece of the picture is copied, as the whole of it on a large screen would take longer than all the panes. */
  private readonly pieces: FramebufferTexture[] = [];
  private readonly uniforms = {
    uSky: { value: null as FramebufferTexture | null }, uFrom: { value: new Vector4() }, uPane: { value: new Vector4() }, uSize: { value: new Vector2() },
    uRatio: { value: 1 }, uRound: { value: 0 }, uPower: { value: POWER }, uFrost: { value: 1 }, uEdge: { value: 1 }, uGain: { value: 1 },
  };
  private readonly mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
    // The page counts downwards, which turns the pane over.
    side: DoubleSide,
    // It is flat, so drawing its back and then its front would do the same work twice.
    forceSinglePass: true,
  }));
  private readonly camera = new OrthographicCamera();
  private readonly size = new Vector2();

  /** `frost` is how far a pane scatters the light, in pixels of the page; `edge`, how much its rim catches; one that lies `over` another shows that one too. */
  constructor(private readonly panes: { on: string; frost: number; edge?: number; over?: boolean }[]) {
    this.mesh.frustumCulled = false;
    document.documentElement.classList.add('glazed');
  }

  draw(renderer: WebGLRenderer) {
    const seen: { box: DOMRect; round: number; gain: number; frost: number; edge: number; over?: boolean }[] = [];
    for (const { on: where, frost, edge = 1, over } of this.panes) for (const on of document.querySelectorAll<HTMLElement>(where)) {
      if (!on.checkVisibility({ visibilityProperty: true })) continue;
      const box = on.getBoundingClientRect();
      if (box.right < 0 || box.width < 2) continue;
      // It fades with whatever holds it.
      let gain = 1;
      for (let one: HTMLElement | null = on; one && one !== document.body; one = one.parentElement) {
        const { opacity, overflowY, maskImage } = getComputedStyle(one);
        gain *= Number(opacity);
        // What has scrolled out of its list is cut off there, and its glass goes with it.
        if (one === on || !/auto|scroll/.test(overflowY) || one.scrollHeight <= one.clientHeight) continue;
        const { top, bottom } = one.getBoundingClientRect(), end = maskImage === 'none' ? bottom : bottom - 20;
        gain *= Math.max(0, Math.min(1, (Math.min(box.bottom, end) - Math.max(box.top, top)) / box.height)) ** 2;
      }
      if (gain < 0.004) continue;
      seen.push({ box, round: Math.min(parseFloat(getComputedStyle(on).borderTopLeftRadius) || 0, box.width / 2, box.height / 2), gain, frost, edge, over });
    }
    const { uniforms } = this;
    renderer.getSize(uniforms.uSize.value);
    uniforms.uRatio.value = renderer.getPixelRatio();
    // All of them are copied before the first is drawn, so that the picture is finished once and not again for each.
    const from = seen.map(({ box, frost, over }, i) => (over ? null : this.copy(renderer, i, box, frost)));
    seen.forEach(({ box, round, gain, frost, edge }, i) => {
      uniforms.uFrom.value.copy(from[i] ?? this.copy(renderer, i, box, frost));
      uniforms.uSky.value = this.pieces[i];
      uniforms.uPane.value.set(box.x + box.width / 2, box.y + box.height / 2, box.width / 2, box.height / 2);
      uniforms.uRound.value = round;
      uniforms.uFrost.value = frost;
      uniforms.uEdge.value = edge;
      uniforms.uGain.value = gain;
      renderer.render(this.mesh, this.camera);
    });
  }

  /** Keeps what a pane shows, with as much around it as its rim and its frost reach. Returns where that lies on the page. */
  private copy(renderer: WebGLRenderer, i: number, box: DOMRect, frost: number): Vector4 {
    const { size } = this, ratio = renderer.getPixelRatio(), around = 64 + 2 * frost;
    renderer.getDrawingBufferSize(size);
    // In steps, or a pane that grows would need a new texture for every picture.
    const long = (side: number, most: number) => Math.min(most, Math.ceil(((side + 2 * around) * ratio) / 64) * 64);
    const width = long(box.width, size.x), height = long(box.height, size.y);
    const x = Math.round(Math.min(Math.max(0, (box.x - around) * ratio), size.x - width)), y = Math.round(Math.min(Math.max(0, (box.y - around) * ratio), size.y - height));
    const piece = this.pieces[i] ??= Object.assign(new FramebufferTexture(1, 1), { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
    if (piece.image.width !== width || piece.image.height !== height) {
      piece.dispose();
      Object.assign(piece.image, { width, height });
      piece.needsUpdate = true;
    }
    // The graphics card counts upwards.
    renderer.copyFramebufferToTexture(piece, new Vector2(x, size.y - y - height));
    if (cardOf(renderer)) return new Vector4(x, y, width, height).divideScalar(ratio);
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const { __webglTexture: texture } = renderer.properties.get(piece) as { __webglTexture: WebGLTexture };
    renderer.state.bindTexture(gl.TEXTURE_2D, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    renderer.state.unbindTexture();
    return new Vector4(x, y, width, height).divideScalar(ratio);
  }
}
