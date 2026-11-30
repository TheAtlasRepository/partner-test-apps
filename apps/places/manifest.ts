/** `public/app.json`, which `bun run manifests` writes. */
export const manifest = {
  manifestVersion: 1,
  name: 'Places',
  entry: 'index.html',
  access: {
    places: { resource: 'view', verbs: ['read'] },
    basemaps: { resource: 'basemap', many: true, verbs: ['read'] },
  },
  config: { type: 'object', properties: {}, additionalProperties: false },
  connect: ['https://cache.kartverket.no'],
  browserPermissions: [],
  immutable: ['assets/'],
  iconName: 'map',
  tint: 'green',
  summary: {
    nb: 'Et kart over steder, publisert av en partner',
    nn: 'Eit kart over stader, publisert av ein partnar',
    en: 'A map of places, published by a partner',
  },
} as const;
