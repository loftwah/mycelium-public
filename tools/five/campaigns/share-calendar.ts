export { wallClockInstants } from "./calendar-day.ts";
// RFC 5545 TEXT escaping. Backslash first so the inserted escapes survive.
export function escapeIcsText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

// Fold at 75 octets per physical line (74 for continuation content plus the
// leading space). Iterate code points so a UTF-8 character is never split.
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  let output = "";
  let current = "";
  let octets = 0;
  let limit = 75;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (octets + size > limit) {
      output += current + "\r\n ";
      current = "";
      octets = 0;
      limit = 74;
    }
    current += character;
    octets += size;
  }
  return output + current;
}

export function icsUtcTimestamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime()))
    throw Error("A calendar item has no real time.");
  const pad = (part: number) => String(part).padStart(2, "0");
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    "T" +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    "Z"
  );
}
