# One-click downloads from Maestro

Private proposal for #37. No public deployment. The installed Share build does not call this route yet.

Oyster can open links. A normal app handler cannot fetch the live catalogue on the runtime examined. Give the existing revision-bound Maestro route a kit option so the same server can check public visibility, revision and file limits before returning a ZIP attachment. The patch keeps Studio access limited to file zero. The browser supplies no artwork URL, caption or file bytes.

## Repeat the comparison

Use a disposable App Composer checkout at 63098aa11c44a7efcf827f570114a760396b003e with its dependencies installed. Set HERE to this directory, SRC to the extracted five-client input and CATALOGUE to its list.json. From that checkout run

```sh
git apply --check "$HERE/post-kit.patch"
git apply "$HERE/post-kit.patch"
node --test tests/share-artwork-download-cors.test.mjs
cp "$HERE/compare.mjs" ./compare.mjs
node compare.mjs
```

The comparison uses the 21 bundled originals and replaces fetch in that process. Expect 21 identical ZIPs and 21 intentional rejection logs after changing a byte. The route tests also cover withdrawal, revision changes, timeouts, redirects, truncated responses and the size limit.

Before enabling the link, check the host budget and cache policy for server-side ZIP creation. Obtain public rollout approval. Verify that the deployed route returns a ZIP for file=kit with the original ID and revision. Only then wire the managed Share control to that URL. Test revocation and a changed revision from a second session. Preserve the local snapshot option and distinguish it from a freshly checked kit.
