/**
 * Writes each app's `public/app.json` from its `manifest.ts`, and each schema
 * an app's `types.ts` declares to `types/<key>/<version>.schema.json`.
 * `--check` fails instead when a written file is out of date.
 */
import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const root = join(import.meta.dir, '..');
const check = process.argv.includes('--check');

export async function apps(): Promise<string[]> {
  const entries = await readdir(join(root, 'apps'), { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

type TypeSchemas = Readonly<Record<string, Readonly<Record<number, unknown>>>>;

/** Each file an app's `manifest.ts` and `types.ts` give, by path. */
async function written(app: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const { manifest } = (await import(join(root, 'apps', app, 'manifest.ts'))) as { manifest: unknown };
  files.set(join(root, 'apps', app, 'public', 'app.json'), json(manifest));
  const types = join(root, 'apps', app, 'types.ts');
  if (await access(types).then(() => true, () => false)) {
    const { typeSchemas } = (await import(types)) as { typeSchemas: TypeSchemas };
    for (const [key, versions] of Object.entries(typeSchemas)) {
      for (const [version, schema] of Object.entries(versions)) {
        files.set(join(root, 'apps', app, 'types', key, `${version}.schema.json`), json(schema));
      }
    }
  }
  return files;
}

if (import.meta.main) {
  const stale: string[] = [];
  for (const app of await apps()) {
    for (const [path, text] of await written(app)) {
      if (check) {
        const before = await readFile(path, 'utf8').catch(() => null);
        if (before !== text) stale.push(path);
      } else {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, text);
      }
    }
  }
  if (stale.length > 0) {
    console.error(`Out of date; run \`bun run manifests\`:\n${stale.join('\n')}`);
    process.exit(1);
  }
}
