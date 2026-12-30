// Submission identity lives on the postcard itself. An insert and its receipt
// must commit together, including on hosts upgraded from the first schema.
export function prepareReceipts(sql: any) {
  const columns = sql.exec("PRAGMA table_info(lk_postcards)").toArray();
  for (const name of ["operation_id", "body_digest"]) {
    if (!columns.some((c: any) => c.name === name))
      sql.exec("ALTER TABLE lk_postcards ADD COLUMN " + name + " TEXT");
  }
  sql.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS lk_submission ON lk_postcards(visitor,operation_id)",
  );
}
export async function fingerprint(p: any, image: string) {
  const payload = JSON.stringify([
    p.handle,
    p.invite,
    p.author,
    p.caption,
    p.consent,
    image,
  ]);
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(payload),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function recorded(sql: any, me: string, operationId: string) {
  if (
    !sql
      .exec(
        "SELECT 1 FROM sqlite_master WHERE type='index' AND name='lk_submission'",
      )
      .toArray().length
  )
    return;
  return sql
    .exec(
      "SELECT id,handle,body_digest FROM lk_postcards WHERE visitor=? AND operation_id=?",
      me,
      operationId,
    )
    .toArray()[0];
}
export function receipt(id: string, operationId?: string) {
  return {
    id,
    status: "pending",
    ...(operationId
      ? {
          operationId,
          message: "Sent for review. Submission reference " + operationId + ".",
        }
      : {}),
  };
}
