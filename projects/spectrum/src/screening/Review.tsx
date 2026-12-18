import { useState } from "react";
import { byId, due, type Note } from "./experience.ts";
import { expectation } from "./Notebook.tsx";
const percentage = (v: number | null) => (v === null ? "No history" : Math.round(v * 100) + "%");
export function Review({ n, update, now }: { n: Note; update: (note: Note) => void; now: number }) {
  const c = byId.get(n.id)!;
  const [failed, fail] = useState(false);
  const mark = (worth: boolean) => update({ ...n, worth, watched: Date.now() });
  return (
    <>
      <p>First impression · {expectation(n)} expectations</p>
      {!failed && n.worth === undefined && (
        <video
          controls
          playsInline
          preload="metadata"
          aria-label="Discovery trailer"
          src={c.film.preview}
          onError={() => fail(true)}
        />
      )}
      {failed && <p>Preview unavailable. Try the film page below.</p>}
      <a href={c.film.source} target="_blank" rel="noreferrer">
        Open on Apple TV ↗
      </a>
      {n.interested === undefined ? (
        <>
          <h3>Would you watch it?</h3>
          <div className="reel-actions">
            <button className="quiz-go" onClick={() => update({ ...n, interested: true })}>
              Save for tonight
            </button>
            <button className="quiz-link" onClick={() => update({ ...n, interested: false })}>
              I’d pass
            </button>
          </div>
        </>
      ) : n.worth === undefined ? (
        <>
          <h3>{n.interested ? "Saved. Come back after the film." : "Passed for now."}</h3>
          <p>If you’ve watched the film, was it worth your time?</p>
          <div className="reel-actions">
            <button className="quiz-link" onClick={() => mark(true)}>
              Yes, worth it
            </button>
            <button className="quiz-link" onClick={() => mark(false)}>
              No, I’d skip it
            </button>
          </div>
        </>
      ) : (
        <>
          <h3>{n.worth ? (n.expected < 0 ? "An unexpected win." : "Worth your time.") : "This one missed."}</h3>
          {due(n, now) ? (
            <>
              <p>Has it stayed with you?</p>
              <div className="reel-actions">
                {[true, false].map((v) => (
                  <button key={String(v)} className="quiz-link" onClick={() => update({ ...n, lasting: v })}>
                    {v ? "Yes, still thinking about it" : "Not really"}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>
              {n.lasting === undefined
                ? "Come back in three days to see whether it stayed with you."
                : n.lasting
                  ? "Still with you."
                  : "It didn’t stay with you."}
            </p>
          )}
        </>
      )}
      <details>
        <summary>What Spectrum estimated beforehand</summary>
        <p>
          Expected enjoyment · {percentage(n.forecast.expectation)}
          <br />
          Would choose it · {percentage(n.forecast.attraction)}
          <br />
          Worth the evening · {percentage(n.forecast.worth)}
        </p>
        <p>
          Estimates from similar past notes, saved before your first answer. A missing answer leaves that estimate open. These are
          experimental.
        </p>
      </details>
    </>
  );
}
