import assert from "node:assert/strict";
import { coverage, faviconHint } from "./modules/favicon.js";
import { contrast } from "./modules/contract.js";
const rgba = new Uint8ClampedArray(1024);
assert.match(faviconHint(rgba), /fully transparent/);
rgba[3] = 255;
rgba[7] = 127;
assert.deepEqual(coverage(rgba), {solid:1,clear:254,partial:1});
assert.equal(contrast("#ffffff","#000000"),21);
assert.equal(contrast("#121212","#121212"),1);
import { cleanCanvasPNG } from "./modules/processing.js";
import { crc32 } from "./modules/archive.js";
function chunk(name, data = "") {
    const buf = Buffer.alloc(12 + data.length);
    buf.writeUInt32BE(data.length);
    buf.write(name,4);
    buf.write(data,8);
    buf.writeUInt32BE(crc32(buf.subarray(4,8 + data.length)), 8 + data.length);
    return buf;
}
const png = Buffer.from("89504e470d0a1a0a", "hex");
const profile = chunk("sRGB","0"), pixels = chunk("IDAT","eXIf"), end = chunk("IEND");
const encoded = Buffer.concat([png, chunk("eXIf","16px"), profile, pixels, chunk("iTXt","description"), end]);
assert.deepEqual(cleanCanvasPNG(encoded), Buffer.concat([png, profile, pixels, end]));
assert.throws(() => cleanCanvasPNG(Buffer.concat([png, end.subarray(0, 10)])), /Incomplete/);
