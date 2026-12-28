import { drawn } from './glass';
import { tried } from './pace';

/**
 * For the time in which the page is fitted to televisions: a small line at the top of Samsung's says how fast it runs, so that a
 * photograph of the screen tells what holds it up. It sends nothing.
 */
export function gauge() {
  if (!/Tizen/.test(navigator.userAgent)) return;
  const line = document.createElement('div'), ask = window.requestAnimationFrame.bind(window);
  line.setAttribute('style', 'position:fixed;z-index:99;left:50%;top:6px;transform:translateX(-50%);padding:4px 12px;border-radius:12px;background:#000;color:#9fb;font:16px monospace;white-space:nowrap;pointer-events:none');
  document.body.appendChild(line);
  let work = 0, from = performance.now();
  // What the program itself takes of each picture.
  window.requestAnimationFrame = (run) => ask((stamp) => {
    const began = performance.now();
    run(stamp);
    work += performance.now() - began;
  });
  setInterval(() => {
    const now = performance.now(), pictures = drawn.count, sky = document.querySelector<HTMLCanvasElement>('#sky')!, gl = sky.getContext('webgl2'), names = gl?.getExtension('WEBGL_debug_renderer_info');
    const steps = Object.entries(tried).map(([name, all]) => `${name} ${Array.from(all, ([lines, ms]) => `${lines}:${Math.round(ms)}`).join(' ')}`).join(' | ');
    line.textContent = `${(pictures * 1000 / (now - from)).toFixed(1)} fps | js ${(work / Math.max(1, pictures)).toFixed(0)} ms | ${sky.width}x${sky.height} | ${steps} | ${names ? gl!.getParameter(names.UNMASKED_RENDERER_WEBGL) : ''} | ${navigator.hardwareConcurrency} cores`;
    work = drawn.count = 0;
    from = now;
  }, 2000);
}
