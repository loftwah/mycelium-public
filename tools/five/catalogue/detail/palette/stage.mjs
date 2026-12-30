import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
export function palette() {
  const page = read("palette.astro");
  const css = page.split("<style>")[1].split("</style>")[0];
  let panel = page.slice(
    page.indexOf('<header class="desk-title">'),
    page.indexOf("</section> :"),
  );
  const swatch = panel.match(
    /<button type="button" class="swatch".*?<\/button>/,
  )[0];
  panel = panel
    .replace(
      /\{\[1,2,3,4,5\].+\}/,
      Array.from({ length: 5 }, (_, i) =>
        swatch
          .replace("{n}", i + 1)
          .replace("{n === 1 ? 'true' : 'false'}", '"' + (i === 0) + '"'),
      ).join(""),
    )
    .replace("src={art.previewUrl} alt={art.alt}", 'alt=""')
    .replace("aria-label={'Pick a colour from ' + art.title}", "")
    .replace("{art.title}", "")
    .replace("{art.credit}", "")
    .replace('<Download size={17} aria-hidden="true" /> ', "");
  assert(!panel.includes("{") && panel.split("data-swatch").length === 6);
  const study = read("colour-study.ts")
    .replace("../lib/tutorial-copy", "./palette/tutorial-copy")
    .replace(
      "startColourStudy(desk: HTMLElement)",
      "startColourStudy(desk: HTMLElement,location:URL)",
    );
  assert(study.includes("location:URL"));
  return (
    study +
    "\nconst studyHTML=" +
    JSON.stringify(
      "<style>" +
        css +
        read("host.css") +
        '</style><button type="button" class="back">Back to artwork</button><section class="desk" data-palette>' +
        panel +
        '</section><details data-restore><summary>Open a palette link</summary><label>Palette link<input type="url" maxlength="1000" data-restore-link></label><button type="button" data-apply>Open palette</button><p role="status"></p></details>',
    ) +
    ";\n" +
    read("mount.js") +
    "\n"
  );
}
