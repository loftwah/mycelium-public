module.exports = (source) => {
  const once = (a, b) => {
    if (source.split(a).length !== 2) throw Error("Check editor hook " + a);
    source = source.replace(a, () => b);
  };
  once("function wheelCollection(change)", "function deviceCollection(change)");
  const anchor = "const message = find('editor-message');";
  once(
    anchor,
    anchor +
      "\n" +
      require("node:fs").readFileSync(__dirname + "/editor.js", "utf8"),
  );
  once(
    "const channel = typeof BroadcastChannel",
    "const channel = !portable && typeof BroadcastChannel",
  );
  once(
    "message.textContent = 'Changes only apply in this tab. Check your browser storage and try again.';",
    "message.textContent = portable ? 'Changes last until you leave. Save the wheel and download it to keep it.' : 'Changes only apply in this tab. Check your browser storage and try again.';",
  );
  once(
    "duplicate ? 'Copy saved on this device.'",
    "portable ? (duplicate ? 'Copy saved in this window.' : 'Wheel saved in this window.') : duplicate ? 'Copy saved on this device.'",
  );
  once(
    "function loadPreferences() {",
    `let framePrefs;
function loadPreferences() {
  if (window !== window.top && window.origin === 'null') return structuredClone(framePrefs ?? emptyPreferences());`,
  );
  once(
    "const storeField = (field, value) => {",
    `const storeField = (field, value) => {
    if (portable) {
      framePrefs = {...loadPreferences(), [field]: structuredClone(value)};
      return;
    }`,
  );
  once(
    "  showDraft(draft);",
    require("node:fs")
      .readFileSync(__dirname + "/draft.js", "utf8")
      .replace(
        /}\s*$/,
        () =>
          require("node:fs").readFileSync(__dirname + "/copies.js", "utf8") +
          "\n}",
      ) + "\n  showDraft(draft);",
  );
  once(
    "if (wheel) showDraft(structuredClone(wheel.draft));",
    "if (wheel) { undo.dispatchEvent(new CustomEvent('board-replace',{detail:null})); showDraft(structuredClone(wheel.draft)); }",
  );
  once(
    "question.value = draft.question || 'What should we pick?';",
    "question.value = portable && resumed ? draft.question : draft.question || 'What should we pick?';",
  );
  once(
    "const persist = (remember = false) => {",
    "let recovery;\n  const persist = (remember = false) => {\n    recovery?.changed();",
  );
  once(
    "function showDraft(next, resumed = false) {",
    "function showDraft(next, resumed = false) {\n    recovery?.pause();",
  );
  once(
    "/* installed recovery */",
    require("node:fs").readFileSync(__dirname + "/recovery.js", "utf8"),
  );
  return source;
};
