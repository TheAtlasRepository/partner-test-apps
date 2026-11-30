/**
 * Packs each built app into its listing version's archive and writes the
 * content release the hub ingests:
 *
 *   out/bundles/<app>.tar          the bundle, exactly as it would be uploaded
 *   out/listings/<key>.tar         product.json, bundles/<app>.tar and the
 *                                  types/<key>/ of each resource type it carries
 *   out/release.json               the release manifest
 *
 * `bun run build` first. `--registry <host>` names the registry the archives
 * are pushed to, which the release's listing references carry;
 * `--commit <sha>` the commit it was built from (default: HEAD).
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { productJson, product, type AccessEntries, type Listing, type Release } from './listing';
import { apps } from './manifests';
import { filesIn, sha256, tar } from './tar';

const root = join(import.meta.dir, '..');
const out = join(root, 'out');

const { values } = parseArgs({
  options: { registry: { type: 'string' }, commit: { type: 'string' } },
});

const registry = values.registry ?? 'registry.invalid';
const commit =
  values.commit ?? (await Bun.$`git -C ${root} rev-parse HEAD`.quiet().text()).trim();
// The commit's time, so packing the same commit again writes the same manifest,
// which the hub takes again; a new time would be another release under the same ID.
const committedAt = new Date(
  (await Bun.$`git -C ${root} show -s --format=%cI ${commit}`.quiet().text()).trim(),
)
  .toISOString()
  .replace(/\.\d{3}Z$/, 'Z');
const release = JSON.parse(await readFile(join(root, 'release.json'), 'utf8')) as Release;

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'bundles'), { recursive: true });
await mkdir(join(out, 'listings'), { recursive: true });

const bundles: { name: string; digest: string; families: Record<string, number>; interface: null }[] = [];
const listings: { key: string; digest: string; reference: string }[] = [];

for (const app of await apps()) {
  const { listing } = (await import(join(root, 'apps', app, 'listing.ts'))) as { listing: Listing };
  const { manifest: appManifest } = (await import(join(root, 'apps', app, 'manifest.ts'))) as {
    manifest: { access: AccessEntries };
  };
  const files = await filesIn(join(root, 'apps', app, 'dist'));
  if (!files.some((file) => file.path === 'app.json')) {
    throw new Error(`apps/${app}/dist has no app.json; run \`bun run build\` first`);
  }
  const bundle = tar(files);
  await writeFile(join(out, 'bundles', `${app}.tar`), bundle);
  bundles.push({ name: app, digest: sha256(bundle), families: {}, interface: null });

  const manifest = new TextEncoder().encode(`${JSON.stringify(productJson(listing, appManifest.access, release, app), null, 2)}\n`);
  const types = await Promise.all(
    (listing.types ?? []).map(async (key) =>
      (await filesIn(join(root, 'apps', app, 'types', key))).map((file) => ({
        path: `types/${key}/${file.path}`,
        bytes: file.bytes,
      })),
    ),
  );
  const archive = tar([
    { path: 'product.json', bytes: manifest },
    { path: `bundles/${app}.tar`, bytes: bundle },
    ...types.flat(),
  ]);
  await writeFile(join(out, 'listings', `${listing.key}.tar`), archive);
  const digest = sha256(archive);
  listings.push({ key: listing.key, digest, reference: `${registry}/catalog/${product}/${listing.key}` });
  console.log(`${listing.key} ${release.id} ${digest}`);
}

const manifest = {
  schemaVersion: 1,
  product,
  id: release.id,
  commit,
  publishedAt: committedAt,
  upgradeFrom: release.upgradeFrom,
  bundles,
  listings,
  requires: [{ product: 'platform', range: release.platform }],
};
await writeFile(join(out, 'release.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`out/release.json ${product} ${release.id}`);
