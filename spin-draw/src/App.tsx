import type { AppRoot } from "@fungi.computer/agar";
import { useEffect, useRef, useState } from "react";
import { round } from "./backend/round.mjs";
import { encode, operate, restore } from "./backend/session.mjs";
import { Dial, Icon, Lineup, pad } from "./controls";
import "./draw.css";

export type Sheet = {
  names: string;
  teams?: number;
  result?: ReturnType<typeof round>;
  cursor: number;
  stage?: { title: string; ahead: number };
};
const blank: Sheet = { names: "", cursor: 0 };
const defaultStage = { title: "", ahead: 0 };
const cacheKey = "spin-draw/1/tab";
function readTab() {
  try {
    return sessionStorage.getItem(cacheKey) ?? "";
  } catch {
    // A sandboxed App can reject storage access even before the first write.
    return null;
  }
}

export function App({ getHost }: { getHost: () => AppRoot | undefined }) {
  const [sheet, setSheet] = useState(blank);
  const [past, save] = useState<Sheet[]>([]);
  const [future, redo] = useState<Sheet[]>([]);
  const [error, warn] = useState("");
  const [note, status] = useState("");
  const [manual, setManual] = useState(false);
  const [present, stage] = useState(false);
  const [ticket, showTicket] = useState("");
  const [paste, setPaste] = useState("");
  const [tab, setTab] = useState(readTab);
  const [remember, toggle] = useState(false);
  const [storageIssue, setStorageIssue] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const copyBox = useRef<HTMLTextAreaElement>(null);
  const ticketBox = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(0);
  const typing = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const active = useRef<HTMLLIElement>(null);
  const { names, teams, result, cursor } = sheet;
  const { title, ahead } = sheet.stage ?? defaultStage;
  const turns: string[] = result?.turns ?? [];
  const groups: { name: string; members: string[] }[] | undefined =
    result?.groups;
  const count = names.split(/\r\n?|\n/).filter((s) => s.trim()).length;

  function change(next: Sheet, field = "") {
    if (field !== "history") {
      if (!field || field !== typing.current) save([...past.slice(-49), sheet]);
      redo([]);
    }
    typing.current = field;
    pending.current++;
    setSheet(next);
    showTicket("");
    if (!next.result) toggle(false);
    if (!next.result || next.teams) stage(false);
    warn("");
    status("");
    setManual(false);
  }
  function travel(back: boolean) {
    const stack = back ? past : future;
    if (!stack.length) return;
    if (back) {
      save(past.slice(0, -1));
      redo([...future, sheet]);
    } else {
      redo(future.slice(0, -1));
      save([...past, sheet]);
    }
    change(stack[stack.length - 1], "history");
  }
  function draw() {
    const next = round(names, teams);
    if (next.error) {
      warn(next.error);
      input.current?.focus();
      // Let someone correct a duplicate in a long class list without hunting for the line.
      const match = /^Name (\d+) repeats/.exec(next.error);
      if (match && input.current) {
        const row = Array.from(names.matchAll(/[^\n]+/g)).filter((m) =>
          m[0].trim(),
        )[Number(match[1]) - 1];
        if (row?.index !== undefined)
          input.current.setSelectionRange(row.index, row.index + row[0].length);
      }
      return;
    }
    change({ ...sheet, cursor: 0, result: next });
  }
  async function copyTicket() {
    const request = ++pending.current;
    try {
      await navigator.clipboard.writeText(ticket);
      if (request === pending.current)
        status("Ticket copied. Choose Paste a saved draw on the next screen.");
    } catch {
      if (request !== pending.current) return;
      ticketBox.current?.focus();
      ticketBox.current?.select();
      status("Use Copy on the selected ticket.");
    }
  }
  async function copy() {
    if (!result) return;
    const request = ++pending.current;
    try {
      await navigator.clipboard.writeText(result.order);
      if (request === pending.current) {
        setManual(false);
        status("Copied.");
      }
    } catch {
      if (request !== pending.current) return;
      setManual(true);
      status("Use Copy on the selected text below.");
      requestAnimationFrame(() => {
        if (request === pending.current) {
          copyBox.current?.focus();
          copyBox.current?.select();
        }
      });
    }
  }
  useEffect(() => {
    if (result) heading.current?.focus();
  }, [result, present]);
  useEffect(() => {
    const row = active.current;
    const list = row?.closest(".ticket");
    if (!list || !row || list.scrollHeight <= list.clientHeight) return;
    const top =
      row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (top < 0 || top + row.offsetHeight > list.clientHeight)
      list.scrollTop += top - (list.clientHeight - row.offsetHeight) / 2;
  }, [cursor, result, present]);
  useEffect(() => {
    if (!remember || !sheet.result) return;
    try {
      const text = encode(sheet);
      sessionStorage.setItem(cacheKey, text);
      setTab(text);
      setStorageIssue("");
    } catch {
      toggle(false);
      setStorageIssue(
        "This tab couldn’t save your turn. Use Save draw to keep a copy.",
      );
    }
  }, [sheet, remember]);
  function forget() {
    toggle(false);
    try {
      sessionStorage.removeItem(cacheKey);
      setTab("");
      setStorageIssue("");
    } catch {
      setStorageIssue(
        "Couldn’t clear the saved draw. Close this tab when you finish.",
      );
    }
  }
  const step = (offset: number) =>
    change({ ...sheet, cursor: cursor + offset });
  function openDraw(text: string) {
    const loaded = restore(text);
    if ("error" in loaded)
      return warn(loaded.error || "Choose a Spin Draw file.");
    change(loaded.sheet);
    setPaste("");
  }
  async function readFile(selected: File) {
    const request = ++pending.current;
    try {
      if (selected.size > 65536) throw new Error();
      const text = await selected.text();
      if (request === pending.current) openDraw(text);
    } catch {
      if (request === pending.current)
        warn("Choose a Spin Draw file under 64 KB.");
    }
  }
  async function download() {
    const request = ++pending.current;
    const text = encode(sheet);
    const name = "spin-draw.json";
    const mime = "application/json";
    showTicket(text);
    setManual(false);
    status("");
    try {
      if (window.parent !== window) {
        const action = await getHost()?.ui.requestBrowserAction({
          kind: "saveFile",
          name,
          mime,
          bytes: new TextEncoder().encode(text),
        });
        if (request !== pending.current) return;
        if (action?.kind !== "saved") {
          status("Download unavailable. Copy the ticket below.");
          return;
        }
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([text], { type: mime }));
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      status("Check your downloads for spin-draw.json.");
    } catch {
      if (request === pending.current)
        status("Download unavailable. Copy the ticket below.");
    }
  }
  useEffect(() => {
    if (!present) return;
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (e.key === "Escape") stage(false);
      else if (e.key === "ArrowRight" && cursor < turns.length - 1) step(1);
      else if (e.key === "ArrowLeft" && cursor > 0) step(-1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [present, sheet]);

  const settings = !teams && (
    <details>
      <summary>Stage settings</summary>
      <label>
        Event name
        <input
          value={title}
          maxLength={48}
          placeholder="Thursday night"
          onChange={(e) =>
            change(
              {
                ...sheet,
                stage: {
                  ahead,
                  title: e.target.value.replace(
                    /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,
                    "",
                  ),
                },
              },
              "title",
            )
          }
        />
      </label>
      <label>
        Show on stage
        <select
          value={ahead}
          onChange={(e) =>
            change({
              ...sheet,
              stage: { title, ahead: Number(e.target.value) },
            })
          }
        >
          <option value={0}>Current speaker only</option>
          <option value={1}>Current and next</option>
          <option value={2}>Current and next two</option>
        </select>
      </label>
      <button
        onClick={() =>
          change({
            ...sheet,
            stage: { title: title.trim() || "Thursday night", ahead: 2 },
          })
        }
      >
        Use open mic settings
      </button>
    </details>
  );

  return (
    <main className={present ? "present" : result ? "running" : undefined}>
      <header>
        <strong>
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="23" />
            <g stroke="white" strokeWidth="5" transform="rotate(-34 24 24)">
              <path d="M10 24h28M15 15h18M15 33h18" />
            </g>
          </svg>
          Spin Draw
        </strong>
        <div className="history">
          <button
            disabled={!past.length}
            onClick={() => travel(true)}
            aria-label="Undo"
          >
            <Icon name="undo" />
            <span>Undo</span>
          </button>
          <button
            disabled={!future.length}
            onClick={() => travel(false)}
            aria-label="Redo"
          >
            <Icon name="redo" />
            <span>Redo</span>
          </button>
        </div>
      </header>
      {!result ? (
        <>
          {tab && (
            <div className="pair">
              <button onClick={() => openDraw(tab)}>Resume last draw</button>
              <button onClick={forget}>Forget saved draw</button>
            </div>
          )}
          <div className="screen">
            <div className="face">
              <h1>{teams ? "Who’s together?" : "Who goes first?"}</h1>
              <Dial
                value={count}
                max={160}
                unit={count === 1 ? "Name" : "Names"}
              />
            </div>
            <label htmlFor="names">Enter 2–160 names, one per line.</label>
            <textarea
              ref={input}
              id="names"
              aria-invalid={!!error}
              aria-describedby="error"
              rows={5}
              placeholder={"River\nJo\nSam"}
              value={names}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) =>
                change({ ...sheet, names: e.target.value }, "names")
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  draw();
                }
              }}
            />
            <div className="bar">
              <span aria-live="polite">
                {count < 2
                  ? "Add " + (2 - count) + (count === 1 ? " more" : " names")
                  : count > 160
                    ? "Remove " + (count - 160)
                    : teams
                      ? teams + " teams"
                      : "Speaking order"}
              </span>
              <button
                disabled={!names}
                onClick={() => change({ ...sheet, names: "" })}
              >
                Clear
              </button>
            </div>
          </div>
          <div role="alert" id="error">
            {error}
          </div>
          <div className="switch" role="group" aria-label="Draw type">
            <button
              aria-pressed={!teams}
              onClick={() => teams && change({ ...sheet, teams: undefined })}
            >
              Order
            </button>
            <button
              aria-pressed={!!teams}
              onClick={() => !teams && change({ ...sheet, teams: 2 })}
            >
              Teams
            </button>
          </div>
          {teams && (
            <label className="team">
              Number of teams
              <select
                value={teams}
                onChange={(e) =>
                  change({ ...sheet, teams: Number(e.target.value) })
                }
              >
                {Array.from({ length: 11 }, (_, i) => (
                  <option key={i}>{i + 2}</option>
                ))}
              </select>
            </label>
          )}
          <button className="go draw" onClick={draw}>
            {teams ? "Draw teams" : "Draw order"} <Icon name="shuffle" />
          </button>
          <div className="pair">
            <button
              onClick={() =>
                change({ ...sheet, names: "River\nJo\nSam\nMoss\nPippa" })
              }
            >
              Try five names
            </button>
            <button onClick={() => file.current?.click()}>
              <Icon name="open" />
              Open draw
            </button>
          </div>
          <input
            ref={file}
            aria-label="Open a Spin Draw file"
            type="file"
            hidden
            accept=".json,application/json"
            onChange={(e) => {
              const selected = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (selected) readFile(selected);
            }}
          />
          {settings}
          <details>
            <summary>Paste a saved draw</summary>
            <label>
              Ticket from a file or agent
              <textarea
                rows={3}
                value={paste}
                onChange={(e) => {
                  setPaste(e.target.value);
                  warn("");
                }}
              />
            </label>
            <button onClick={() => openDraw(paste)}>Resume draw</button>
            {error && <p className="invalid">{error}</p>}
          </details>
        </>
      ) : (
        <div className="desk">
          <div className="deck">
            <div className="screen display">
              <div className="face">
                <h1 ref={heading} tabIndex={-1} aria-describedby="current">
                  {groups ? "Teams" : title.trim() || "Speaking order"}
                </h1>
                {!groups && (
                  <Dial value={cursor + 1} max={turns.length} unit="Turn" />
                )}
              </div>
              <div
                className={
                  turns.some((n) => n.length > 11) ? "long" : undefined
                }
                aria-live="polite"
                aria-atomic="true"
              >
                <div className="stage">
                  {!groups &&
                    turns.map((name) => (
                      <span key={name} aria-hidden="true" className="measure">
                        <bdi>{name}</bdi>
                      </span>
                    ))}
                  <b id="current" key={cursor}>
                    {groups ? (
                      groups.length + " teams"
                    ) : (
                      <bdi>{turns[cursor]}</bdi>
                    )}
                  </b>
                </div>
                <div className="meter">
                  {groups
                    ? turns.length + " people"
                    : pad(cursor + 1) + " / " + pad(turns.length)}
                  {!groups && (
                    <progress
                      value={cursor + 1}
                      max={turns.length}
                      aria-label="Speaking order progress"
                    />
                  )}
                </div>
                {!groups && ahead > 0 && (
                  <div className="upcoming">
                    {Array.from({ length: ahead }, (_, i) => (
                      <div key={i}>
                        <span>{i ? "Then" : "Next"}</span>
                        <bdi>{turns[cursor + 1 + i] ?? "—"}</bdi>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {!groups && (
              <>
                <div className="pair transport">
                  <button disabled={!cursor} onClick={() => step(-1)}>
                    <Icon name="back" />
                    Back
                  </button>
                  <button
                    className="go"
                    disabled={cursor === turns.length - 1}
                    onClick={() => step(1)}
                  >
                    {cursor === turns.length - 1 ? (
                      "Last turn"
                    ) : (
                      <>
                        Next
                        <Icon name="next" />
                      </>
                    )}
                  </button>
                </div>
                <div className="pair">
                  <button onClick={() => stage(!present)}>
                    <Icon name="stage" />
                    {present ? "Exit stage" : "Present"}
                  </button>
                  <button
                    disabled={cursor === turns.length - 1}
                    onClick={() => {
                      const moved = operate({
                        ticket: encode(sheet),
                        action: "defer",
                        names: undefined,
                        teams: undefined,
                      });
                      if ("ticket" in moved) openDraw(moved.ticket);
                    }}
                  >
                    Move to end
                  </button>
                </div>
              </>
            )}
            {!present && (
              <>
                <div className="pair">
                  <button
                    onClick={download}
                    aria-describedby={
                      tab === null || storageIssue ? "storage-note" : undefined
                    }
                  >
                    <Icon name="save" />
                    Save draw
                  </button>
                  <button onClick={copy}>
                    {groups ? "Copy teams" : "Copy order"}
                  </button>
                </div>
                {storageIssue ? (
                  <div id="storage-note" role="alert">
                    {storageIssue}
                  </div>
                ) : tab === null ? (
                  <p id="storage-note">
                    This tab can’t remember your turn. Use Save draw before
                    leaving.
                  </p>
                ) : null}
                <div role="status">{note}</div>
                {manual && (
                  <textarea
                    ref={copyBox}
                    readOnly
                    aria-label="Copy manually"
                    value={result.order}
                  />
                )}
                {ticket && (
                  <>
                    <label className="saved">
                      {groups
                        ? "Keep these teams."
                        : `Resume at turn ${cursor + 1} of ${turns.length}.`}{" "}
                      The ticket includes every name.
                      <textarea
                        ref={ticketBox}
                        readOnly
                        rows={2}
                        value={ticket}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <button onClick={copyTicket}>Copy ticket</button>
                  </>
                )}
                <div className="pair">
                  <button
                    onClick={() => {
                      change({ ...sheet, result: undefined, cursor: 0 });
                      requestAnimationFrame(() => input.current?.focus());
                    }}
                  >
                    Edit list
                  </button>
                  <button onClick={draw}>Shuffle again</button>
                </div>
                {!groups && (
                  <Lineup
                    key={JSON.stringify(turns)}
                    sheet={sheet}
                    apply={change}
                  />
                )}
                {settings}
                {tab !== null && !storageIssue && (
                  <label className="remember">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) =>
                        e.target.checked ? toggle(true) : forget()
                      }
                    />
                    {tab && !remember
                      ? "Replace the saved draw in this tab"
                      : "Remember my latest draw in this tab"}
                  </label>
                )}
                {tab && !remember && (
                  <button onClick={forget}>Forget saved draw</button>
                )}
              </>
            )}
          </div>
          {!present && (
            <div className="ticket">
              {groups ? (
                groups.map((g) => (
                  <section key={g.name}>
                    <h2>{g.name}</h2>
                    <ul>
                      {g.members.map((person) => (
                        <li key={person}>
                          <bdi>{person}</bdi>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              ) : (
                <>
                  <h2>Running order</h2>
                  <ol>
                    {turns.map((person, i) => (
                      <li
                        key={person}
                        ref={cursor === i ? active : undefined}
                        aria-current={cursor === i ? "step" : undefined}
                      >
                        <button
                          onClick={() => {
                            if (i !== cursor) change({ ...sheet, cursor: i });
                            heading.current?.focus();
                          }}
                        >
                          <span>
                            <span className="sr">Go to turn </span>
                            {pad(i + 1)}
                          </span>{" "}
                          <bdi>{person}</bdi>
                        </button>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {storageIssue && !result && <div role="alert">{storageIssue}</div>}
      <footer>
        {present
          ? "Use the arrow keys to change speakers. Escape leaves the stage."
          : "Saved draws and tickets include every name. Keep a copy before closing this tab."}
      </footer>
    </main>
  );
}
