// Supply the tested desktop root explicitly when packaging for an installation.
export function profileDesktop(root, id) {
  const address = new URL(root);
  if (
    (address.protocol !== "https:" &&
      address.origin !== "http://127.0.0.1:19633") ||
    root !== address.origin + "/apps/tourtois/" ||
    !/^app_[a-zA-Z0-9_-]{1,96}$/.test(id)
  )
    throw Error(
      "Expected an HTTPS Tourtois desktop root and a registered app ID.",
    );
  address.search = new URLSearchParams({ app: id, intent: "navigate" });
  return address.href;
}
