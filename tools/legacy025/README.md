# Build for Oyster 0.25.0

Oyster 0.25.0 can accept a newer Release and still fail on the first agent call. Its caller record lacks the scope required by Puffball 0.30.2. This build uses Agar 0.12.0 and Puffball 0.6.0 on both sides of the App. The browser connects through Agar on this version.

Build with Node 24.21.0, npm 11.19.0, Git, tar and the pinned `create-fungi-app@0.0.437` CLI with `@fungi.computer/oyster@0.101.3`. The target host stays on 0.25.0. Its original builder requires Vite 8.2.2 and rejects the updated 8.2.6 recipe. Use the app CLI to select the updated HTML recipe. Direct packRelease still selects the earlier Vite recipe. Keep the older caller contract in the App source. The builder runs npm ci in a temporary source copy and needs access to the npm registry. Keep several gigabytes free.

From the collection root, set OYSTER_PROJECT to the absolute path of a build project such as spin-draw after running npm ci there. Start with one App.

```sh
OUT="$(mktemp -d)"
COMMIT="$(git rev-parse HEAD)"
node tools/legacy025/build.mjs "$OYSTER_PROJECT" "$OUT" "$COMMIT" spin-draw
printf '%s\n' "$OUT/$COMMIT/spin-draw/dist"
```

Pass more App directory names to build a subset. Omit all names to build the eleven. Choose a fresh output directory for a repeat run. The builder stops before overwriting an existing App directory.

Each output includes a local Git repository in `src` and the official Oyster packer's `dist`. Only the copy changes. It keeps the App ID, adds `-oyster025.1` to the version, uses the pinned dependency lock and switches the browser import. Link Check has its own lock for htmlparser2. The CLI snapshots the copy and creates a new release and artifact reference on each build. Keep the exact dist you tested, including release.json and every artifact.

The builder uploads nothing. Before installing on a shared host, test the exact files on an isolated Oyster of the same version. Open the App in the desktop and check an agent call with a temporary read grant. Revoke the grant and confirm access stops. For Spin Draw, paste the returned ticket into the App, advance once and reopen the downloaded file. Check the speaker and remaining order.
