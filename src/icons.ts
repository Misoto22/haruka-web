import { siArxiv, siCreativecommons, siGithub, siGooglechrome, siOpenstreetmap, siThreedotjs, siWikimediacommons, siWikipedia, siX } from 'simple-icons';

/** Our own drawings. NASA allows nobody else to use its insignia, so space agencies get a probe. */
const PROBE = 'M9 8h6v9H9zM.5 8.500h3.200v8H.500zM4.500 8.500h3.200v8H4.500zM16.300 8.500h3.200v8h-3.200zM20.300 8.500h3.200v8h-3.200zM7.500 11.900h9v1.200h-9zM6.500 2.500h11a5.500 4 0 0 1-11 0zM11.300 6h1.400v2.500h-1.400zM10.500 18h3l1.500 3.500H9z';
const STAR = 'M12 1.5c.9 6.2 3.4 9.4 10.5 10.5C15.400 13.100 12.900 16.300 12 22.500 11.100 16.300 8.600 13.100 1.500 12 8.600 10.900 11.100 7.700 12 1.500z';
const ORBIT = 'M12 8.200a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600zM12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 1.400a9.100 9.100 0 1 1 0 18.200 9.100 9.100 0 0 1 0-18.200z';

/** Signs of our own controls, drawn as lines on a field of 24. */
const SIGNS = {
  full: 'M4 9V7.500A3.500 3.500 0 0 1 7.500 4H9M15 4h1.500A3.500 3.500 0 0 1 20 7.500V9M20 15v1.500a3.500 3.500 0 0 1-3.500 3.500H15M9 20H7.500A3.500 3.500 0 0 1 4 16.500V15', window: 'M9 4v1.500A3.500 3.500 0 0 1 5.500 9H4M20 9h-1.500A3.500 3.500 0 0 1 15 5.500V4M15 20v-1.500a3.500 3.500 0 0 1 3.500-3.500H20M4 15h1.500A3.500 3.500 0 0 1 9 18.500V20',
  rewind: 'M4.500 5v5h5M4.900 10a8 8 0 1 1-.7 4.500M12 8v4.500l3 1.800',
  globe: 'M12 6.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11M7.100 14.500C3.800 16.700 1.900 18.500 2.400 19.300c.8 1.200 6-1 11.600-4.900S23.400 6.500 22.500 5.300c-.6-.8-3-.1-6.300 1.500',
  sheets: 'M10.600 4.200 4.700 7.100a1 1 0 0 0 0 1.800l5.900 2.900a3.200 3.200 0 0 0 2.800 0l5.900-2.900a1 1 0 0 0 0-1.800l-5.900-2.900a3.200 3.200 0 0 0-2.800 0M4 12.400l6.600 3.300a3.200 3.200 0 0 0 2.800 0l6.600-3.300M4 16.400l6.600 3.300a3.200 3.200 0 0 0 2.800 0l6.600-3.300', bars: 'M4 10v4M8 6.500v11M12 9v6M16 4v16M20 9.500v5',
  knobs: 'M3.500 7.500h9M17.500 7.500h3M3.500 16.500h3M11.500 16.500h9M12.500 7.500a2.500 2.500 0 1 0 5 0 2.500 2.500 0 0 0-5 0M6.500 16.500a2.500 2.500 0 1 0 5 0 2.500 2.500 0 0 0-5 0', lens: 'M10.500 4.500a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 15l5 5',
  world: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M3.500 12h17M12 3.500c2.600 2.400 3.800 5.200 3.800 8.500s-1.200 6.100-3.800 8.500c-2.600-2.400-3.800-5.200-3.800-8.500s1.200-6.100 3.800-8.500', screen: 'M6.500 4.500h11a3 3 0 0 1 3 3V13a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V7.500a3 3 0 0 1 3-3M9 20h6M12 16v4', book: 'M8 4h8.500A2.500 2.500 0 0 1 19 6.500v11a2.500 2.500 0 0 1-2.500 2.500H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3M5 17a3 3 0 0 1 3-3h11M9.500 8h5', save: 'M12 4v11M7.500 10.500 12 15l4.500-4.500M4.500 19.500h15',
  phone: 'M9.500 2.800h5a2.700 2.700 0 0 1 2.700 2.700v13a2.700 2.700 0 0 1-2.700 2.700h-5a2.700 2.700 0 0 1-2.700-2.700v-13a2.700 2.700 0 0 1 2.700-2.700M11 5.300h2',
  tablet: 'M8.500 3.500h7a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3M11 17.500h2', tv: 'M6.500 5h11a3 3 0 0 1 3 3v5.500a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3M8.500 20h7',
  soft: 'M4 9.700v4.600h3L11.500 18V6L7 9.700zM15 9.700a3.400 3.400 0 0 1 0 4.600', loud: 'M3 9.700v4.600h3L10.500 18V6L6 9.700zM14 9.700a3.400 3.400 0 0 1 0 4.600M16.700 7.200a7 7 0 0 1 0 9.600M19.400 4.700a10.500 10.500 0 0 1 0 14.600',
  words: 'M8 4.500h8.500A2.500 2.500 0 0 1 19 7v12.500H8A2.500 2.500 0 0 1 5.500 17V7A2.500 2.500 0 0 1 8 4.500M5.500 17A2.500 2.500 0 0 1 8 14.500h11M9.500 8.500h5.500', heart: 'M12 19.300C7.200 15.900 4 12.900 4 9.300A4.200 4.200 0 0 1 12 7.600a4.200 4.200 0 0 1 8 1.700c0 3.600-3.200 6.600-8 10',
  menu: 'M3 7h18M3 12h18M3 17h11', cross: 'M6 6l12 12M18 6 6 18', previous: 'M17.300 7.300 10.500 11.200a.9.9 0 0 0 0 1.600l6.800 3.900a.9.9 0 0 0 1.300-.8V8.100a.9.9 0 0 0-1.300-.8M6.500 7v10', next: 'M6.700 7.300l6.800 3.900a.9.9 0 0 1 0 1.600l-6.800 3.900a.9.9 0 0 1-1.300-.8V8.100a.9.9 0 0 1 1.300-.8M17.500 7v10',
  play: 'M10 6.700l7.500 4.500a.95.95 0 0 1 0 1.600L10 17.300a1 1 0 0 1-1.500-.8v-9a1 1 0 0 1 1.500-.8', pause: 'M9 6.500v11M15 6.500v11', back: 'M14 6.500 8.500 12l5.500 5.500', forth: 'M10 6.500l5.500 5.500-5.500 5.500' };
export function sign(name: keyof typeof SIGNS): SVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.classList.add('sign', name);
  path.setAttribute('d', SIGNS[name]);
  icon.append(path);
  return icon;
}
for (const node of document.querySelectorAll<HTMLElement>('[data-icon]')) node.prepend(sign(node.dataset.icon as keyof typeof SIGNS));

const BRANDS: [RegExp, string][] = [
  [/^https:\/\/x\.com/, siX.path], [/chromeexperiments/, siGooglechrome.path], [/creativecommons/, siCreativecommons.path],
  [/openstreetmap/, siOpenstreetmap.path], [/wikipedia\.org/, siWikipedia.path], [/commons\.wikimedia/, siWikimediacommons.path], [/arxiv\.org/, siArxiv.path], [/threejs/, siThreedotjs.path], [/github\.com/, siGithub.path],
  [/nasa\.gov|usgs\.gov|nationalmap\.gov|nasa-gibs|stsci\.edu|esahubble|s2maps|celestrak/, PROBE], [/astronexus|stellarium|globular/i, STAR],
];

/** The sign of the site that an address leads to. */
export const brandOf = (url: string) => BRANDS.find(([site]) => site.test(url))?.[1] ?? ORBIT;
export function brand(url: string): SVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', brandOf(url));
  icon.append(path);
  return icon;
}

/** A link, with the sign of the site it leads to unless told otherwise. */
export function sourceLink(text: string, url: string, signed = true): HTMLAnchorElement {
  const link = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noreferrer', className: 'source-link' });
  link.append(Object.assign(document.createElement('span'), { textContent: text }));
  if (signed) link.prepend(brand(url));
  return link;
}
