// Parola özeti (scrypt), oturum anahtarı ve TOTP (RFC 6238, Google/Microsoft Authenticator uyumlu)
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
export function checkPassword(pw, stored) {
  const [, saltHex, hashHex] = String(stored).split('$');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const got = scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(got, expected);
}
export const newToken = () => randomBytes(32).toString('base64url');

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export const newTotpSecret = () => base32Encode(randomBytes(20));

export function totpAt(secretB32, step, digits = 6) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', base32Decode(secretB32)).update(buf).digest();
  const off = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(off) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
// Saat kaymasına karşı ±1 adım (30 sn) tolerans. Aynı kod ikinci kez kullanılamaz (lastStep).
export function verifyTotp(secretB32, code, lastStep = -1, now = Date.now()) {
  const step = Math.floor(now / 1000 / 30);
  for (const w of [0, -1, 1]) {
    const s = step + w;
    if (s <= lastStep) continue;
    const exp = totpAt(secretB32, s);
    if (exp.length === String(code).length && timingSafeEqual(Buffer.from(exp), Buffer.from(String(code)))) return s;
  }
  return null;
}
export const otpauthUri = (secret, email) =>
  `otpauth://totp/${encodeURIComponent('PC Önerici:' + email)}?secret=${secret}&issuer=${encodeURIComponent('PC Önerici')}&algorithm=SHA1&digits=6&period=30`;
