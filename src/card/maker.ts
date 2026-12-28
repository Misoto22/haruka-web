/**
 * Compiles shaders where nobody waits for them. What it makes is of no use to the page, but the system keeps the outcome,
 * and the page gets the same within a moment afterwards.
 */
import type { Order } from './makers';

const SIZE = 16;
const device = navigator.gpu.requestAdapter().then((adapter) => adapter!.requestDevice());
const modules = new Map<string, GPUShaderModule>();

/** Safari finishes a shader only when something is drawn with it, so it draws a little of nothing on a small picture. */
function draw(card: GPUDevice, pipeline: GPURenderPipeline, { groups, vertex, fragment, rest: { primitive, depthStencil, multisample } }: Order, layouts: GPUBindGroupLayout[]) {
  const things: (GPUTexture | GPUBuffer)[] = [], keep = <T extends GPUTexture | GPUBuffer>(one: T) => { things.push(one); return one; };
  const sheet = (format: GPUTextureFormat) => keep(card.createTexture({ size: [SIZE, SIZE], format, sampleCount: multisample?.count ?? 1, usage: GPUTextureUsage.RENDER_ATTACHMENT })).createView();
  const pictureFor = ({ sampleType, viewDimension = '2d' }: GPUTextureBindingLayout) => keep(card.createTexture({
    size: [1, 1, viewDimension === 'cube' ? 6 : 1], dimension: viewDimension === '3d' ? '3d' : '2d', format: sampleType === 'depth' ? 'depth32float' : 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING,
  })).createView({ dimension: viewDimension });
  const pen = card.createCommandEncoder(), pass = pen.beginRenderPass({
    colorAttachments: [...fragment.rest.targets].map((target) => target && { view: sheet(target.format), loadOp: 'clear', storeOp: 'store' }),
    depthStencilAttachment: depthStencil && { view: sheet(depthStencil.format), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  pass.setPipeline(pipeline);
  groups.forEach(({ entries }, n) => {
    const all = [...entries];
    pass.setBindGroup(n, card.createBindGroup({
      layout: layouts[n],
      entries: all.map(({ binding, buffer, texture, sampler }) => ({
        binding, resource: buffer ? { buffer: keep(card.createBuffer({ size: 1 << 16, usage: GPUBufferUsage.UNIFORM })) } : texture ? pictureFor(texture) : card.createSampler(sampler!.type === 'comparison' ? { compare: 'less' } : {}),
      })),
    }), all.filter(({ buffer }) => buffer?.hasDynamicOffset).map(() => 0));
  });
  [...vertex.rest.buffers ?? []].forEach((buffer, n) => { if (buffer) pass.setVertexBuffer(n, keep(card.createBuffer({ size: buffer.arrayStride * 4 + 64, usage: GPUBufferUsage.VERTEX }))); });
  pass.draw(primitive?.topology === 'triangle-strip' ? 4 : 3);
  pass.end();
  card.queue.submit([pen.finish()]);
  return card.queue.onSubmittedWorkDone().finally(() => { for (const one of things) one.destroy(); });
}

async function make(order: Order) {
  try {
    const card = await device, moduleOf = (code: string) => { let one = modules.get(code); if (!one) modules.set(code, one = card.createShaderModule({ code })); return one; };
    const { groups, vertex, fragment, rest } = order, layouts = groups.map((group) => card.createBindGroupLayout(group));
    const pipeline = await card.createRenderPipelineAsync({
      ...rest, layout: card.createPipelineLayout({ bindGroupLayouts: layouts }),
      vertex: { ...vertex.rest, module: moduleOf(vertex.code) }, fragment: { ...fragment.rest, module: moduleOf(fragment.code) },
    });
    await draw(card, pipeline, order, layouts);
  } catch { /* The page tries it itself, and tells what is wrong. */ }
  postMessage(null);
}

/** One after the other. */
let last = Promise.resolve();
addEventListener('message', ({ data }: MessageEvent<Order>) => { last = last.then(() => make(data)); });
