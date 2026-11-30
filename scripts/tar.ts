/**
 * A plain ustar archive of regular files, sorted by path, with fixed owner,
 * mode and time, so the same files always make the same bytes, and so the
 * same digest: the platform addresses bundles and listing versions by it.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export type Entry = Readonly<{ path: string; bytes: Uint8Array }>;

const block = 512;
const encoder = new TextEncoder();

function field(header: Uint8Array, offset: number, length: number, value: string) {
  const bytes = encoder.encode(value);
  if (bytes.length > length) throw new Error(`tar field too long: ${value}`);
  header.set(bytes, offset);
}

function octal(value: number, length: number): string {
  return `${value.toString(8).padStart(length - 1, '0')}\0`;
}

function split(path: string): [prefix: string, name: string] {
  if (encoder.encode(path).length <= 100) return ['', path];
  const at = path.lastIndexOf('/', 155);
  const prefix = path.slice(0, at);
  const name = path.slice(at + 1);
  if (at <= 0 || encoder.encode(prefix).length > 155 || encoder.encode(name).length > 100) {
    throw new Error(`path too long for ustar: ${path}`);
  }
  return [prefix, name];
}

function header(entry: Entry): Uint8Array {
  const bytes = new Uint8Array(block);
  const [prefix, name] = split(entry.path);
  field(bytes, 0, 100, name);
  field(bytes, 100, 8, octal(0o644, 8));
  field(bytes, 108, 8, octal(0, 8));
  field(bytes, 116, 8, octal(0, 8));
  field(bytes, 124, 12, octal(entry.bytes.length, 12));
  field(bytes, 136, 12, octal(0, 12));
  field(bytes, 148, 8, '        ');
  field(bytes, 156, 1, '0');
  field(bytes, 257, 6, 'ustar\0');
  field(bytes, 263, 2, '00');
  field(bytes, 345, 155, prefix);
  const sum = bytes.reduce((total, byte) => total + byte, 0);
  field(bytes, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
  return bytes;
}

export function tar(entries: readonly Entry[]): Uint8Array {
  const sorted = [...entries].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const size = sorted.reduce(
    (total, entry) => total + block + Math.ceil(entry.bytes.length / block) * block,
    2 * block,
  );
  const out = new Uint8Array(size);
  let at = 0;
  for (const entry of sorted) {
    out.set(header(entry), at);
    at += block;
    out.set(entry.bytes, at);
    at += Math.ceil(entry.bytes.length / block) * block;
  }
  return out;
}

/** Every regular file under `directory`, skipping dot files as the app tool does. */
export async function filesIn(directory: string): Promise<Entry[]> {
  const found: Entry[] = [];
  const walk = async (current: string) => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const path = join(current, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) {
        found.push({ path: relative(directory, path).split(sep).join('/'), bytes: await readFile(path) });
      } else throw new Error(`not a regular file: ${path}`);
    }
  };
  await walk(directory);
  return found;
}

export function sha256(bytes: Uint8Array): string {
  return `sha256:${new Bun.CryptoHasher('sha256').update(bytes).digest('hex')}`;
}
