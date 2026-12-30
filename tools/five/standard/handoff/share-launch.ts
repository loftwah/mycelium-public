import { selection } from "./selection.ts";
/** Optional standalone host adapter for registered Share and Linkarooie installations. */
export function shareLaunch(
  apps: { share: string; profile: string },
  browser: Window,
) {
  let checked = false;
  return async () => {
    if (checked) return null;
    checked = true;
    const address = new URL(browser.location.href);
    if (address.pathname !== "/apps/tourtois/") return null;
    const query = address.searchParams;
    const item = selection(apps, query);
    if (!item) return null;
    const { key, value } = item;
    for (const field of ["app", "intent", key]) query.delete(field);
    browser.history.replaceState(browser.history.state, "", address.href);
    return {
      appId: item.appId,
      intent: { kind: "navigate" as const, params: [{ key, value }] },
    };
  };
}
