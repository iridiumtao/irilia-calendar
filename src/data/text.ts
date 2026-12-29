// Removes lone UTF-16 surrogates, such as half of an emoji cut by a length limit or a bad paste.
// The JS SDK stalls the write queue on them and iOS stores them as U+FFFD (ADR-0004).
export function dropCutEmoji(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.charCodeAt(0);
    const lone = char.length === 1 && code >= 0xd800 && code <= 0xdfff;
    if (!lone) out += char;
  }
  return out;
}

// Applies dropCutEmoji to every string value of a flat object.
export function cleanStrings<T extends object>(fields: T): T {
  const entries = Object.entries(fields).map(([key, value]) => [
    key,
    typeof value === 'string' ? dropCutEmoji(value) : value,
  ]);
  return Object.fromEntries(entries) as T;
}
