// Keep the IndexedDB store's key and value interface. Member persistence is
// deliberately separate from the native device store and requires opt-in.
export function memberLibrary(call, progress = () => {}) {
  let revision,
    enabled = false,
    tail = Promise.resolve(),
    stale = false;
  const serialize = (work) => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  const request = async (write, p) => {
    const result = await call(write ? "writeBeats" : "readBeats", p);
    if (result.status === 409 || result.status === 403) {
      stale = true;
      throw Error(
        "Library changed. Export this project before reopening Spin.",
      );
    }
    if (
      result.status !== 200 &&
      !(p.op === "get" && p.index === 0 && result.status === 404)
    )
      throw Error(
        "Could not confirm the library change. Export your project before leaving.",
      );
    return result;
  };
  const check = () => {
    if (stale || revision === undefined)
      throw Error("Reopen Spin to check the latest library.");
  };
  const begin = async () => {
    const result = await request(false, { op: "state" });
    revision = result.revision;
    enabled = result.enabled;
    return result;
  };
  const advance = async (data) => {
    check();
    const result = await request(true, { ...data, revision });
    if (result.revision !== revision + 1)
      throw Error("Could not confirm this save.");
    enabled = result.enabled;
    revision = result.revision;
  };
  async function batch(total, callback) {
    for (let n = 0; n < total; n += 4) {
      const jobs = Array.from({ length: Math.min(total - n, 4) }, (_, i) =>
        callback(n + i),
      );
      const done = await Promise.allSettled(jobs);
      for (const result of done)
        if (result.status === "rejected") throw result.reason;
      if (total > 4) progress(Math.min(n + 4, total), total);
    }
  }
  async function write(name, value) {
    const bytes = name.startsWith("user-")
      ? new Uint8Array(value)
      : new TextEncoder().encode(JSON.stringify(value));
    if (!bytes.length || bytes.length > 33554432)
      throw Error("Choose a nonempty file up to 32 MiB.");
    const total = Math.ceil(bytes.length / 24000),
      transfer = crypto.randomUUID();
    const put = async (index) => {
      const chunk = btoa(
        String.fromCharCode(
          ...bytes.subarray(index * 24000, (index + 1) * 24000),
        ),
      );
      const args = { op: "put", name, transfer, index, total, revision, chunk };
      try {
        await request(true, args);
      } catch (e) {
        if (stale) throw e;
        await request(true, args);
      }
    };
    await put(0);
    await batch(total - 1, (i) => put(i + 1));
    await advance({ op: "commit", name, total, transfer });
    return name;
  }
  async function get(name) {
    if (!name) {
      const names = [];
      while (true) {
        const { names: page } = await request(false, {
          op: "list",
          revision,
          offset: names.length,
        });
        names.push(...page);
        if (page.length < 24) return names.sort();
      }
    }
    const args = { op: "get", revision, name };
    const first = await request(false, { ...args, index: 0 });
    if (first.status === 404) return undefined;
    const { total } = first;
    if (!Number.isInteger(total) || total < 1 || total > 1399)
      throw Error("Invalid project size.");
    const bytes = new Uint8Array(total * 24000);
    let size;
    const append = (part, index) => {
      if (part.revision !== revision || part.total !== total || !part.chunk)
        throw Error("Incomplete project.");
      const raw = atob(part.chunk);
      if (index < total - 1 && raw.length !== 24000)
        throw Error("Incomplete project.");
      for (let i = 0; i < raw.length; i++)
        bytes[index * 24000 + i] = raw.charCodeAt(i);
      if (index === total - 1) size = index * 24000 + raw.length;
    };
    append(first, 0);
    await batch(total - 1, async (n) =>
      append(await request(false, { ...args, index: n + 1 }), n + 1),
    );
    if (name.startsWith("user-")) return bytes.buffer.slice(0, size);
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
  }
  return {
    get stale() {
      return stale;
    },
    get enabled() {
      return enabled;
    },
    state: () => serialize(begin),
    copy: (entries) =>
      serialize(async () => {
        check();
        if (enabled) throw Error("Account saving is already on.");
        await advance({ op: "beginCopy", count: entries.length });
        if (enabled) return "reopen";
        try {
          for (const [name, value] of entries) await write(name, value);
          await advance({ op: "finishCopy" });
          return "saved";
        } catch (error) {
          // The last response may have been lost. A stale revision must never
          // pause a successful copy or a different tab's changes.
          if (!stale) await advance({ op: "pause" }).catch(() => {});
          throw error;
        }
      }),
    change: (op) => serialize(() => advance({ op })),
    store: (name, value, remove = false) =>
      serialize(async () => {
        check();
        if (!enabled) throw Error("Account saving is off.");
        if (remove) return advance({ op: "remove", name });
        if (value === undefined) return get(name);
        return write(name, value);
      }),
  };
}
