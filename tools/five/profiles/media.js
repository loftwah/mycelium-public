import { slots, imageRecord } from "./backend/images.mjs";

// WebKit emits EXIF and IPTC even for a new canvas. Keep only the
// encoded frame, quantisation, Huffman and scan data from the encoder.
function pixels(encoded) {
  const raw = atob(encoded);
  let clean = raw.slice(0, 2);
  for (let i = 2; i < raw.length;) {
    const marker = raw.charCodeAt(i + 1);
    if (raw.charCodeAt(i) !== 255) break;
    if (marker === 218) return btoa(clean + raw.slice(i));
    const length = raw.charCodeAt(i + 2) * 256 + raw.charCodeAt(i + 3);
    if (!(length >= 2)) break;
    if (marker < 224 || (marker > 239 && marker !== 254))
      clean += raw.slice(i, i + length + 2);
    i += length + 2;
  }
  throw Error("Could not prepare a JPEG copy.");
}

export async function prepareImage(file, key, fit) {
  if (!file || !file.size || file.size > 10 * 1024 * 1024)
    throw Error("Choose a JPEG, PNG or WebP up to 10 MiB.");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const start = String.fromCharCode(...header);
  if (!(
    start.startsWith("\xff\xd8\xff") ||
    start.startsWith("\x89PNG\r\n\x1a\n") ||
    (start.startsWith("RIFF") && start.slice(8) === "WEBP")
  ))
    throw Error("Choose a JPEG, PNG or WebP image.");
  const [, width, height, limit] = slots[key];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  const src = new Image(),
    url = URL.createObjectURL(file);
  try {
    src.src = url;
    try {
      await src.decode();
    } catch {
      throw Error("This image could not be opened. Try another file.");
    }
    const w = src.naturalWidth,
      h = src.naturalHeight;
    if (!w || !h || w * h > 24000000)
      throw Error("Choose an image with up to 24 million pixels.");
    const scale = (fit ? Math.min : Math.max)(width / w, height / h);
    ctx.fillStyle = "#1a1e20";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      src,
      (width - w * scale) / 2,
      (height - h * scale) / 2,
      w * scale,
      h * scale,
    );
  } finally {
    URL.revokeObjectURL(url);
  }
  for (const q of [0.92, 0.84, 0.74, 0.63, 0.52, 0.41, 0.3]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (!url.startsWith("data:image/jpeg;base64,")) break;
    const str = url.split(",")[1];
    if (str.length <= (limit * 4) / 3) return imageRecord(key, pixels(str));
  }
  throw Error(
    "This picture is too detailed for the profile. Try a simpler image.",
  );
}

export const imageSource = (encoded) => "data:image/jpeg;base64," + encoded;
export { slots };
