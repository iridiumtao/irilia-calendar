// Invite codes (ADR-0010): 10 base57 characters the owner passes on and the invitee pastes or types.
// Base57 is letters and digits without the ones that look alike: 0, 1, I, O and l. Capital and small
// letters differ. 57^10 is about 58 bits, too many to guess.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const LENGTH = 10;
const CODE = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`);
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// From a native version 4 UUID, whose bits come from the phone's secure random source; Math.random
// can be predicted. Bytes 6 to 9 are skipped, since they hold the UUID's fixed bits. The other 80
// bits are read as one number, so every character is as likely as the next.
export function inviteCodeFrom(uuid: string): string {
  if (!UUID_V4.test(uuid)) throw new Error('An invite code needs a version 4 UUID');
  const hex = uuid.replaceAll('-', '');
  const base = BigInt(ALPHABET.length);
  let rest = BigInt(`0x${hex.slice(0, 12)}${hex.slice(20, 28)}`);
  let code = '';
  while (code.length < LENGTH) {
    code += ALPHABET[Number(rest % base)];
    rest /= base;
  }
  return code;
}

// K7mQ2-9xRTb, easier to read and type.
export const formatInviteCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

// What the user typed or pasted, as the stored code; null when it cannot be one.
export function normalizeInviteCode(text: string): string | null {
  const code = text
    .normalize('NFKC') // full-width letters and digits from a Chinese keyboard
    .replace(/[\s\p{Pd}]/gu, '');
  return CODE.test(code) ? code : null;
}
