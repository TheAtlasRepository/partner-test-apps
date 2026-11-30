/** What each app's `listing.ts` declares; `productJson` turns it into the archive's `product.json`. */

type Text = Readonly<Partial<Record<'en' | 'nb' | 'nn', string>>>;

export type Input = Readonly<{ kind: string; many?: boolean; required?: boolean }>;
/** One of the listing's inputs, or one of its own outputs, such as a resource type it carries. */
export type Source = Readonly<{ input: string } | { output: string }>;

export type Listing = Readonly<{
  /** `partnertest.<name>`: the publisher's label and the listing's name. */
  key: string;
  name: Text;
  summary: Text;
  inputs: Readonly<Record<string, Input>>;
  /**
   * The resource types it carries, by output key: each is the app's
   * `types/<key>/`, with `type.json` and each version's `N.schema.json` and
   * `N.guide.md`, packed as the archive's `types/<key>/`.
   */
  types?: readonly string[];
  /** What each of the bundle's access entries reads. */
  access: Readonly<Record<string, Source>>;
}>;

export type Release = Readonly<{
  /** `YYYY.MM.N`, the release's ID and every listing version's. */
  id: string;
  /** The oldest release an installation may upgrade from to this one. */
  upgradeFrom: string;
  /** The platform releases the apps run on, as a hub range. */
  platform: string;
}>;

export const product = 'partner-test-apps';
export const publisher = 'Partner Test';

/** The access entries of an app's `manifest.ts`, as `productJson` needs them. */
export type AccessEntries = Readonly<
  Record<string, Readonly<{ resource?: string; kind?: string; typed?: boolean; many?: boolean }>>
>;

/**
 * What each access entry reads, as the catalog checks it: a list for an entry
 * the bundle declares `many`, one source otherwise.
 */
export function accessSources(listing: Listing, entries: AccessEntries): Record<string, Source | Source[]> {
  return Object.fromEntries(
    Object.entries(listing.access).map(([name, source]) => [
      name,
      entries[name]?.many ? [source] : source,
    ]),
  );
}

export function productJson(
  listing: Listing,
  entries: AccessEntries,
  release: Release,
  bundle: string,
): unknown {
  const types = listing.types ?? [];
  return {
    manifestVersion: 1,
    listing: listing.key,
    version: release.id,
    upgradeFrom: release.upgradeFrom,
    name: listing.name,
    summary: listing.summary,
    publisher,
    modes: ['production', 'bootstrap'],
    modules: types.length > 0 ? ['apps', 'customtypes'] : ['apps'],
    inputs: listing.inputs,
    outputs: {
      ...Object.fromEntries(types.map((key) => [key, { kind: 'resource_type' }])),
      app: { kind: 'app', bundle: `bundles/${bundle}.tar`, access: accessSources(listing, entries) },
    },
  };
}
