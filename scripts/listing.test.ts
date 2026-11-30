/**
 * Holds each app's listing to the rules the catalog checks a listing version
 * by before it installs anything (geospatial-os `crates/products/src/manifest.rs`,
 * `check_bundles` and `check_types`, and `crates/products/src/types.rs`,
 * `CarriedType::read`), so a listing the catalog would refuse fails here rather
 * than in a deployment's catalog Job.
 */
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { productJson, type AccessEntries, type Listing, type Release } from './listing';
import { apps } from './manifests';

const root = join(import.meta.dir, '..');
const release: Release = { id: '2026.11.2', upgradeFrom: '2026.11.1', platform: '>=2026.11.26' };

/** The namespace UUID publishers' type namespaces are UUIDv5s in (`TypeNamespace::publisher`). */
const publishers = '142626b5-25d8-4912-a57e-b4491daf0395';

/** RFC 9562's UUIDv5 of `name` in `namespace`. */
function uuidv5(namespace: string, name: string): string {
  const hash = createHash('sha1')
    .update(Buffer.from(namespace.replaceAll('-', ''), 'hex'))
    .update(name)
    .digest();
  hash[6] = (hash[6]! & 0x0f) | 0x50;
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Source = Readonly<{ input?: string; output?: string }>;
type Product = Readonly<{
  modules: readonly string[];
  inputs: Readonly<Record<string, Readonly<{ kind: string; many?: boolean; required?: boolean }>>>;
  outputs: Readonly<
    Record<string, Readonly<{ kind: string; access?: Readonly<Record<string, Source | readonly Source[]>> }>>
  >;
}>;

test('a UUIDv5 is RFC 9562 example A.4', () => {
  expect(uuidv5('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'www.example.com')).toBe(
    '2ed6657d-e927-568b-95e1-2665a8aea6a2',
  );
});

for (const app of await apps()) {
  const { listing } = (await import(join(root, 'apps', app, 'listing.ts'))) as { listing: Listing };
  const { manifest } = (await import(join(root, 'apps', app, 'manifest.ts'))) as {
    manifest: { access: AccessEntries };
  };
  const product = productJson(listing, manifest.access, release, app) as Product;
  const access = product.outputs['app']?.access ?? {};
  // The entries a definition binds: resource entries, and typed kind entries, which bind a type.
  const bound = Object.entries(manifest.access).filter(([, entry]) => entry.resource || entry.typed);

  describe(listing.key, () => {
    test('names its inputs and outputs as the catalog takes keys', () => {
      for (const key of [...Object.keys(product.inputs), ...Object.keys(product.outputs)]) {
        expect(key).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/);
      }
    });

    test('supplies every entry the bundle binds, and no other', () => {
      expect(Object.keys(access).sort()).toEqual(bound.map(([name]) => name).sort());
    });

    for (const [name, entry] of bound) {
      const wanted = entry.resource ?? 'resource_type';
      test(`${name} is ${entry.many ? 'a list' : 'one resource'} of ${wanted}s from sources it names`, () => {
        const given = access[name];
        expect(Array.isArray(given)).toBe(entry.many === true);
        const sources: readonly Source[] = Array.isArray(given) ? given : given ? [given as Source] : [];
        expect(sources.length).toBeGreaterThan(0);
        for (const source of sources) {
          if (source.output !== undefined) {
            expect(product.outputs[source.output]?.kind).toBe(wanted);
            continue;
          }
          const input = source.input === undefined ? undefined : product.inputs[source.input];
          expect(input?.kind).toBe(wanted);
          if (!entry.many) {
            expect(input?.many ?? false).toBe(false);
            expect(input?.required ?? true).toBe(true);
          }
        }
      });
    }

    for (const key of listing.types ?? []) {
      test(`carries the resource type ${key} as the catalog reads one`, async () => {
        expect(product.modules).toContain('customtypes');
        const directory = join(root, 'apps', app, 'types', key);
        const files = (await readdir(directory)).sort();
        const definition = JSON.parse(await readFile(join(directory, 'type.json'), 'utf8')) as {
          typeId: string;
          name: string;
          icon: string;
          public?: boolean;
          openWith?: string;
        };
        const { public: isPublic, openWith, ...named } = definition;
        expect(Object.keys(named).sort()).toEqual(['icon', 'name', 'typeId']);
        if (isPublic) expect(openWith).toBeDefined();
        if (openWith !== undefined) {
          const outputs = product.outputs as Readonly<Record<string, Readonly<{ kind: string }>>>;
          expect(outputs[openWith]?.kind).toBe('app');
        }
        const [namespace, typeKey] = definition.typeId.split('/');
        expect(namespace).toBe(uuidv5(publishers, listing.key.split('.')[0]!));
        expect(typeKey).toMatch(uuid);
        const versions = files.filter((file) => file.endsWith('.schema.json')).length;
        expect(versions).toBeGreaterThan(0);
        const expected = ['type.json'];
        for (let version = 1; version <= versions; version += 1) {
          expected.push(`${version}.guide.md`, `${version}.schema.json`);
          JSON.parse(await readFile(join(directory, `${version}.schema.json`), 'utf8'));
        }
        expect(files).toEqual(expected.sort());
      });
    }
  });
}
