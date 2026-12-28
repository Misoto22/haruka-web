/**
 * Smooth edges without the browser's own. With those, every look at the unfinished picture, which the glass takes, makes the
 * graphics card write all samples of all pixels to memory and read them back. Here the picture is drawn with four samples
 * into a buffer of ours, finished once, and the glass is laid over the finished one.
 *
 * Whoever draws to the page (framebuffer `null`) draws into that buffer instead, until `finish` is called.
 */
export class Edges {
  private readonly buffer: WebGLFramebuffer;
  private readonly bind: WebGL2RenderingContext['bindFramebuffer'];
  private readonly colour: WebGLRenderbuffer;
  private readonly depth: WebGLRenderbuffer;
  private width = 0;
  private height = 0;
  /** Whether drawing to the page goes to the buffer. */
  private aside = true;
  private tried = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.buffer = gl.createFramebuffer();
    this.colour = gl.createRenderbuffer();
    this.depth = gl.createRenderbuffer();
    this.bind = gl.bindFramebuffer.bind(gl);
    const list = gl.drawBuffers.bind(gl);
    let page = true;
    gl.bindFramebuffer = (target, framebuffer) => {
      page = !framebuffer;
      this.bind(target, framebuffer ?? (this.aside ? this.buffer : null));
    };
    // The page is drawn to by another name than a buffer; both begin with the right one.
    gl.drawBuffers = (names) => { if (!(page && this.aside)) list(names); };
  }

  /** In pixels of the screen. */
  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    const { gl } = this, samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    Object.assign(this, { width, height });
    for (const [what, format] of [[this.colour, gl.RGBA8], [this.depth, gl.DEPTH_COMPONENT24]] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, what);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const before = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    this.bind(gl.FRAMEBUFFER, this.buffer);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    this.bind(gl.FRAMEBUFFER, before);
  }

  /** Before the first thing of a picture is drawn. */
  begin() {
    if (this.aside) return;
    this.aside = true;
    this.bind(this.gl.FRAMEBUFFER, this.buffer);
  }

  /** Brings the picture to the page. What is drawn from here on lies over it, with the edges it has. */
  finish() {
    const { gl, width, height } = this;
    this.aside = false;
    this.bind(gl.READ_FRAMEBUFFER, this.buffer);
    this.bind(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // Nobody needs the samples again.
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    this.bind(gl.FRAMEBUFFER, null);
    if (this.tried) return;
    this.tried = true;
    const error = gl.getError();
    if (error) console.warn(`the picture could not be brought to the page (${error})`);
  }
}
