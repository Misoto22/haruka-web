import { inApp } from './apps';
import { language } from './i18n';

/**
 * Tells the site where a visitor comes from and what is used, so that it can be added up (`server/`). Nothing is kept on the device, nobody
 * is recognised, and copies of this page elsewhere tell nothing. `pnpm visits` shows the sums.
 */
declare const SITE: string;
const FROM: [string, RegExp][] = [
  ['x', /(^|\.)(t\.co|x\.com|twitter\.com)$/], ['instagram', /(^|\.)instagram\.com$/], ['threads', /(^|\.)threads\.(net|com)$/], ['facebook', /(^|\.)(facebook\.com|fb\.me)$/],
  ['xiaohongshu', /(^|\.)(xiaohongshu\.com|xhslink\.com|rednote\.com)$/], ['weibo', /(^|\.)weibo\.(com|cn)$/], ['wechat', /(^|\.)weixin\.qq\.com$/], ['douyin', /(^|\.)douyin\.com$/],
  ['tiktok', /(^|\.)tiktok\.com$/], ['zhihu', /(^|\.)zhihu\.com$/], ['bilibili', /(^|\.)(bilibili\.com|b23\.tv)$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/], ['reddit', /(^|\.)reddit\.com$/],
  ['hackernews', /^news\.ycombinator\.com$/], ['github', /(^|\.)github\.(com|io)$/], ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['producthunt', /(^|\.)producthunt\.com$/],
  ['google', /(^|\.)google\.[a-z.]+$/], ['bing', /(^|\.)bing\.com$/], ['baidu', /(^|\.)baidu\.com$/], ['duckduckgo', /(^|\.)duckduckgo\.com$/],
];
/** Apps that open links in a window of their own often say nothing of where the link stood, but name themselves. */
const APPS_OF: [string, RegExp][] = [
  ['xiaohongshu', /xhs|xiaohongshu|rednote/i], ['instagram', /Instagram/], ['threads', /Barcelona/], ['facebook', /FBA[NV]/], ['wechat', /MicroMessenger/], ['weibo', /Weibo/i],
  ['douyin', /aweme/i], ['tiktok', /musical_ly|TikTok|BytedanceWebview/i], ['x', /Twitter/], ['zhihu', /ZhihuHybrid/i], ['bilibili', /BiliApp/i], ['linkedin', /LinkedInApp/],
];

/** A name written into the link comes first (`haruka.pro/?from=instagram`), then the page it stood on, then the app. */
function sourceOf(): string {
  const asked = new URLSearchParams(location.search), named = (asked.get('from') ?? asked.get('utm_source') ?? '').toLowerCase();
  if (/^[\w.-]{1,40}$/.test(named)) return named;
  const app = APPS_OF.find(([, sign]) => sign.test(navigator.userAgent))?.[0];
  let host = '';
  try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch { /* Came without one. */ }
  if (!host || host === location.hostname) return app ?? 'direct';
  return FROM.find(([, sign]) => sign.test(host))?.[0] ?? host.slice(0, 40);
}

const on = import.meta.env.PROD && !inApp && location.origin === SITE && !(navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl;
const source = sourceOf(), touch = matchMedia('(pointer: coarse)').matches;
const device = !touch ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
/** Each once per visit. */
const told = new Set<string>();
let waiting: [string, string][] = [], stayed = 0, since = performance.now();

function send() {
  if (waiting.length) navigator.sendBeacon('/api/visit', JSON.stringify({ source, device, language, events: waiting }));
  waiting = [];
}
export function count(event: 'visit' | 'stay' | 'place' | 'use', detail: string) {
  if (!on || told.has(`${event} ${detail}`)) return;
  told.add(`${event} ${detail}`);
  waiting.push([event, detail]);
  if (waiting.length >= 40) send();
}

let begun = false;
/** Called when the page stands, and only counts then once; `place` is where the visit begins. */
export function begin(place: string) {
  if (begun) return;
  begun = true;
  // The mark has done its work, and a link that is passed on should not carry it.
  const url = new URL(location.href);
  for (const name of ['from', 'utm_source', 'utm_medium', 'utm_campaign']) url.searchParams.delete(name);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  if (!on) return;
  count('visit', place);
  send();
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { since = performance.now(); return; }
    stayed += (performance.now() - since) / 1000;
    // Each step that was reached, so that later sums say how many stayed at least that long.
    for (const least of [10, 30, 120, 600]) if (stayed >= least) count('stay', `${least}s`);
    send();
  });
}
