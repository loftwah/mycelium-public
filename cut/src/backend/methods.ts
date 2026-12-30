import * as z from "zod";
import {
  defineAppBackend,
  defineAppMethod,
} from "@fungi.computer/agar/backend-definition";
export const appBackend = defineAppBackend({
  methods: {
    timeCuts: defineAppMethod({
      description:
        "Calculate cut points in seconds and beats from 1–12 shot lengths. Send only durations and tempo.",
      effect: "read",
      requires: [],
      input: z.strictObject({
        seconds: z.array(z.number()).max(128),
        bpm: z.number(),
      }),
      output: z.object({
        error: z.string().optional(),
        cuts: z.array(z.object({ time: z.number(), beat: z.number() })),
      }),
      handler: ({ seconds, bpm }) => {
        if (!Number.isInteger(bpm) || bpm < 40 || bpm > 240)
          return { cuts: [], error: "Use a whole tempo from 40 to 240 BPM." };
        if (!seconds.length || seconds.length > 12)
          return { cuts: [], error: "Enter 1 to 12 shot lengths." };
        const invalid = seconds.findIndex(s => !Number.isInteger(s) || s < 1 || s > 30);
        if (invalid >= 0)
          return { cuts: [], error: "Shot " + (invalid + 1) + " needs 1 to 30 whole seconds." };
        let time = 0;
        return {
          cuts: seconds.map((duration) => {
            time += duration;
            return { time, beat: (time * bpm) / 60 };
          }),
        };
      },
    }),
  },
});
