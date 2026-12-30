import { selection } from "./selection.ts";

// Route only the selected public IDs. No return URL is accepted from the caller.
export function afterResponse(
  apps: { share: string; profile: string },
  method: string,
  href: string,
  response: Response,
) {
  const address = new URL(href);
  const desktop = "/apps/tourtois/";
  if (address.pathname !== desktop && address.pathname !== "/login")
    return response;
  const item = selection(apps, address.searchParams);
  if (!item) return response;
  const params = new URLSearchParams({
    app: item.appId,
    intent: "navigate",
    [item.key]: item.value,
  });
  const mode = address.searchParams.get("mode");
  if (mode && /^[a-z-]{1,24}$/.test(mode)) params.set("mode", mode);
  const suffix = "?" + params.toString();
  const location = response.headers.get("location");
  function redirect(path: string) {
    const result = new Response(response.body, response);
    result.headers.set("Location", path + suffix);
    result.headers.set("Cache-Control", "no-store");
    return result;
  }
  if (address.pathname === desktop) {
    return method === "GET" && response.status === 302 && location === "/login"
      ? redirect("/login")
      : response;
  }
  if (method === "POST" && response.status === 303 && location === "/")
    return redirect(desktop);
  if (
    method !== "GET" ||
    response.status !== 200 ||
    !response.headers.get("content-type")?.startsWith("text/html")
  )
    return response;
  const result = new HTMLRewriter()
    .on('form[method="post"]', {
      element(el) {
        const action = el.getAttribute("action");
        if (action === "/login" || action === address.origin + "/login")
          el.setAttribute("action", "/login" + suffix);
      },
    })
    .transform(response);
  result.headers.set("Cache-Control", "no-store");
  return result;
}
