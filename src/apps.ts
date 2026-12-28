import { onLanguage, t } from './i18n';
import { sign } from './icons';
import { pick } from './ui';

type Device = 'mac' | 'tablet' | 'phone' | 'tv';
/** Where the app for each can be had (`data/apps.json`); written in by `vite.config.ts`. Without an address it is announced as coming: Apple's own badges are only for what can be had there. */
declare const APPS: { key: Device; url: string | null }[];
/** Names of products are the same in every language. */
const DEVICES = { mac: ['Mac', 'screen'], tablet: ['iPad', 'tablet'], phone: ['iPhone', 'phone'], tv: ['Apple TV', 'tv'] } as const;
/** Whether this page is itself inside one of them. */
export const inApp = 'haruka' in window;

/** The apps in the menu, and the one for this device in the corner once the first hint has gone. */
export function offerApps(open: () => void) {
  document.body.classList.toggle('in-app', inApp);
  if (inApp) return;
  const touch = matchMedia('(pointer: coarse)').matches, here = APPS.find(({ key }) => key === (touch ? 'phone' : 'mac'))!;
  const show = () => {
    pick('#apps div').replaceChildren(...APPS.map(({ key, url }) => {
      const [name, icon] = DEVICES[key], one = document.createElement(url ? 'a' : 'p'), words = document.createElement('span');
      if (url) Object.assign(one, { href: url });
      words.append(name, ...(url ? [] : [Object.assign(document.createElement('small'), { textContent: t.apps.soon })]));
      one.append(sign(icon), words);
      return one;
    }));
  };
  show();
  onLanguage(show);
  pick('#get').hidden = !here.url;
  pick('#get').onclick = open;
}
