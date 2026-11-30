import type { Listing } from '../../scripts/listing';

/** The catalog listing: the installer gives the view of places and, optionally, basemaps. */
export const listing: Listing = {
  key: 'partnertest.places',
  name: { nb: 'Steder', nn: 'Stader', en: 'Places' },
  summary: {
    nb: 'Et kart over steder, publisert av en partner',
    nn: 'Eit kart over stader, publisert av ein partnar',
    en: 'A map of places, published by a partner',
  },
  inputs: {
    places: { kind: 'view' },
    basemaps: { kind: 'basemap', many: true, required: false },
  },
  access: {
    places: { input: 'places' },
    basemaps: { input: 'basemaps' },
  },
};
