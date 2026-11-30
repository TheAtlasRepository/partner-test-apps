/**
 * Pushes each listing archive `pack` wrote to the registry as an OCI artifact
 * whose single layer is the archive, tagged with the release ID, as the
 * catalog Job pulls it (geospatial-os apps/products-admin). A tag already
 * holding the same archive is left alone, so a rerun pushes nothing twice.
 *
 * REGISTRY_PASSWORD is the registry's password for REGISTRY_USER, such as
 * `aws ecr get-login-password` for `AWS`.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256 } from './tar';

const root = join(import.meta.dir, '..');
const release = JSON.parse(await readFile(join(root, 'out', 'release.json'), 'utf8')) as {
  id: string;
  listings: { key: string; digest: string; reference: string }[];
};

const user = process.env.REGISTRY_USER ?? 'AWS';
const password = process.env.REGISTRY_PASSWORD;
if (!password) throw new Error('REGISTRY_PASSWORD is not set');
const authorization = `Basic ${btoa(`${user}:${password}`)}`;

const artifactType = 'application/vnd.atlas.geospatial.listing.v1';
const layerType = 'application/vnd.atlas.geospatial.listing.v1.tar';
const manifestType = 'application/vnd.oci.image.manifest.v1+json';
const empty = new TextEncoder().encode('{}');

async function checked(response: Response, what: string): Promise<Response> {
  if (!response.ok) throw new Error(`${what}: ${response.status} ${await response.text()}`);
  return response;
}

async function pushBlob(host: string, repository: string, bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = sha256(bytes);
  const head = await fetch(`https://${host}/v2/${repository}/blobs/${digest}`, {
    method: 'HEAD',
    headers: { authorization },
  });
  if (head.ok) return digest;
  const started = await checked(
    await fetch(`https://${host}/v2/${repository}/blobs/uploads/`, { method: 'POST', headers: { authorization } }),
    `starting the upload to ${repository}`,
  );
  const location = new URL(started.headers.get('location') ?? '', `https://${host}`);
  location.searchParams.set('digest', digest);
  await checked(
    await fetch(location, {
      method: 'PUT',
      headers: { authorization, 'content-type': 'application/octet-stream' },
      body: bytes,
    }),
    `uploading ${digest} to ${repository}`,
  );
  return digest;
}

for (const listing of release.listings) {
  const [host, ...path] = listing.reference.split('/');
  if (!host) throw new Error(`no registry in ${listing.reference}`);
  const repository = path.join('/');
  const archive = new Uint8Array(await readFile(join(root, 'out', 'listings', `${listing.key}.tar`)));
  if (sha256(archive) !== listing.digest) throw new Error(`${listing.key}'s archive is not the one release.json names`);
  const layer = await pushBlob(host, repository, archive);
  const config = await pushBlob(host, repository, empty);
  const manifest = JSON.stringify({
    schemaVersion: 2,
    mediaType: manifestType,
    artifactType,
    config: { mediaType: 'application/vnd.oci.empty.v1+json', digest: config, size: empty.length },
    layers: [{ mediaType: layerType, digest: layer, size: archive.length }],
  });
  const url = `https://${host}/v2/${repository}/manifests/${release.id}`;
  const existing = await fetch(url, { headers: { authorization, accept: manifestType } });
  if (existing.ok) {
    const held = (await existing.json()) as { layers?: { digest?: string }[] };
    if (held.layers?.[0]?.digest === layer) {
      console.log(`${listing.key} ${release.id} already pushed`);
      continue;
    }
    throw new Error(`${repository}:${release.id} already holds another archive`);
  }
  await checked(
    await fetch(url, { method: 'PUT', headers: { authorization, 'content-type': manifestType }, body: manifest }),
    `tagging ${repository}:${release.id}`,
  );
  console.log(`${listing.key} ${release.id} pushed`);
}
