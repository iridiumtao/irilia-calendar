// In-memory stand-in for the parts of expo-file-system that src/data uses, so the data layer runs
// unchanged in Node. Paths live for the whole test file, like files on a phone across app launches.
const paths = new Map<string, string>();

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
    paths.set(this.uri, '');
  }
  delete() {
    for (const p of [...paths.keys()]) if (p === this.uri || p.startsWith(`${this.uri}/`)) paths.delete(p);
  }
}

export class File extends Entry {
  writeSync(content: string) {
    paths.set(this.uri, content);
  }
  textSync() {
    const content = paths.get(this.uri);
    if (content === undefined) throw new Error(`No file at ${this.uri}`);
    return content;
  }
}
export class Directory extends Entry {}
export const Paths = { document: new Directory('document') };
