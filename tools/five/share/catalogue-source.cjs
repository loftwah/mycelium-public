// Use the same parser, native records and response size limit as Maestro.
const { buildSync } = require("../legacy/node_modules/esbuild");
const { resolve } = require("node:path");
const assert = require("node:assert/strict");
const { outputFiles } = buildSync({
  stdin: {
    contents: 'export {listShareArtwork} from "./share-catalogue-asset.ts"',
    resolveDir: resolve(process.argv[2], "src/lib"),
    loader: "ts",
  },
  bundle: true,
  platform: "browser",
  format: "iife",
  globalName: "source",
  write: false,
  nodePaths: [resolve(__dirname, "node_modules")],
});
const { listShareArtwork } = Function(outputFiles[0].text + ";return source")();
listShareArtwork({
  timeoutMs: 18000,
  fetch: (url, options) => {
    assert.equal(
      url,
      "https://woodhouse.loftwah.com/api/v1/assets?view=gallery",
    );
    return fetch(url, options);
  },
})
  .then((rows) => {
    if (!rows) throw Error("The source gallery could not be read.");
    process.stdout.write(
      JSON.stringify(rows.filter((item) => !item.hiddenFromGallery)),
    );
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
