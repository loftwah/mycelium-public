import { fresh, position, place, result, validate } from "./engine.js";

// Files contain inputs, never an authoritative score. Rebuild every landing.
export const limit = 4096;
export function replay(raw) {
  if (
    !raw ||
    raw.app !== "dock-drop" ||
    raw.version !== 1 ||
    raw.type !== "replay" ||
    Object.keys(raw).sort().join() !== "app,seconds,settings,type,version" ||
    !Array.isArray(raw.seconds) ||
    !raw.seconds.length ||
    raw.seconds.length > limit
  )
    throw Error("Choose a Dock Drop replay.");
  const settings = validate(raw.settings);
  let state = fresh();
  const frames = [];
  for (const seconds of raw.seconds) {
    if (
      state.over ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > 86400
    )
      throw Error("Check the drop times.");
    const x = position(state, seconds, settings.pace);
    const next = place(state, x, settings.rescue);
    frames.push({ before: state, x, after: next, seconds });
    state = next;
  }
  if (!state.over) throw Error("This run has no final drop.");
  return {
    frames,
    result: result(state, settings),
    file: record(settings, raw.seconds),
  };
}

export function record(settings, seconds) {
  return {
    app: "dock-drop",
    version: 1,
    type: "replay",
    settings: validate(settings),
    seconds: [...seconds],
  };
}

// An opaque Oyster frame can deny localStorage. Never lose a score on returning
// to the menu, even if a write fails after an earlier read succeeded.
export function preferences(storage) {
  const memory = new Map();
  return {
    get(key) {
      if (memory.has(key)) return memory.get(key);
      try {
        return storage().getItem("dock:" + key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      memory.set(key, String(value));
      try {
        storage().setItem("dock:" + key, String(value));
      } catch {}
    },
  };
}
