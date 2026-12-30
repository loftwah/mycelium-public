import * as z from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
import { operate } from "./session.mjs";
export const appBackend = defineAppBackend({
  methods: {
    draw: defineAppMethod({
      description:
        "Shuffle 2 to 160 distinct names, one per line, into a complete speaking order. Optionally set teams to 2–12 for groups of similar size. Names always draw again. To resume, send only the saved ticket and action show, next or defer. Defer moves the current speaker to the end. Keep the returned ticket for the next call.",
      effect: "read",
      requires: [],
      input: z.object({
        names: z.string().optional(),
        ticket: z.string().optional(),
        action: z.string().optional(),
        teams: z.number().optional(),
      }),
      output: z.object({
        order: z.string(),
        ticket: z.string().optional(),
        speaker: z.string().optional(),
        error: z.string().optional(),
      }),
      handler: (input) =>
        operate({
          names: input.names,
          teams: input.teams,
          ticket: input.ticket,
          action: input.action,
        }),
    }),
  },
});
