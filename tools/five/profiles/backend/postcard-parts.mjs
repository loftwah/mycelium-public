// The original PNG maximum applies to decoded bytes. Base64 crosses the method bridge.
export const limit = 1048576,
  stride = 12000,
  encodedLimit = Math.ceil(limit / 3) * 4,
  parts = Math.ceil(encodedLimit / stride);
export function encode(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 9000)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 9000))));
  return chunks.join("");
}
