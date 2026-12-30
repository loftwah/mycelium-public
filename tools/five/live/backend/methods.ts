import { z } from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
import { execute } from "./database.mjs";
import { maxBytes, partSize } from "./image.mjs";

const id = z.string().min(1).max(150);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const index = z
  .number()
  .int()
  .min(0)
  .max(Math.ceil(maxBytes / partSize) - 1);
const version = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const bytes = z.string().min(4).max(40000);
const details = {
  title: z.string().min(1).max(120),
  credit: z.string().min(1).max(200),
  alt: z.string().min(1).max(500),
  rights: z.string().min(1).max(300),
  mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sha256: digest,
  size: z.number().int().min(1).max(maxBytes),
  width: z.number().int().min(1).max(8192),
  height: z.number().int().min(1).max(8192),
  parts: z
    .number()
    .int()
    .min(1)
    .max(Math.ceil(maxBytes / partSize)),
};
const reference = { id, revision: digest, record: digest };
const item = z.strictObject({
  ...reference,
  ...details,
  reviewedAt: z.string().max(40),
});
const records = z.array(z.strictObject(reference)).max(200);
const empty = z.strictObject({});
const target = z.strictObject({ id });
const reply = { status: z.number().int(), error: z.string().optional() };
const status = z.strictObject(reply);
const method = (
  name: string,
  description: string,
  effect: "read" | "write",
  input: z.ZodType,
  output: z.ZodType = status,
) =>
  defineAppMethod({
    description,
    effect,
    input,
    output,
    requires: [],
    ...(name === "lookupArtwork" ? {} : { hidden: true as const }),
    handler: (data, context: any, caller) =>
      execute(context.ctx.storage.sql, caller, name, data),
  });
export const appBackend = defineAppBackend({
  methods: {
    library: method(
      "library",
      "List approved artwork and withdrawn IDs for this installation.",
      "read",
      empty,
      z.strictObject({
        ...reply,
        owner: z.boolean().optional(),
        items: z.array(item).optional(),
        withdrawn: z.array(id).optional(),
      }),
    ),
    beginArtwork: method(
      "beginArtwork",
      "Start a private upload for owner review.",
      "write",
      z.strictObject(details),
      z.strictObject({ ...reply, id: id.optional() }),
    ),
    putPart: method(
      "putPart",
      "Store a numbered image part for owner review.",
      "write",
      z.strictObject({ id, index, bytes }),
    ),
    approveArtwork: method(
      "approveArtwork",
      "Check the image and make it available to this installation.",
      "write",
      target,
    ),
    discardArtwork: method(
      "discardArtwork",
      "Delete an unfinished upload and its parts.",
      "write",
      target,
    ),
    withdrawArtwork: method(
      "withdrawArtwork",
      "Remove this exact revision and its stored file.",
      "write",
      z.strictObject({ id, revision: digest }),
    ),
    readPart: method(
      "readPart",
      "Read one image part at the selected revision.",
      "read",
      z.strictObject({ id, revision: digest, index }),
      z.strictObject({ ...reply, bytes: bytes.optional() }),
    ),
    lookupArtwork: method(
      "lookupArtwork",
      "Return metadata for a currently approved artwork by its live ID in this installation. Unknown or withdrawn IDs return 404. Image bytes and member shortlists are private.",
      "read",
      target,
      z.strictObject({ ...reply, item: item.optional() }),
    ),
    saveShelf: method(
      "saveShelf",
      "Save an ordered shortlist for the current member at the expected version.",
      "write",
      z.strictObject({ version, records }),
      z.strictObject({ ...reply, version: version.optional() }),
    ),
    loadShelf: method(
      "loadShelf",
      "Open the current member’s saved shortlist and version.",
      "read",
      empty,
      z.strictObject({
        ...reply,
        version: version.optional(),
        records: records.optional(),
      }),
    ),
  },
});
