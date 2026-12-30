import { useState } from "react";
import { editLineup } from "./backend/lineup.mjs";
import type { Sheet } from "./App";

export const pad = (n: number) => String(n).padStart(2, "0");

const icons = {
  undo: "M9 4 3 10l6 6M4 10h10a6 6 0 0 1 0 12h-3",
  redo: "M15 4l6 6-6 6m5-6H10a6 6 0 0 0 0 12h3",
  next: "M3 12h17m-7-7 7 7-7 7",
  back: "M21 12H4m7-7-7 7 7 7",
  shuffle:
    "M3 6h2c6 0 8 12 14 12h2m-4-4 4 4-4 4M3 18h2c2.5 0 4-2 5-3.5m4-5C15 8 17 6 19 6h2m-4-4 4 4-4 4",
  open: "M2 20V5h7l2 2h9v4M2 20l4-9h16l-4 9H2Z",
  save: "M3 16v5h18v-5M12 3v13m-6-6 6 6 6-6",
  stage: "M2 4h20v13H2ZM8 21h8m-4-4v4",
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      fill="none"
    >
      <path d={icons[name]} />
    </svg>
  );
}

// A fixed scale keeps the readout steady as the number of participants changes.
export function Dial({
  value,
  max,
  unit,
}: {
  value: number;
  max: number;
  unit: string;
}) {
  const fraction = Math.min(value / max, 1);
  return (
    <div className="dial" role="img" aria-label={unit + " " + value}>
      <svg viewBox="0 0 100 100">
        {Array.from({ length: 41 }, (_, i) => (
          <path
            key={i}
            d={i % 5 === 0 ? "M50 2v10" : "M50 2v6"}
            strokeWidth={i % 5 === 0 ? 3 : 1.8}
            stroke={
              value > 0 && i <= fraction * 40 ? "var(--signal)" : "#727984"
            }
            transform={`rotate(${i * 7 - 140} 50 50)`}
          />
        ))}
        <path
          transform={`rotate(${fraction * 280 - 140} 50 50)`}
          d="M50 15l-4-10h8Z"
          fill="var(--signal)"
        />
      </svg>
      <span>
        {pad(value)}
        <small>{unit}</small>
      </span>
    </div>
  );
}

export function Lineup({
  sheet,
  apply,
}: {
  sheet: Sheet;
  apply: (s: Sheet) => void;
}) {
  const turns: string[] = sheet.result!.turns!;
  const [index, choose] = useState(turns.length);
  const [label, rename] = useState("");
  const [position, place] = useState(turns.length);
  const [error, warn] = useState("");
  const adding = index === turns.length;
  function pick(i: number) {
    choose(i);
    rename(turns[i] ?? "");
    place(i);
    warn("");
  }
  function update(remove = false) {
    const next = editLineup(sheet, { index, label, position, remove });
    if ("error" in next) {
      warn(next.error || "Check the name and position.");
      return;
    }
    apply(next.sheet);
  }
  return (
    <details>
      <summary>Change line-up</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          update();
        }}
      >
        <label>
          Who?
          <select value={index} onChange={(e) => pick(Number(e.target.value))}>
            <option value={turns.length}>Late arrival</option>
            {turns.map((n, i) => (
              <option value={i} key={n}>
                {pad(i + 1)} · {n}
              </option>
            ))}
          </select>
        </label>
        <div className="entry">
          <label>
            Name
            <input
              autoComplete="off"
              value={label}
              onChange={(e) => {
                warn("");
                rename(e.target.value);
              }}
            />
          </label>
          <label>
            Position
            <select
              value={position}
              onChange={(e) => place(Number(e.target.value))}
            >
              {Array.from({ length: turns.length + Number(adding) }, (_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>To pass the mic, pick a name in the running order.</p>
        <div role="alert">{error}</div>
        <div className="pair">
          <button className="go">
            {adding ? "Add to order" : "Apply change"}
          </button>
          {!adding && (
            <button type="button" onClick={() => update(true)}>
              Withdraw
            </button>
          )}
        </div>
      </form>
    </details>
  );
}
