import { metadata } from "./cinema.ts";
import { useMemo, useState } from "react";
import { asset } from "./media.ts";
import { evidence, streams } from "./catalog.ts";
import { ranking, type Run } from "./session.ts";

const normalize = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
type Entry = ReturnType<typeof ranking>[number];
function Preview({ row }: { row: Entry }) {
  const { film: f, file } = row.clip;
  const [error, setError] = useState(false);
  const url = f.preview;
  return (
    <>
      {url && !error && (
        <video
          controls
          playsInline
          preload="none"
          aria-label={"Preview of " + f.title}
          poster={f.local ? asset(file, "jpg") : f.image}
          src={url}
          onError={() => setError(true)}
        />
      )}
      {error && <p>Preview unavailable. Open the source below.</p>}
      <p>
        {f.director === "Unknown" ? "" : f.director + " · "}
        {f.genre} · {evidence(f)}
        {!f.local && " · " + metadata(row.clip)}
      </p>
      <p>
        {row.driver === "No clear signal" ? (
          row.driver
        ) : (
          <>
            {row.positive ? "Strongest match" : "Biggest mismatch"} · {row.driver}
          </>
        )}
      </p>
      <a href={f.source} target="_blank" rel="noreferrer">
        {f.local ? "Full film on Commons" : f.preview ? "View on Apple TV" : "Official trailer"}
      </a>
    </>
  );
}
export function Predictions({ s }: { s: Run }) {
  const rows = useMemo(() => ranking(s), [s]);
  const [query, search] = useState("");
  const [fresh, restrict] = useState(false);
  const [selected, open] = useState("");
  const [limit, more] = useState(15);
  const [pick, rotate] = useState(0);
  const unseen = rows.filter((r) => !r.seen && (s.local ? r.clip.film.local : r.clip.film.preview));
  const top = unseen[pick % unseen.length]!;
  const results = rows.filter(
    ({ clip: { film: f }, seen }) =>
      (!fresh || !seen) && normalize(f.title + " " + f.year + " " + f.director).includes(normalize(query)),
  );
  return (
    <>
      <section>
        <h2>One to keep watching</h2>
        <h3>
          {top.clip.film.title} · {top.clip.film.year}
        </h3>
        <Preview key={top.clip.file} row={top} />
        <div>
          <button className="quiz-link" onClick={() => rotate(pick + 1)}>
            Another unseen film →
          </button>
        </div>
      </section>
      <section className="rankings">
        <h2>Your ranking · {rows.length} films</h2>
        <p>
          All your A and B choices now count, including the test. The original predictions stay locked. The score estimates how
          often this film would beat an average film in a pair.
        </p>
        <p>
          {s.local
            ? "Offline scores use measurements from the short films."
            : `${streams.length} streaming previews. Scores combine film features and MovieLens data. Films without ratings borrow a weaker signal from related titles.`}{" "}
          Scores are estimates.
        </p>
        <div className="reel-actions">
          <input
            type="search"
            aria-label="Search predictions"
            placeholder="Find a film, director or year"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              more(15);
              open("");
            }}
          />
          <label>
            <input
              type="checkbox"
              checked={fresh}
              onChange={(e) => {
                restrict(e.target.checked);
                more(15);
                open("");
              }}
            />{" "}
            Hide films shown here
          </label>
        </div>
        <p role="status">
          {results.length
            ? results.length + (results.length === 1 ? " match" : " matches")
            : "No matching films. Try a different title or year."}
        </p>
        {results.slice(0, limit).map((row) => {
          const { film: f } = row.clip,
            active = selected === f.id;
          return (
            <div key={f.id} className="report-pair">
              <button className="rank-entry" aria-expanded={active} onClick={() => open(active ? "" : f.id)}>
                <span>#{row.rank}</span>
                <span>
                  {f.title}{" "}
                  <small>
                    {f.year}
                    {row.seen ? " · Shown" : ""}
                  </small>
                </span>
                <b>
                  {(100 * row.score).toFixed(1)}% {active ? "−" : "+"}
                </b>
              </button>
              {active && (
                <div className="rank-info">
                  <Preview row={row} />
                </div>
              )}
            </div>
          );
        })}
        {limit < results.length && (
          <button className="quiz-link" onClick={() => more(limit + 50)}>
            Show {Math.min(results.length - limit, 50)} more ↓
          </button>
        )}
      </section>
    </>
  );
}
