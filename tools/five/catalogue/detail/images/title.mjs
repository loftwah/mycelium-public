export function composerPageTitle(title) {
  const name = title.replace(/\b(?:App )?Composer\b/g, "Maestro");
  return /\bMaestro\b/.test(name) ? name : `${name} · Maestro`;
}
