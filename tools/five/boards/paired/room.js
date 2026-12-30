// Temporary spectator access stays separate from the printed commitment.
const roomPrefix = "spin-watch:1:";
const roomButton = document.createElement("button");
roomButton.type = "button";
roomButton.id = "watch-show-qr";
const roomCard = document.createElement("div");
roomCard.id = "watch-card";
roomButton.setAttribute("aria-controls", roomCard.id);
byId("ticket-box").append(roomButton, roomCard);
function hideRoom() {
  roomCard.replaceChildren();
  roomCard.hidden = true;
  roomButton.textContent = "Show QR";
  roomButton.setAttribute("aria-expanded", "false");
}
hideRoom();
roomButton.onclick = () => {
  if (!roomCard.hidden) return hideRoom();
  if (!shareDialog.open || !spinSecretPattern.test(ticketField.value)) return;
  const canvas = spinQr(roomPrefix + ticketField.value, 8);
  canvas.style.cssText =
    "display:block;width:min(100%,304px);height:auto;margin:14px auto";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Temporary read-only access to this draw");
  roomCard.append(
    canvas,
    "In Spin, choose Watch a draw, then Scan QR. Anyone with access to Spin and a copy of this code can watch until access ends.",
  );
  roomCard.hidden = false;
  roomButton.textContent = "Hide QR";
  roomButton.setAttribute("aria-expanded", "true");
};
shareDialog.addEventListener("close", hideRoom);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hideRoom();
});
window.addEventListener("pagehide", hideRoom);

const photo = document.createElement("input");
photo.type = "file";
photo.accept = "image/png,image/jpeg,image/webp";
photo.hidden = true;
photo.id = "watch-photo";
const scan = document.createElement("button");
scan.type = "button";
scan.id = "watch-scan";
scan.textContent = "Scan QR";
const guidance = document.createElement("small");
guidance.style.flexBasis = "100%";
guidance.textContent =
  "Take or choose a photo of the temporary QR. Spin reads the photo on this device.";
watchOpen.before(scan, photo);
watchOpen.after(guidance);
let scanNumber = 0;
function endScan() {
  scanNumber++;
  photo.value = "";
  watchOpen.disabled = transferring || playing;
}
watchCode.addEventListener("input", endScan);
scan.onclick = () => {
  if (playing || transferring || session?.status === "open") return;
  photo.click();
};
photo.onchange = async () => {
  const file = photo.files[0];
  endScan();
  if (!file || playing || transferring || byId("watch-fields").hidden) return;
  const number = scanNumber;
  watchCode.value = "";
  watchOpen.disabled = true;
  memberStatus.textContent = "Reading QR on this device…";
  const image = new Image();
  const url = URL.createObjectURL(file);
  const valid = () =>
    number === scanNumber &&
    !byId("watch-fields").hidden &&
    !playing &&
    !transferring;
  try {
    if (
      file.size > 12 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    )
      throw Error();
    image.src = url;
    await image.decode();
    if (!valid()) return;
    const scale = Math.min(
      1,
      1200 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = readRoomQr(pixels.data, pixels.width, pixels.height, {
      inversionAttempts: "dontInvert",
    })?.data;
    if (
      !data?.startsWith(roomPrefix) ||
      !spinSecretPattern.test(data.slice(roomPrefix.length))
    )
      throw Error();
    watchCode.value = data.slice(roomPrefix.length);
    memberStatus.textContent =
      "QR read. Choose Open shared draw to check access.";
    watchOpen.disabled = false;
    watchOpen.focus();
  } catch {
    if (valid())
      memberStatus.textContent =
        "Use a clear photo of the temporary QR from Share live draw or Share the result, or enter the code.";
  } finally {
    URL.revokeObjectURL(url);
    if (valid()) watchOpen.disabled = false;
  }
};
