/** The stars that have words and an address of their own, by the names that the catalogue has for them. */
export const FAMOUS = {
  proxima: 'Proxima Centauri', sirius: 'Sirius', vega: 'Vega', arcturus: 'Arcturus', aldebaran: 'Aldebaran',
  polaris: 'Polaris', antares: 'Antares', betelgeuse: 'Betelgeuse', rigel: 'Rigel', deneb: 'Deneb',
} as const;
export type Famous = keyof typeof FAMOUS;
const byName = new Map(Object.entries(FAMOUS).map(([key, latin]) => [latin as string, key as Famous]));
export const famousOf = (latin: string): Famous | undefined => byName.get(latin);
