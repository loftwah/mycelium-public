// Compare the decoded PNG against the two actual tab colours. Measure
// composite channel differences, so a nearly invisible edge doesn't hide a
// white-on-white problem. This is a hint, not a legibility certification.
export function faviconHint(pixels) {
    let visible = false, light = false, dark = false;
    const backdrop = [16, 17, 20];
    for (let p = 0; p < pixels.length; p += 4) {
        const alpha = pixels[p + 3] / 255;
        if (!alpha)
            continue;
        visible = true;
        for (let c = 0; c < 3; c++) {
            light ||= Math.abs(pixels[p + c] - 242) * alpha > 24;
            dark ||= Math.abs(pixels[p + c] - backdrop[c]) * alpha > 24;
        }
    }
    if (!visible)
        return "The 16px icon is fully transparent. Try another crop or choose an image with visible artwork.";
    if (!light && !dark)
        return "The 16px icon nearly disappears on both tabs. Try a more opaque image.";
    if (!light || !dark)
        return ("The 16px icon nearly disappears on the " +
            (!light ? "light" : "dark") +
            " tab. Try a contrasting Paper colour with transparency off.");
    return "";
}

// Sample alpha from the actual decoded PNG, before compositing onto a tab.
export function coverage(pixels) {
    if (pixels.length !== 16 * 16 * 4) throw Error("Expected a 16px RGBA icon.");
    let solid = 0, clear = 0;
    for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] === 255) solid++;
        if (pixels[i] === 0) clear++;
    }
    return { solid, clear, partial: 256 - solid - clear };
}
