// Images are embedded only in the full collection, never in portable settings.
export const slots = Object.freeze({
  avatar: ["Portrait", 320, 320, 44000],
  banner: ["Banner", 1500, 500, 145000],
  shareImage: ["Social preview", 1200, 630, 145000],
});
const fail = () => {
  throw Error(
    "Choose a supported profile image or use a collection exported from this editor.",
  );
};
const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function bytes(str, limit) {
  if (
    typeof str !== "string" ||
    !str.length ||
    str.length > (limit * 4) / 3 + 4 ||
    str.length % 4
  )
    fail();
  const count =
    (str.length * 3) / 4 - (str.endsWith("==") ? 2 : str.endsWith("=") ? 1 : 0);
  if (count > limit) fail();
  const output = new Uint8Array(count);
  let bits = 0,
    value = 0,
    i = 0;
  for (const c of str.slice(0, Math.ceil((count * 4) / 3))) {
    const digit = alphabet.indexOf(c);
    if (digit < 0) fail();
    value = (value << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output[i++] = value >> bits;
    }
  }
  if ((value & ((1 << bits) - 1)) !== 0 || i !== count) fail();
  return output;
}
// Bound a single baseline JPEG before using it as a fixed-type image.
// Only the browser decoder determines whether the pixel stream is readable.
export function imageRecord(key, str) {
  if (!Object.hasOwn(slots, key)) fail();
  const [, width, height, limit] = slots[key],
    b = bytes(str, limit);
  const word = (i) => b[i] * 256 + b[i + 1];
  if (word(0) !== 0xffd8) fail();
  let framed = false,
    scan = false,
    table = false,
    huffman = false;
  for (let i = 2; i < b.length;) {
    if (scan && b[i] !== 255) {
      i++;
      continue;
    }
    if (b[i++] !== 255) fail();
    const mark = b[i++];
    if (scan) {
      if (mark === 217 && i === b.length) return str;
      if (!mark || (mark >= 208 && mark <= 215)) continue;
      fail();
    }
    const n = word(i);
    if (!Number.isInteger(n) || n < 2 || i + n > b.length) fail();
    if (mark === 192) {
      if (
        framed ||
        n !== 17 ||
        b[i + 2] !== 8 ||
        word(i + 3) !== height ||
        word(i + 5) !== width ||
        b[i + 7] !== 3
      )
        fail();
      framed = true;
    } else if (mark === 218) {
      if (!framed || !table || !huffman || n !== 12) fail();
      scan = true;
    } else if (mark === 219) table = true;
    else if (mark === 196) huffman = true;
    else if (mark !== 221) fail();
    i += n;
  }
  fail();
}
export function images(media) {
  if (
    !media ||
    typeof media !== "object" ||
    Array.isArray(media) ||
    !Object.keys(media).length
  )
    fail();
  return Object.fromEntries(
    Object.entries(media).map(([key, str]) => [key, imageRecord(key, str)]),
  );
}
