// In-memory stand-in for the parts of expo-file-system that src/data uses, so the data layer runs
// unchanged in Node. Paths live for the whole test file, like files on a phone across app launches.
const paths = new Set<string>();

const join = (parts: Array<string | { uri: string }>) =>
  parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');

class Entry {
  readonly uri: string;
  constructor(...parts: Array<string | { uri: string }>) {
    this.uri = join(parts);
  }
  get exists() {
    return paths.has(this.uri);
  }
  create() {
    paths.add(this.uri);
  }
  delete() {
    for (const p of [...paths]) if (p === this.uri || p.startsWith(`${this.uri}/`)) paths.delete(p);
  }
}

export class File extends Entry {}
export class Directory extends Entry {}
export const Paths = { document: new Directory('document') };
