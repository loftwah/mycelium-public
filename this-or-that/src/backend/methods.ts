import * as z from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
import { validate } from "./pairs.mjs";
export const appBackend = defineAppBackend({
  methods: {
    validate: defineAppMethod({
      description:
        "Check a blank This or That pack of 5, 9 or 11 lines. Write Left | Right or Question | Left | Right. Return the first problem without echoing your choices.",
      effect: "read",
      requires: [],
      input: z.strictObject({ pack: z.string().max(8192) }),
      output: z.object({
        valid: z.boolean(),
        count: z.number(),
        error: z.string().optional(),
      }),
      handler: ({ pack }) => validate(pack),
    }),
  },
});
