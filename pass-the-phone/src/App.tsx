import { useState, useRef, useEffect } from "react";
import { read, score, bracket, deal, rule, resumeBracket } from "./backend/play.mjs";
import { send } from "./export.js";
import example from "./example.json";
import "./choice.css";
type Mode = keyof typeof example;
function Export({ title, text }: { title: string; text: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [note, update] = useState("");
  async function act(action: "saveFile" | "copyText") {
    const status = await send(action, text, title + ".txt");
    update(status);
    if (status.startsWith("Use")) {
      ref.current?.focus();
      ref.current?.select();
    }
  }
  return (
    <details>
      <summary>{title}</summary>
      <textarea
        readOnly
        ref={ref}
        aria-label={title}
        value={text}
        onFocus={(e) => e.target.select()}
      />
      <div className="row">
        <button onClick={() => act("saveFile")}>Save text</button>
        <button onClick={() => act("copyText")}>Copy</button>
      </div>
      <p role="status">{note}</p>
    </details>
  );
}
function Resume({pack, apply}: {
  pack: string;
  apply: (text: string, picks: number[]) => void;
}) {
  const [source, change] = useState("");
  const [error, warn] = useState("");
  return (
    <details>
      <summary>Resume a bracket</summary>
      <label>Paste a saved bracket or a Share round report
        <textarea value={source} onChange={e => { change(e.target.value); warn(""); }} />
      </label>
      <p>A saved bracket restores all eight names. For a report, load the original pack first.</p>
      <p role="alert">{error}</p>
      <button className="start" onClick={() => {
        try {
          const saved = resumeBracket(source, pack);
          apply(saved.pack, saved.picks);
        } catch (cause) {
          warn(cause instanceof Error ? cause.message : "Check the saved bracket.");
        }
      }}>Resume matches</button>
    </details>
  );
}
function Game({ mode, pack, save, onPass }: {
  mode: Mode;
  pack: string;
  save: (text: string) => void;
  onPass: () => void;
}) {
  const importVersion = useRef(0);

  const [edit, draft] = useState<string>();
  const [picks, set] = useState<number[]>([]);
  const [error, warn] = useState("");
  const [deck, shuffle] = useState<number[]>([]);
  const h = useRef<HTMLHeadingElement>(null);
  const last = useRef(-1000);
  const at = picks.length;
  const quiz = mode === "Quiz",
    cards = mode === "Cards";
  const limit = quiz ? 3 : cards ? 5 : 7;
  const done = at === limit;
  const parsed = read(mode, pack).rows!;
  const rows = parsed as string[];
  const questions = parsed as string[][];
  const match = bracket(rows, picks);
  const result = quiz && done ? score(questions, picks) : undefined;
  const history: string[] = cards
    ? picks.map((i) => rows[i])
    : quiz
      ? picks.map(
          (answer, i) =>
            questions[i + 1][answer + 1] + " → " + questions[0][answer],
        )
      : match.history.map(
          ({ pair, winner }) => pair.join(" vs ") + " → " + winner,
        );
  const title = cards
    ? at
      ? rows[picks[at - 1]]
      : "Draw a card to start."
    : done
      ? result?.label || match.winner
      : quiz
        ? questions[at + 1][0]
        : at < 4
          ? "Quarter-final " + (at + 1)
          : at < 6
            ? "Semi-final " + (at - 3)
            : "Final";
  const summary = [
    ...history,
    ...(quiz && done
      ? [
          questions[0]
            .map((name, i) => name + " " + result!.points[i])
            .join(", "),
          rule,
        ]
      : []),
    ...(done && !cards ? ["Winner — " + title] : []),
  ].join("\n");
  useEffect(() => {
    h.current?.focus();
  }, [at, edit !== undefined]);
  function reset() {
    set([]);
    shuffle([]);
    last.current = -1000;
  }
  function pick(i: number) {
    if (performance.now() - last.current < 260 || done) return;
    last.current = performance.now();
    const order = cards && !deck.length ? deal(rows) : deck;
    if (cards && !deck.length) shuffle(order);
    set((previous) =>
      previous.length === at ? [...previous, cards ? order[at] : i] : previous,
    );
  }
  if (edit !== undefined)
    return (
      <>
        <h1 ref={h} tabIndex={-1}>
          Remix {mode}
        </h1>
        <label htmlFor={"editor-" + mode}>
          {quiz
            ? "Line one names the three results. Add three lines with a question and three choices. Separate each part with |."
            : cards
              ? "Write 5 to 40 different prompts, one per line."
              : "Write eight different names in seed order, one per line."}
        </label>
        <textarea
          id={"editor-" + mode}
          value={edit}
          onChange={(e) => {
            importVersion.current++;
            draft(e.target.value);
            warn("");
          }}
        />
        <label>Open a {mode} pack
          <input type="file" accept=".txt,text/plain" style={{width:"100%",minHeight:44,fontSize:16}}
            onChange={async e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const request = ++importVersion.current;
              try {
                if (file.size > 32768) throw Error("Choose a text pack under 32 KB.");
                const text = await file.text();
                if (request !== importVersion.current) return;
                const {error} = read(mode,text);
                if (error) return warn(error + " Your draft is unchanged.");
                draft(text);
                warn("");
              } catch {
                if (request === importVersion.current) warn("Choose a readable text pack up to 32 KB.");
              }
            }}/>
        </label>
        <p role="alert">{error}</p>
        <button
          className="start"
          onClick={() => {
            const { error } = read(mode, edit);
            if (error) return warn(error);
            importVersion.current++;
            save(edit);
            reset();
            draft(undefined);
          }}
        >
          Use this pack
        </button>
        <button
          onClick={() => {
            importVersion.current++;
            draft(undefined);
            warn("");
          }}
        >
          Cancel
        </button>
      </>
    );
  return (
    <>
      <h1 tabIndex={-1} ref={h}>
        <small>
          {done
            ? "Complete"
            : mode + " · " + (cards ? at : at + 1) + " of " + limit}
        </small>
        {title}
      </h1>
      {!done &&
        (cards ? (
          <button className="start" onClick={() => pick(0)}>
            Draw card
          </button>
        ) : (
          <div className="options">
            {(quiz ? questions[at + 1].slice(1) : match.pair).map(
              (label: string, i: number) => (
                <button
                  key={i}
                  className={"pick side" + (i + 1)}
                  onClick={() => pick(i)}
                >
                  {label}
                </button>
              ),
            )}
          </div>
        ))}
      {result && (
        <section>
          <h2>Score</h2>
          {questions[0].map((label, i) => (
            <div key={label}>
              {label} · {result.points[i]}
            </div>
          ))}
          <p>
            {result.tie ? "Tie. " : ""}
            {rule}
          </p>
        </section>
      )}
      <div className="row">
        <button disabled={!at} onClick={() => set(picks.slice(0, -1))}>
          Undo
        </button>
        <button onClick={() => draft(pack)}>Remix</button>
        <button onClick={reset}>Reset</button>
      </div>
      {at > 0 && <button className="pass" onClick={onPass}>Pass to the next player</button>}
      {at > 0 && (
        <>
          <ol>
            {history.map((entry, i) => (
              <li key={i}>
                {entry}
                {mode === "Bracket" && (
                  <button onClick={() => set(picks.slice(0, i))}>
                    Replay match {i + 1}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <Export key={summary} title="Share round" text={summary} />
        </>
      )}
      {mode === "Bracket" && (at === 0 ? (
        <Resume pack={pack} apply={(original, turns) => {
          save(original);
          set(turns);
          last.current = performance.now();
        }} />
      ) : (
        <Export key={"resume-" + summary} title="Save bracket"
          text={JSON.stringify({format: "bracket/1", entries: rows, picks})} />
      ))}
      <Export title="Blank pack" text={pack} />
      <footer>
        {mode === "Bracket"
          ? "Save bracket includes all eight names and every pick. Replay clears that match and every later pick. "
          : ""}
        Your session stays in this tab. Copy a pack before closing.
      </footer>
    </>
  );
}
export function App() {
  const [mode, use] = useState<Mode>("Quiz");
  const [packs, setPacks] = useState<Partial<Record<Mode, string>>>({});
  const [handoff, stage] = useState<"confirm" | "ready" | null>(null);
  const pass = useRef<HTMLDialogElement>(null);
  const ready = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (handoff === "confirm") pass.current?.showModal();
    if (handoff === "ready") ready.current?.focus();
  }, [handoff]);
  // Unmount every mode so previous picks, card orders and drafts are gone.
  if (handoff === "ready") return (
    <main>
      <h1 tabIndex={-1} ref={ready}>Your turn</h1>
      <p>Three packs ready. The previous rounds have been cleared.</p>
      <button className="start" onClick={() => stage(null)}>Play {mode}</button>
    </main>
  );
  return (
    <main>
      <header>
        <strong>Pass the Phone</strong>
      </header>
      <nav className="row">
        {(Object.keys(example) as Mode[]).map((name) => (
          <button
            key={name}
            aria-pressed={mode === name}
            onClick={() => use(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {(Object.keys(example) as Mode[]).map((name) => (
        <section key={name} hidden={mode !== name}>
          <Game mode={name} pack={packs[name] ?? example[name].join("\n")}
            save={text => setPacks(old => ({ ...old, [name]: text }))}
            onPass={() => stage("confirm")} />
        </section>
      ))}
      <dialog ref={pass} aria-labelledby="pass-title" onCancel={() => stage(null)}>
        <h2 id="pass-title">Clear all three rounds?</h2>
        <p>This removes every pick, result and unfinished edit. Your packs stay. Files and the clipboard are separate.</p>
        <button onClick={() => { pass.current?.close(); stage(null); }}>Keep playing</button>
        <button className="start" onClick={() => stage("ready")}>Clear rounds and pass</button>
      </dialog>
    </main>
  );
}
