/** Letters and digits that are hard to mix up: no 0/O or 1/I. */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const LENGTH = 8;

/** Largest number of uses an admin can give one code. */
export const MAX_CODE_USES = 1000;

/** A random code, as stored: "7K3QF9XM". */
export function newSignupCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** "7k3q-f9xm " → "7K3QF9XM", however the person typed it. */
export function normalizeCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "7K3QF9XM" → "7K3Q-F9XM", for showing to people. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
