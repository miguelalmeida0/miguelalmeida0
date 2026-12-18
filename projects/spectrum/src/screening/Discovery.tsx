import { useMemo, useState } from "react";

import { audience } from "./cinema.ts";
import { byId, empty, readDiary, writeDiary, type Context, type Diary, type Impression, type Note } from "./experience.ts";
import { Notebook } from "./Notebook.tsx";
import { interests, windows } from "./interests.ts";
import { discover } from "./discover.ts";
import { Review } from "./Review.tsx";
import { explainOverlap } from "./overlap.ts";
import { ranking, type Run } from "./session.ts";

const percentage = (v: number | null) => (v === null ? "No history" : Math.round(v * 100) + "%");
function read() {
  try {
    return { data: readDiary(), error: false };
  } catch {
    return { data: empty(), error: true };
  }
}
function useJournal() {
  const [{ data, error }, set] = useState(read);
  const [now, clock] = useState(Date.now);
  function save(next: Diary) {
    try {
      writeDiary(next);
      set({ data: next, error: false });
    } catch {
      set({ data: next, error: true });
    }
    clock(Date.now());
  }

  return { data, error, save, now, clock };
}
export function PastFilms() {
  const { data, error, save, now, clock } = useJournal();
  const [id, select] = useState("");
  const note = data.notes.find((n) => n.id === id);
  if (!data.notes.length && !data.guests.length && !data.known.length) return null;
  return (
    <section className="past-films reel-report">
      {error && <p role="alert">Couldn’t save to this device.</p>}
      {note && (
        <div className="discovery-copy">
          <h3>{byId.get(note.id)!.film.title}</h3>
          <Review
            key={note.id}
            n={note}
            now={now}
            update={(n) => save({ ...data, notes: data.notes.map((item) => (item.id === n.id ? n : item)) })}
          />
          <button className="quiz-link" onClick={() => select("")}>
            Close film
          </button>
        </div>
      )}
      <Notebook
        now={now}
        data={data}
        favorites={[]}
        review={(value) => {
          select(value);
          clock(Date.now());
        }}
        save={save}
      />
    </section>
  );
}
export function Discovery({ s }: { s: Run }) {
  const { data, error, save, now, clock } = useJournal();
  const [context, change] = useState<Context>("solo");
  const [focus, select] = useState(-1);
  const [active, open] = useState("");
  const [skip, rotate] = useState(0);

  const groups = useMemo(() => interests(s), [s]);
  const rows = useMemo(() => ranking(s), [s]);
  const picks = useMemo(() => discover(rows, groups, data, context, now, focus), [rows, groups, data, context, now, focus]);
  const selected = picks.length ? picks[skip % picks.length] : undefined;
  const note = data.notes.find((n) => n.id === active);
  const c = note ? byId.get(note.id) : selected?.row.clip;
  const f = c?.film;
  function update(value: Note) {
    save({ ...data, notes: [...data.notes.filter((n) => n.id !== value.id), value] });
    open(value.id);
  }
  function choose(expected: Impression) {
    if (selected) update({ context, id: selected.row.clip.file, opened: Date.now(), expected, forecast: selected.forecast });
  }
  const review = (id: string) => {
    open(id);
    clock(Date.now());
    document.getElementById("discovery-heading")?.scrollIntoView({ block: "start" });
  };
  return (
    <section className="discovery" aria-labelledby="discovery-heading">
      <div className="discovery-bar">
        <h2 id="discovery-heading">Your next discovery</h2>
        {!note && (
          <button
            className="quiz-link"
            onClick={() => {
              change(context === "solo" ? "together" : "solo");
              rotate(0);
            }}
          >
            {context === "solo" ? "Watching alone" : "Watching together"} · Change
          </button>
        )}
      </div>
      {error && <p role="alert">Couldn’t read or save your history. Keep this page open or download your notes.</p>}
      {c && f ? (
        <div className="discovery-film">
          <a className="discovery-art" target="_blank" rel="noreferrer" href={f.source} aria-label={f.title + " on Apple TV"}>
            <img
              alt=""
              key={c.file}
              src={f.image.replace("400x600bb.png", "400x600bb.jpg")}
              onError={(e) => (e.currentTarget.hidden = true)}
            />
          </a>
          <div className="discovery-copy">
            <p className="reel-kicker">
              {f.year} · {f.genre} {f.director !== "Unknown" ? "· " + f.director : ""}
            </p>
            <h3 aria-live="polite" className="discovery-title">
              {f.title}
            </h3>
            {note ? (
              <>
                <Review key={note.id} n={note} update={update} now={now} />
                <div className="reel-actions">
                  <button
                    className="quiz-link"
                    onClick={() => {
                      open("");
                      rotate(0);
                    }}
                  >
                    Find another film →
                  </button>
                  <button
                    className="quiz-link"
                    onClick={() => {
                      save({ ...data, notes: data.notes.filter((n) => n.id !== note.id) });
                      open("");
                    }}
                  >
                    Remove this note
                  </button>
                </div>
              </>
            ) : (
              selected && (
                <>
                  {!audience[c.file]![0] && (
                    <p className="reel-note">Limited evidence · No direct ratings in the reference set.</p>
                  )}
                  <p>Before you see the trailer, how much do you think you’d enjoy this film?</p>
                  <div className="reel-actions first-impression">
                    <button className="quiz-link" onClick={() => choose(-1)}>
                      Probably not for me
                    </button>
                    <button className="quiz-link" onClick={() => choose(0)}>
                      Unsure
                    </button>
                    <button className="quiz-link" onClick={() => choose(1)}>
                      Looks promising
                    </button>
                  </div>
                  <details>
                    <summary>Why this film?</summary>
                    <p>
                      {selected.affinity > 0
                        ? explainOverlap(c, selected.closest)
                        : "This is a less familiar direction based on your screening."}{" "}
                      {selected.guestSupport > 0 ? "Someone with overlapping picks found it unexpectedly worthwhile." : ""}
                    </p>
                    <p>
                      Screening estimate against an average film · {percentage(selected.row.score)}. Audience alone ·{" "}
                      {percentage(selected.prior)}.{" "}
                      {audience[c.file]![0]! < 100 ? "Few or no reference ratings. Treat this as a tentative pick." : ""}
                    </p>
                    {windows[c.file] && (
                      <p>
                        Compared the timing of movement, light, cuts and sound across four sections of a{" "}
                        {windows[c.file]!.seconds}-second preview. Trailer edits may differ from the film.
                      </p>
                    )}
                    <p>
                      Viewing notes help choose this film separately from the locked screening score. Your first answers establish
                      a starting point.
                    </p>
                  </details>
                  <div className="reel-actions">
                    <button
                      className="quiz-link"
                      onClick={() => {
                        save({ ...data, known: [...data.known, c.file] });
                        rotate(0);
                      }}
                    >
                      Already seen
                    </button>
                    <button className="quiz-link" onClick={() => rotate(skip + 1)}>
                      Another suggestion →
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      ) : (
        <p>You’ve explored the available previews. Review your notes below.</p>
      )}
      {!note && groups.length > 1 && (
        <details className="report-pair">
          <summary>Explore a different side of your taste</summary>
          <p>Your choices formed {groups.length} groups. Follow one to change the recommendation.</p>
          {[{ title: "All my choices", examples: [] }, ...groups].map((group, i) => (
            <button
              key={i}
              className="reel-open"
              aria-pressed={i === focus + 1}
              onClick={() => {
                select(i - 1);
                rotate(0);
                review("");
              }}
            >
              {group.examples.map((x) => x.film.title).join(" · ") || group.title}
              <span>{i === focus + 1 ? "In use" : "Follow →"}</span>
            </button>
          ))}
        </details>
      )}
      <Notebook
        now={now}
        data={data}
        favorites={groups.flatMap((g) => g.examples.map((f) => f.file))}
        review={review}
        save={save}
      />
    </section>
  );
}
