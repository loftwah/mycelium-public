// Check file framing, image type and intrinsic dimensions without decoding pixels.
export const partSize = 30000;
export const maxBytes = 4 * 1024 * 1024;
export const dimensionsOK = (w, h) =>
  Number.isInteger(w) &&
  Number.isInteger(h) &&
  w > 0 &&
  h > 0 &&
  w <= 8192 &&
  h <= 8192 &&
  w * h <= 32000000;

export function decodePart(text, size) {
  if (typeof text !== "string" || text.length !== 4 * Math.ceil(size / 3))
    return null;
  let raw;
  try {
    raw = atob(text);
  } catch {
    return null;
  }
  if (raw.length !== size || btoa(raw) !== text) return null;
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0)).buffer;
}
export function encodePart(bytes) {
  const a = new Uint8Array(bytes);
  let raw = "";
  for (let offset = 0; offset < a.length; offset += 4096)
    raw += String.fromCharCode(...a.subarray(offset, offset + 4096));
  return btoa(raw);
}

export function imageMatches(data, meta) {
  if (
    data.length !== meta.size ||
    !dimensionsOK(meta.width, meta.height) ||
    data.length < 20
  )
    return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (p, le = false) => view.getUint16(p, le);
  const u32 = (p, le = false) => view.getUint32(p, le);
  const tag = (p) => String.fromCharCode(...data.subarray(p, p + 4));
  const matches = (w, h) => w === meta.width && h === meta.height;
  if (meta.mime === "image/png") {
    if (
      data.length < 57 ||
      u32(0) !== 0x89504e47 ||
      u32(4) !== 0x0d0a1a0a ||
      u32(8) !== 13 ||
      tag(12) !== "IHDR" ||
      !matches(u32(16), u32(20))
    )
      return false;
    let hasData = false;
    for (let i = 33; i + 12 <= data.length;) {
      const length = u32(i),
        kind = tag(i + 4);
      i += 12 + length;
      if (i > data.length || kind === "IHDR") return false;
      if (kind === "IDAT" && length) hasData = true;
      if (kind === "IEND") return hasData && length === 0 && i === data.length;
    }
    return false;
  }
  if (meta.mime === "image/jpeg") {
    if (u16(0) !== 0xffd8 || u16(data.length - 2) !== 0xffd9) return false;
    let found = false;
    for (let i = 2; i + 4 < data.length;) {
      if (data[i++] !== 255) return false;
      while (data[i] === 255) i++;
      if (i + 3 >= data.length) return false;
      const marker = data[i++],
        length = u16(i);
      if (length < 2 || i + length > data.length - 2) return false;
      if (marker === 0xda) return found && i + length < data.length - 2;
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      ) {
        if (found || length < 8) return false;
        const height = u16(i + 3),
          width = u16(i + 5);
        // Browser display dimensions may include EXIF rotation.
        if (!matches(width, height) && !matches(height, width)) return false;
        found = true;
      }
      i += length;
    }
    return false;
  }
  if (
    meta.mime !== "image/webp" ||
    tag(0) !== "RIFF" ||
    tag(8) !== "WEBP" ||
    u32(4, true) !== data.length - 8
  )
    return false;
  let image = false,
    canvas = false;
  const u24 = (p) => u16(p, true) + (data[p + 2] << 16);
  for (let i = 12; i < data.length;) {
    if (i + 8 > data.length) return false;
    const kind = tag(i),
      length = u32(i + 4, true),
      p = i + 8;
    i = p + length + (length % 2);
    if (i > data.length) return false;
    if (kind === "VP8X") {
      if (p !== 20 || length !== 10 || !matches(1 + u24(p + 4), 1 + u24(p + 7)))
        return false;
      canvas = true;
    }
    if (kind === "VP8 ") {
      if (
        image ||
        length < 10 ||
        u24(p + 3) !== 0x2a019d ||
        !matches(u16(p + 6, true) & 16383, u16(p + 8, true) & 16383)
      )
        return false;
      image = true;
    }
    if (kind === "VP8L") {
      if (image || length < 5 || data[p] !== 47) return false;
      const bits = u32(p + 1, true);
      if (!matches((bits & 16383) + 1, ((bits >>> 14) & 16383) + 1))
        return false;
      image = true;
    }
    if (kind === "ANMF") {
      if (
        !canvas ||
        length < 24 ||
        u24(p) * 2 + u24(p + 6) + 1 > meta.width ||
        u24(p + 3) * 2 + u24(p + 9) + 1 > meta.height
      )
        return false;
      image = true;
    }
  }
  return image;
}
