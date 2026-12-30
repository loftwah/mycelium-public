import { palette } from "./palette/stage.mjs";
import { readFileSync } from "node:fs";
import { buildSync } from "../../legacy/node_modules/esbuild/lib/main.js";
import assert from "node:assert/strict";
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
export function detail(source) {
  const image = read("images/share-artwork-image.ts");
  const load =
    "export function mountArtworkImageActions(piece: HTMLElement, signal?: AbortSignal)";
  assert(image.includes(load));
  const panel = read("images/panel.html").replace(
    "aria-label={`Crop preview of ${artwork.title}`}",
    'aria-label="Crop preview"',
  );
  assert(!panel.includes("artwork.title"));
  const code = buildSync({
    stdin: {
      resolveDir: import.meta.dirname,
      contents:
        read("../../sheets/upstream/share-artwork-package.ts")
          .replace(
            "../../lib/launch-kit/archive.mjs",
            "../../sheets/upstream/archive.mjs",
          )
          .replace(
            /Artwork bytes came from the revision-bound[^"]+/,
            "Original matched the installed catalogue snapshot. Live availability and revision were not checked.",
          ) +
        "\n" +
        image
          .replace('"./share-framing"', '"./images/share-framing"')
          .replace(
            load,
            "function mountArtworkImageActions(piece,signal,fetch)",
          ) +
        "\nconst cropPanel=" +
        JSON.stringify(panel) +
        ";\n" +
        palette() +
        read("images/restore.js") +
        "\n" +
        read("images/controls.js") +
        "\n" +
        read("kit.js") +
        "\n" +
        read("share-focus.ts") +
        "\n" +
        read("share-gallery.ts") +
        "\n" +
        read("detail.js") +
        (source.includes("window.receiveShareBoard")
          ? "\nwindow.archiveShareURL=(canonical,x)=>currentShareURL(canonical,composerPageTitle(x.title),x.alt,x.previewUrl);"
          : "") +
        "\nObject.assign(window,{mountDetailRestore,mountArtworkDetail,disposeArtworkDetail:()=>releaseDetail?.()})",
      loader: "ts",
    },
    write: false,
    bundle: true,
    format: "iife",
    minify: true,
    platform: "browser",
  }).outputFiles[0].text;
  const css = read("share-gallery.css") + "\n" + read("detail.css");
  for (const [key, value] of [
    [
      " function open(x,expandFeedback=false){",
      code +
        "\nnode(document.head,'style'," +
        JSON.stringify(css) +
        ");\n function open(x,expandFeedback=false){",
    ],
    [
      " function cleanup(){activeImageRead",
      " function cleanup(){window.disposeArtworkDetail?.();activeImageRead",
    ],
    [
      "  mountFeedback(review,x,expandFeedback);",
      "  window.mountArtworkDetail(x);mountFeedback(review,x,expandFeedback);",
    ],
  ]) {
    assert.equal(source.split(key).length, 2, key);
    source = source.replace(key, () => value);
  }
  return source;
}
