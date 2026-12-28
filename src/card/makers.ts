/** A pipeline as it can be told to another thread: with the text of its shaders in the place of what was made from them. */
export interface Order {
  groups: GPUBindGroupLayoutDescriptor[];
  vertex: { code: string; rest: Omit<GPUVertexState, 'module'> };
  fragment: { code: string; rest: Omit<GPUFragmentState, 'module'> };
  rest: Omit<GPURenderPipelineDescriptor, 'layout' | 'vertex' | 'fragment' | 'label'>;
}

/**
 * Safari holds up the page while it compiles, also when asked not to, and takes one shader after the other. Workers with
 * a device of their own compile side by side, and what they have compiled the page then gets at once.
 */
export class Makers {
  /** They go home after so long without work, in milliseconds, and free their memory. */
  private static readonly IDLE = 20_000;
  private readonly codes = new WeakMap<GPUShaderModule, string>();
  private readonly groups = new WeakMap<GPUBindGroupLayout, GPUBindGroupLayoutDescriptor>();
  private readonly layouts = new WeakMap<GPUPipelineLayout, GPUBindGroupLayoutDescriptor[]>();
  /** Everything that was ever ordered, so that nothing is made twice. */
  private readonly known = new Map<string, Promise<void>>();
  /** Each with the orders that it still has, and how much there is to read in them. */
  private readonly all: { worker: Worker; orders: { size: number; done: () => void }[] }[] = [];
  private readonly most = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1));
  private broken = false;
  private timer = 0;

  /** All of them get to work before there is anything to do: they take a while to begin. */
  constructor() {
    this.hire();
    this.rest();
  }

  /** Takes note of what a device is asked for, since nothing can be read from what it makes. */
  watch(device: GPUDevice) {
    const module = device.createShaderModule.bind(device), group = device.createBindGroupLayout.bind(device), layout = device.createPipelineLayout.bind(device);
    device.createShaderModule = (what) => { const made = module(what); this.codes.set(made, what.code); return made; };
    device.createBindGroupLayout = (what) => { const made = group(what); this.groups.set(made, what); return made; };
    device.createPipelineLayout = (what) => { const made = layout(what); this.layouts.set(made, [...what.bindGroupLayouts].map((one) => this.groups.get(one!)!)); return made; };
  }

  /** Resolves once a worker has compiled it, or none can. */
  make({ layout, vertex: { module: first, ...vertex }, fragment, label: _, ...rest }: GPURenderPipelineDescriptor): Promise<void> {
    const { module: second, ...others } = fragment!;
    return this.order({ groups: this.layouts.get(layout as GPUPipelineLayout)!, vertex: { code: this.codes.get(first)!, rest: vertex }, fragment: { code: this.codes.get(second)!, rest: others }, rest });
  }
  order(order: Order): Promise<void> {
    const name = JSON.stringify(order);
    let made = this.known.get(name);
    if (!made) {
      made = new Promise((done) => { if (this.broken) done(); else this.give(order, done); });
      this.known.set(name, made);
      // For `scripts/shaders.mjs`.
      if (import.meta.env.DEV) dispatchEvent(new CustomEvent('ordered', { detail: name }));
    }
    return made;
  }

  /** Goes at once to whoever has the least to do: the page is too busy at first to hand them out one by one. */
  private give(order: Order, done: () => void) {
    clearTimeout(this.timer);
    this.hire();
    const work = ({ orders }: Makers['all'][number]) => orders.reduce((sum, { size }) => sum + size, 0), free = this.all.reduce((a, b) => (work(b) < work(a) ? b : a));
    free.orders.push({ size: order.vertex.code.length + order.fragment.code.length, done });
    free.worker.postMessage(order);
  }
  private rest() {
    if (this.all.every(({ orders }) => !orders.length)) this.timer = window.setTimeout(() => { for (const { worker } of this.all.splice(0)) worker.terminate(); }, Makers.IDLE);
  }
  private hire() {
    while (this.all.length < this.most) {
      const one: Makers['all'][number] = { worker: new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' }), orders: [] };
      one.worker.onmessage = () => { one.orders.shift()?.done(); this.rest(); };
      // Then the page compiles all by itself.
      one.worker.onerror = () => {
        this.broken = true;
        for (const { worker, orders } of this.all.splice(0)) { worker.terminate(); for (const { done } of orders) done(); }
      };
      this.all.push(one);
    }
  }
}

/** For Safari only; the others compile beside the drawing by themselves. */
export const makers = navigator.vendor.startsWith('Apple') ? new Makers() : null;
