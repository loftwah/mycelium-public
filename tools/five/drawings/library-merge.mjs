// The editor regenerates text IDs, seed, timestamps and version nonces when
// constructing its stock blocks. Compare everything else, including bindings.
// Serialized into the reviewed browser bundle. Keep this function standalone.
export function mergeLibrary(current, incoming, isNew) {
  function builtIn(item) {
    return (
      item.status === "published" &&
      item.created === 1761350400000 &&
      item.id?.startsWith("ldraw-")
    );
  }
  function signature(item) {
    const labels = new Map();
    item.elements.forEach((el, i) => {
      if (el.type === "text" && el.containerId) labels.set(el.id, i);
    });
    const elements = item.elements.map((el) => {
      const { seed, versionNonce, updated, ...rest } = el;
      if (labels.has(rest.id)) rest.id = { caption: labels.get(rest.id) };
      if (Array.isArray(rest.boundElements))
        rest.boundElements = rest.boundElements.map((binding) =>
          binding.type === "text" && labels.has(binding.id)
            ? { ...binding, id: { caption: labels.get(binding.id) } }
            : binding,
        );
      return rest;
    });
    return JSON.stringify({ ...item, elements }, (_, v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return v;
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, v[k]]),
      );
    });
  }
  const added = [];
  const stock = new Map();
  function remember(item) {
    if (!builtIn(item)) return;
    if (!stock.has(item.id)) stock.set(item.id, new Set());
    stock.get(item.id).add(signature(item));
  }
  current.forEach(remember);
  for (const item of incoming) {
    if (builtIn(item) && stock.has(item.id)) {
      if (stock.get(item.id).has(signature(item))) continue;
    } else if (!isNew(current, item)) continue;
    added.push(item);
    remember(item);
  }
  return [...added, ...current];
}
