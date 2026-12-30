import { z } from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
import { execute } from "./database.mjs";
const version = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER - 1);
const data = z
  .string()
  .min(4)
  .max(60000)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/);
const part = z.number().int().min(0).max(466);
const total = z.number().int().min(2).max(467);
const upload = { version, total, transfer: z.string().uuid() };
const result = z.strictObject({
  status: z.number().int(),
  version: version.optional(),
  data: data.nullable().optional(),
  previous: z.boolean().optional(),
  pending: z.boolean().optional(),
  unfinished: z.strictObject({ transfer: upload.transfer, total }).optional(),
  total: total.optional(),
});
function method(
  name: string,
  description: string,
  effect: "read" | "write",
  input: z.ZodType,
) {
  return defineAppMethod({
    description,
    effect,
    input,
    requires: [],
    output: result,
    hidden: true as const,
    handler: (payload, context: any, caller) =>
      execute(context.ctx.storage.sql, caller, name, payload),
  });
}
export const appBackend = defineAppBackend({
  methods: {
    openDrawing: method(
      "openDrawing",
      "Open your current or previous private drawing.",
      "read",
      z.union([
        z.strictObject({ previous: z.boolean() }),
        z.strictObject({ previous: z.boolean(), version, index: part }),
      ]),
    ),
    saveDrawing: method(
      "saveDrawing",
      "Keep this drawing in your member account.",
      "write",
      z.union([
        z.strictObject({ version, data }),
        z.strictObject({
          ...upload,
          action: z.literal("part"),
          index: part,
          data,
        }),
        z.strictObject({ ...upload, action: z.enum(["commit", "discard"]) }),
      ]),
    ),
    clearDrawing: method(
      "clearDrawing",
      "Remove both saved versions of your drawing.",
      "write",
      z.strictObject({ version }),
    ),
  },
});
