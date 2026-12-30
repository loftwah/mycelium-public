import { send } from "./export.js";
import { useState, useRef, useEffect } from "react";
import { parse, share, shufflePack } from "./backend/pairs.mjs";
import example from "./example.json";
import "./choice.css";
const sample = example.join("\n");
function Export({ text, title }: { text: string; title: string }) {
  const [status, announce] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <details>
      <summary>{title}</summary>
      <textarea
        ref={field}
        aria-label={title}
        readOnly
        onFocus={(e) => e.target.select()}
        value={text}
      />
      <button
        onClick={() => {
          field.current?.focus();
          field.current?.select();
        }}
      >
        Select text
      </button>
      {window.parent !== window && (
        <button onClick={async () => {
          const message = await send("saveFile", text, title + ".txt");
          if (message.startsWith("Use")) {
            field.current?.focus();
            field.current?.select();
          }
          announce(message);
        }}>Save text</button>
      )}
      <p role="status">{status || "Choose Select text, then use your device’s Copy command."}</p>
      {window.parent === window && (
        <a
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}
          download={title + ".txt"}
        >
          Download text
        </a>
      )}
    </details>
  );
}
export function App() {
  const [pack, save] = useState(sample);
  const [draft, edit] = useState<string>();
  const [answers, choose] = useState<number[]>([]);
  const [error, warn] = useState("");
  const [loading, load] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const generation = useRef(0);
  const last = useRef(-1000);
  const rows: string[][] = parse(pack).rows!;
  const at = answers.length;
  const done = at === rows.length;
  useEffect(() => {
    heading.current?.focus();
  }, [at, draft !== undefined]);
  function change(text: string) {
    generation.current++;
    edit(text);
    warn("");
    load(false);
  }
  function start(text: string) {
    const result = parse(text);
    if (result.error) {
      warn(result.error);
      return;
    }
    generation.current++;
    save(text);
    edit(undefined);
    warn("");
    choose([]);
  }
  async function read(file?: File) {
    if (!file) return;
    if (file.size > 32768) {
      warn("Choose a text file up to 32 KB.");
      return;
    }
    const request = ++generation.current;
    load(true);
    try {
      const value = await file.text();
      if (request === generation.current) {
        const result = parse(value);
        if (result.error) warn(result.error + " Your draft is unchanged.");
        else change(value);
      }
    } catch {
      if (request === generation.current)
        warn("Could not read that file. Paste the choices below.");
    } finally {
      if (request === generation.current) load(false);
    }
  }
  function pick(side: number) {
    const now = performance.now();
    if (now - last.current < 260) return;
    last.current = now;
    choose((previous) =>
      previous.length === at ? [...previous, side] : previous,
    );
  }
  return (
    <main>
      <header>
        <strong>
          This <i>or</i> That
        </strong>
        <span>
          {draft !== undefined
            ? "EDIT"
            : done
              ? "FINISH"
              : at + 1 + " / " + rows.length}
        </span>
      </header>
      {draft !== undefined ? (
        <>
          <h1 ref={heading} tabIndex={-1}>
            Make a pack
          </h1>
          <button disabled={loading} onClick={() => {
            const { rows, error } = parse(draft);
            if (!rows) return warn(error || "Check the choices.");
            change(shufflePack(rows));
          }}>Shuffle questions and sides</button>
          <label htmlFor="pairs">
            Enter 5, 9 or 11 lines. Use a | or a tab between choices. You can
            add a question first.
          </label>
          <textarea
            id="pairs"
            aria-describedby="error"
            value={draft}
            placeholder="Summer | Winter"
            onChange={(e) => change(e.target.value)}
          />
          <label>
            Open a text pack
            <input
              type="file"
              disabled={loading}
              accept=".txt,text/plain"
              onChange={(e) => {
                read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <p role="alert" id="error">
            {loading ? "Reading the pack…" : error}
          </p>
          <button
            className="start"
            disabled={loading}
            onClick={() => start(draft)}
          >
            Start a fresh game
          </button>
          <button
            onClick={() => {
              generation.current++;
              edit(undefined);
              warn("");
              load(false);
            }}
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          {done ? (
            <>
              <h1 tabIndex={-1} ref={heading}>
                Your picks
              </h1>
              <ol>
                {answers.map((side, i) => (
                  <li key={i}>{rows[i][side]}</li>
                ))}
              </ol>
              <Export
                title="Save my picks"
                text={answers
                  .map((side, i) => i + 1 + ". " + rows[i][side])
                  .join("\n")}
              />
              <button onClick={() => start(shufflePack(rows))}>Shuffle and play</button>
              <button className="start" onClick={() => choose([])}>
                Play again
              </button>
            </>
          ) : (
            <>
              <div className="track" aria-hidden="true">
                {rows.map((_, i) => (
                  <span key={i} className={i < at ? "filled" : ""} />
                ))}
              </div>
              <h1 ref={heading} tabIndex={-1}>
                <small>
                  Question {at + 1} of {rows.length}
                </small>
                {rows[at][0]}
              </h1>
              <div className="options">
                {[1, 2].map((side) => (
                  <button
                    key={side}
                    className={"pick side" + side}
                    onClick={() => pick(side)}
                  >
                    <b aria-hidden="true">{side === 1 ? "A" : "B"}</b>
                    {rows[at][side]}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="row">
            <button disabled={!at} onClick={() => choose(answers.slice(0, -1))}>
              Undo
            </button>
            <button onClick={() => change(pack)}>Remix</button>
          </div>
          <Export title="Share blank pack" text={share(rows)} />
          <footer>
            Only the questions and choices go in the blank pack. Your picks stay
            in this tab unless you save them.
          </footer>
        </>
      )}
    </main>
  );
}
