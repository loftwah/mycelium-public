import * as z from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
import { parse } from "./credit.mjs";
export const appBackend = defineAppBackend({
  methods: {
    review: defineAppMethod({
      description:
        "Count public links, withdrawn references and credited remixes in a supplied release list. No network checks. Send public records only.",
      effect: "read",
      requires: [],
      input: z.strictObject({ list: z.string().max(16000) }),
      output: z.object({
        links: z.number(),
        remixes: z.number(),
        withdrawn: z.number(),
        error: z.string().optional(),
      }),
      handler: ({ list }) => {
        try {
          const rows = parse(list);
          return {
            links: rows.filter((r) => r.url).length,
            remixes: rows.filter((r) => r.parent).length,
            withdrawn: rows.filter((r) => !r.url).length,
          };
        } catch (e) {
          return { links: 0, remixes: 0, withdrawn: 0, error: String(e) };
        }
      },
    }),
  },
});
