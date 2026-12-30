import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as equal } from "node:assert";
import { shareCampaigns, campaignDraft } from "./share-campaigns.ts";
const data = JSON.parse(readFileSync(process.argv[2]));
for (const plan of shareCampaigns)
  for (const p of plan.placements) {
    const x = data.find((x) => x.assetId === plan.artworkId);
    const d = await campaignDraft(plan, p, x);
    const file = "public/" + plan.id + "-" + p.id;
    const r = await fetch(
      "https://composer.loftwah.com/api/share-campaigns/" +
        plan.id +
        "/" +
        p.id,
      { redirect: "error" },
    );
    equal(r.status, 200);
    const rec = await r.json();
    equal(d.record, rec);
    writeFileSync(file + ".json", JSON.stringify(rec, null, 2));
    writeFileSync(file + ".txt", d.fileText);
    const redirect = await fetch(rec.managed, { redirect: "manual" });
    equal(redirect.status, 302);
    equal(redirect.headers.get("location").replace(/#$/, ""), rec.direct);
    console.log("PASS", file, 302);
  }
