# This or That

Use **Shuffle questions and sides** in Remix to preview a new order. Cancel returns to the existing game. After a round, **Shuffle and play** starts again with the questions and sides shuffled. Save any picks you want to keep first.

Play five rounds of an imaginary gig. Choose Remix to change the questions, paste a pack or open a plain text file. Choose Start a fresh game to clear earlier picks. Cancel keeps your run intact. Undo takes back the last answer. Share blank pack contains only the prompts and options. Save my picks contains your answers. In an embedded App choose Select text and use your device’s Copy command. A standalone page also offers a text download.

Use five, nine or eleven pairs, one per line. Write Left | Right or Question | Left | Right. You can use tabs instead. Each question can have up to 72 characters and each option up to 45. Keep the choices distinct.

Edit src/example.json for a different opening game. Run node check.mjs, npm ci and npm run build with Node 24.21. Use a separate identity for a remix. Install dist on a test Oyster under this-or-that. Retain the previous dist for rollback. Keep owner keys outside the project. No grants needed. Run the same checks before upgrading.

An authorised host agent can use forage.search with the query "validate" and call THIS_OR_THAT.validate with a pack string. The method receives the pack on the host. Use fictional input and send no answers. The browser performs its own checks locally.

Input rules adapted from loftwah/app-composer src/lib/this-or-that.ts at 31089d9fe9e2fb655326c9503561f8692e3f084d under MIT. Bundled dependencies retain their own licences. Private release candidate.
