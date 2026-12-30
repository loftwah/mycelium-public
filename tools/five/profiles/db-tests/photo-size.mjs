import { crc32, deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
export function picture(extra = 0) {
  const size = 580;
  const uint = (n) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(n);
    return b;
  };
  const chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    return Buffer.concat([uint(data.length), body, uint(crc32(body))]);
  };
  const start = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk(
      "IHDR",
      Buffer.concat([uint(size), uint(size), Buffer.from([8, 2, 0, 0, 0])]),
    ),
  ]);
  const rows = Buffer.alloc(size * (size * 3 + 1));
  let seed = 23;
  for (let i = 0; i < rows.length; i++)
    if (i % (size * 3 + 1))
      rows[i] = (seed = Math.imul(1664525, seed) + 1013904223) >>> 24;
  const end = Buffer.concat([
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  const stripped = Buffer.concat([start, end]);
  const text = Buffer.alloc(1048576 + extra - stripped.length - 12, 65);
  text.write("Comment\0private description");
  const file = Buffer.concat([start, chunk("tEXt", text), end]);
  return { file, stripped };
}
if (process.argv[1] === import.meta.filename)
  writeFileSync(process.argv[2], picture().file);
