import { useState } from "react";
import { byId, due, empty, exchange, readExchange, saveJSON, type Diary, type Note } from "./experience.ts";
type Props = { data: Diary; save: (data: Diary) => void; favorites: string[]; now: number; review: (id: string) => void };
export const expectation = (n: Note) => (n.expected < 0 ? "Low" : n.expected > 0 ? "High" : "Unsure");
export function Notebook({ data, save, now, favorites, review }: Props) {
  const [clear, ask] = useState(false);
  const [message, tell] = useState("");
  const pending = data.notes.filter((n) => (n.interested && n.worth === undefined) || due(n, now));
  const scored = data.notes.filter((n) => n.worth !== undefined);
  const surprises = scored.filter((n) => n.worth && n.expected < 0);
  const checked = scored.filter((n) => n.forecast.worth !== null);
  const brier = checked.reduce((sum, n) => sum + (n.forecast.worth! - Number(n.worth)) ** 2, 0) / checked.length;
  async function load(file: File) {
    try {
      if (file.size > 30000) throw Error();
      const guest = readExchange(JSON.parse(await file.text()));
      if (data.guests.some((g) => JSON.stringify(g) === JSON.stringify(guest))) return tell("Already imported.");
      if (data.guests.length >= 24) return tell("24 files saved. Clear imported files before adding more.");
      save({ ...data, guests: [...data.guests, guest] });
      tell("Imported. Shared discoveries count when your choices overlap.");
    } catch {
      tell("Choose a valid Spectrum discoveries file.");
    }
  }
  const list = (notes: Note[]) =>
    notes.map((n) => (
      <button key={n.id} className="reel-open" onClick={() => review(n.id)}>
        {byId.get(n.id)!.film.title}
        <span>
          {due(n, now)
            ? "Still with you?"
            : n.worth === undefined
              ? n.interested
                ? "How was it?"
                : n.interested === false
                  ? "Passed"
                  : "In progress"
              : n.worth
                ? "Worth it"
                : "Missed"}{" "}
          →
        </span>
      </button>
    ));
  return (
    <>
      {pending.length > 0 && (
        <div className="due-notes">
          <h3>Follow up on a film</h3>
          {list(pending)}
        </div>
      )}
      <details className="report-pair">
        <summary>
          Viewing history · {scored.length} watched · {surprises.length} unexpected wins
        </summary>
        <p>These notes stay in this browser across screenings. Only your answers below count as watching a film.</p>
        {checked.length > 0 && (
          <p>
            Worth watching · Brier error {brier.toFixed(3)} across {checked.length} earlier forecasts. Lower is better. A constant
            50/50 estimate scores 0.250.
          </p>
        )}
        {list([...data.notes].reverse())}
        <p>
          {data.known.length} already seen · {data.guests.length} discovery files imported
        </p>
        <div className="reel-actions">
          {!!data.notes.length && (
            <button
              className="quiz-link"
              onClick={() => saveJSON({ version: 1, notes: data.notes }, "Spectrum-viewing-notes.json")}
            >
              Save private notes
            </button>
          )}
          {data.known.length > 0 && (
            <button className="quiz-link" onClick={() => save({ ...data, known: [] })}>
              Restore excluded films
            </button>
          )}
          {clear ? (
            <>
              <button className="quiz-link" onClick={() => ask(false)}>
                Keep notes
              </button>
              <button
                className="quiz-link"
                onClick={() => {
                  save(empty());
                  ask(false);
                }}
              >
                Delete notes and imports permanently
              </button>
            </>
          ) : (
            <button className="quiz-link" onClick={() => ask(true)}>
              Clear viewing history
            </button>
          )}
        </div>
      </details>
      {favorites.length > 0 && (
        <details className="report-pair">
          <summary>Exchange discoveries</summary>
          <p>
            Compare with a friend by file. An exchange includes the IDs of your screening picks and up to 100 films you expected
            little from and later found worthwhile. Anyone with the file can identify those films. Your dates, notes and scores
            stay private.
          </p>
          {surprises.length > 0 ? (
            <button className="quiz-link" onClick={() => saveJSON(exchange(favorites, data.notes), "Spectrum-discoveries.json")}>
              Export {Math.min(100, surprises.length)} unexpected {surprises.length === 1 ? "win" : "wins"}
            </button>
          ) : (
            <p>You can export once you’ve found a film that beat a low expectation.</p>
          )}
          <label className="import-films">
            Import a friend’s discoveries{" "}
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
                e.target.value = "";
              }}
            />
          </label>
          {!!data.guests.length && (
            <button
              className="quiz-link"
              onClick={() => {
                save({ ...data, guests: [] });
                tell("Imports removed.");
              }}
            >
              Remove all imports
            </button>
          )}
          <p role="status">{message}</p>
        </details>
      )}
    </>
  );
}
