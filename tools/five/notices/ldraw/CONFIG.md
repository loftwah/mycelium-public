# LDraw browser configuration

The Firebase configuration in LDraw’s original browser script matched the complete JSON string in the public [Excalidraw 0.18.1 npm archive](https://registry.npmjs.org/@excalidraw/excalidraw/-/excalidraw-0.18.1.tgz), file `dist/prod/chunk-ZUYEQ4TG.js`. The archive matched LDraw’s lockfile. No evidence tied that value to the owner’s accounts.

The production chunk and the snapshot each contain one declaration of `VITE_APP_FIREBASE_CONFIG`. Static inspection found no direct reads, Firebase initialization or Firestore calls in the snapshot. LDraw’s App.tsx at revision `8a55737`, lines 1506–1544, embeds the editor, serializes local drawings and remembers the personal library. The [separate upstream collaboration app](https://github.com/excalidraw/excalidraw/blob/v0.18.1/excalidraw-app/data/firebase.ts#L40-L79) reads the configuration to initialize Firebase and use room persistence and file storage.

A local editor build can omit those collaboration services. To remove the unused declaration, transform the pinned dependency during a fresh build and regenerate the output manifests. Verify local edits, file imports, exports, draft recovery and offline behaviour before using a changed build. Retain the Excalidraw licence.

[Firebase’s client key guidance](https://firebase.google.com/docs/projects/api-keys) distinguishes project identification from access controls. No key was exercised, no service permissions were checked and no network trace was taken. This inspection cannot rule out dynamic access. The original snapshot remains unchanged.
