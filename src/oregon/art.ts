/** Scene keys the pixel renderer understands. Kept DOM-free so event data and tests can import it. */
export const ART_KEYS = [
  'river', 'ferry', 'trail', 'mountains', 'snow', 'town', 'city', 'campfire', 'desert', 'motel', 'forest', 'storm', 'grave', 'animals', 'bison', 'geese',
  'casino', 'gas', 'playa', 'smoke', 'corn', 'mall', 'sasquatch', 'coast', 'waterpark', 'traffic', 'farm', 'billboard', 'office', 'party', 'suburb', 'hotspring',
] as const;
export type ArtKey = (typeof ART_KEYS)[number];
