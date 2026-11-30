/**
 * Generator and validator for timestamp-prefixed UUID v9 identifiers used by custom tuning configs.
 */
const UUID_V9_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-9[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Creates a RFC 9562 UUID version 9: a Unix timestamp prefix followed by
 * cryptographically random bytes. Version 9 is used for new custom tuning
 * configuration identifiers.
 */
export function createUuidV9(): string {
  const randomBytes = new Uint8Array(10);
  crypto.getRandomValues(randomBytes);

  const timestamp = Date.now();
  const bytes = new Uint8Array(16);

  // 48-bit big-endian Unix timestamp prefix.
  bytes[0] = Math.floor(timestamp / 2 ** 40) & 0xff;
  bytes[1] = Math.floor(timestamp / 2 ** 32) & 0xff;
  bytes[2] = Math.floor(timestamp / 2 ** 24) & 0xff;
  bytes[3] = Math.floor(timestamp / 2 ** 16) & 0xff;
  bytes[4] = Math.floor(timestamp / 2 ** 8) & 0xff;
  bytes[5] = timestamp & 0xff;

  // Version 9 and 12 bits of randomness.
  bytes[6] = (randomBytes[0] ?? 0) & 0x0f | 0x90;
  bytes[7] = randomBytes[1] ?? 0;

  // RFC 4122 variant and 62 bits of randomness.
  bytes[8] = ((randomBytes[2] ?? 0) & 0x3f) | 0x80;
  bytes[9] = randomBytes[3] ?? 0;
  bytes[10] = randomBytes[4] ?? 0;
  bytes[11] = randomBytes[5] ?? 0;
  bytes[12] = randomBytes[6] ?? 0;
  bytes[13] = randomBytes[7] ?? 0;
  bytes[14] = randomBytes[8] ?? 0;
  bytes[15] = randomBytes[9] ?? 0;

  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(
    16,
    20,
  )}-${hex.slice(20)}`;
}

/** Returns `true` when `value` matches the canonical UUID v9 string format. */
export function isUuidV9(value: string): boolean {
  return UUID_V9_PATTERN.test(value);
}
