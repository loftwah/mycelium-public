import * as z from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
import { inspect } from "./play.mjs";
export const appBackend = defineAppBackend({
  methods: {
    review: defineAppMethod({
      description:
        "Review a fictional game. Cards checks 5–40 lines for duplicates. Bracket recomputes eight entrants with seven 0/1 decisions. Quiz scores three 0/1/2 answers against three result columns and three question lines separated by |. No persistent changes.",
      effect: "read",
      requires: [],
      input: z.strictObject({
        mode: z.enum(["Quiz", "Cards", "Bracket"]),
        text: z.string().max(8192),
        picks: z.array(z.number().int()).max(7).optional(),
      }),
      output: z.object({
        winner: z.string().optional(),
        count: z.number().optional(),
        points: z.array(z.number()).optional(),
        tie: z.boolean().optional(),
        rule: z.string().optional(),
        error: z.string().optional(),
      }),
      handler: ({ mode, text, picks }) => inspect(mode, text, picks),
    }),
  },
});
