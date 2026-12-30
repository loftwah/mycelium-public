import { shareLaunch } from "./share-launch.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
const id = "app_fixture";
const apps = { share: id, profile: "app_profile" };
const nav = "?app=app_fixture&intent=navigate";
function context(query, path = "/apps/tourtois/") {
  const state = { marker: "keep" };
  const changes = [];
  const location = new URL("https://example.invalid" + path + query);
  const history = {
    state,
    replaceState(s, title, address) {
      assert.equal(s, state);
      assert.equal(title, "");
      changes.push(address);
      location.href = address;
    },
  };
  return { take: shareLaunch(apps, { location, history }), changes, location };
}
for (const [key, value] of [
  ["artwork", "it-kept-working"],
  ["board", "four,three,two,one"],
  ["board", "alpha,beta"],
]) {
  test(key + " " + value + " once", async () => {
    const { take, changes, location } = context(
      nav + "&" + key + "=" + encodeURIComponent(value) + "&mode=window#anchor",
    );
    assert.deepEqual(await Promise.all([take(), take()]), [
      { appId: id, intent: { kind: "navigate", params: [{ key, value }] } },
      null,
    ]);
    assert.deepEqual(changes, [
      "https://example.invalid/apps/tourtois/?mode=window#anchor",
    ]);
    assert.equal(await context(location.search).take(), null);
  });
}
for (const query of [
  "",
  "?mode=test",
  "?app=app_fixture&intent=compose&text=test",
  nav,
  nav + "&artwork=",
  nav + "&artwork=one&app=app_fixture",
  nav + "&artwork=a&board=b,c",
  nav + "&artwork=a&intent=navigate",
  nav + "&artwork=a&extra=b",
  nav + "&board=a",
  nav + "&board=a,a",
  nav + "&board=a,b,c,d,e",
  nav + "&artwork=https%3A%2F%2Fexample.net",
  nav + "&artwork=a%0Ab",
  nav + "&artwork=" + "x".repeat(129),
  nav + "&artwork=a&mode=x&mode=y",
  nav.replace("fixture", "other") + "&artwork=one",
]) {
  test("ignore " + query.slice(0, 70), async () => {
    const { take, changes } = context(query);
    assert.equal(await take(), null);
    assert.deepEqual(changes, []);
  });
}
test("only the desktop can consume the link", async () => {
  const { take, changes } = context(nav + "&artwork=a", "/apps/other/");
  assert.equal(await take(), null);
  assert.deepEqual(changes, []);
});

import { afterResponse } from "./return-path.ts";
const desktop = "/apps/tourtois/",
  login = "/login",
  domain = "https://example.invalid",
  query = nav + "&artwork=it-kept-working";
for (const [method, path, status, target, next] of [
  ["GET", desktop, 302, login, login],
  ["POST", login, 303, "/", desktop],
]) {
  test(method + " carries a validated selection to a fixed destination", () => {
    const response = new Response(null, {
      status,
      headers: { location: target, "x-check": "keep" },
    });
    const result = afterResponse(apps, method, domain + path + query, response);
    assert.equal(result.headers.get("location"), next + query);
    assert.equal(result.status, status);
    assert.equal(result.headers.get("x-check"), "keep");
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("location"), target);
  });
  test(
    method + " leaves unrelated routes, selections and responses alone",
    () => {
      for (const [route, params, code, location, verb] of [
        ["/other", query, status, target, method],
        [path, "", status, target, method],
        [path, query.replace(id, "app_other"), status, target, method],
        [path, query + "&next=https://example.invalid", status, target, method],
        [path, query + "&artwork=b", status, target, method],
        [path, query, 307, target, method],
        [path, query, status, "/other", method],
        [path, query, status, target, "HEAD"],
      ]) {
        const response = new Response(null, {
          status: code,
          headers: { location },
        });
        assert.equal(
          afterResponse(apps, verb, domain + route + params, response),
          response,
        );
      }
    },
  );
}
test("profile stays bound to its own installation through sign-in", async () => {
  const search = "?app=app_profile&intent=navigate&profile=lark.studio-2";
  const { take } = context(search);
  assert.deepEqual(await take(), {
    appId: apps.profile,
    intent: {
      kind: "navigate",
      params: [{ key: "profile", value: "lark.studio-2" }],
    },
  });
  assert.equal(await take(), null);
  const redirect = new Response(null, {
    status: 303,
    headers: { location: "/" },
  });
  assert.equal(
    afterResponse(apps, "POST", domain + login + search, redirect).headers.get(
      "location",
    ),
    desktop + search,
  );
  for (const q of [
    nav + "&profile=lark",
    search + "&profile=lark",
    search + "&board=a,b",
    search + "&return=https://example.org",
    search.replace("profile=lark.studio-2", "artwork=abc"),
    ...["", ".hidden", "a%2Fb", "a%00", "a".repeat(41)].map((v) =>
      search.replace("lark.studio-2", v),
    ),
  ]) {
    assert.equal(await context(q).take(), null);
    assert.equal(
      afterResponse(apps, "POST", domain + login + q, redirect),
      redirect,
    );
  }
});

import { profileDesktop } from "../../profiles/desktop.mjs";
test("profile links use the configured desktop and manifest identity only", () => {
  const root = "https://team.example.org/apps/tourtois/";
  assert.equal(
    profileDesktop(root, apps.profile),
    root + "?app=app_profile&intent=navigate",
  );
  assert.equal(
    profileDesktop("http://127.0.0.1:19633/apps/tourtois/", apps.profile),
    "http://127.0.0.1:19633/apps/tourtois/?app=app_profile&intent=navigate",
  );
  for (const bad of [
    root + "?token=private",
    root + "#fragment",
    root.replace("team", "me@team"),
    root.replace("https", "http"),
    root + "../tourtois/",
    root.replace("tourtois", "other"),
    "file:///apps/tourtois/",
    "https://team.example.org/",
  ])
    assert.throws(() => profileDesktop(bad, apps.profile));
  for (const bad of ["", "app_", "app_x&profile=y", "app_x/other", "profile"])
    assert.throws(() => profileDesktop(root, bad));
});
