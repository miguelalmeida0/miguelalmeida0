import { PastFilms } from "./Discovery.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  current,
  finished,
  start,
  replacePair,
  vote,
  TRAIN,
  TEST,
  MIN,
  forecast,
  model,
  type Run,
  type Choice,
} from "./session.ts";
import { save, restore, download } from "./history.ts";
import { streams, catalog } from "./catalog.ts";
import { plan } from "./plan.ts";
import { dispose } from "./media.ts";
import { Projection } from "./Projection.tsx";
import { Credits, Report, leaning } from "./Report.tsx";
import { move } from "../ui/motion.ts";
import "./screening.css";
function Intro({ go, prior, reset }: { go: () => void; prior: Run | undefined; reset: () => void }) {
  const complete = prior && finished(prior);
  return (
    <section className="reel-intro">
      <div className="reel-spread">
        <div>
          <p className="reel-kicker">Spectrum · {streams.length} film previews</p>
          <h1 className="quiz-q">
            {complete ? "Your screening." : prior ? "Pick up where you left off." : "Which film would you keep watching?"}
          </h1>
        </div>
        <div>
          <p className="reel-copy">
            {complete
              ? "Your choices and predictions are saved in this browser."
              : prior
                ? `You’ve answered ${prior.rounds.length + prior.answers.length} ${prior.rounds.length + prior.answers.length === 1 ? "pair" : "pairs"}. Your next pair is ready.`
                : `Choose between short trailer clips. After 5 to 12 picks, test four predictions and see how you’d rank ${catalog.length} titles.`}
          </p>
          <div className="reel-actions">
            <button type="button" className="quiz-go" onClick={() => go()}>
              {complete ? "See my results" : prior ? "Resume screening" : "Start screening"}
            </button>
            {prior && (
              <button className="quiz-link" onClick={reset}>
                Erase session
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="reel-stills">
        {["Inception", "Aftersun", "The Grand Budapest Hotel", "Parasite"].map((title) => {
          const f = streams.find((item) => item.title === title)!;
          return (
            <a target="_blank" rel="noreferrer" key={title} href={f.source} aria-label={title + " on Apple TV"}>
              <img
                fetchPriority="high"
                src={f.image.replace("400x600bb.png", "400x600bb.jpg")}
                alt=""
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
              />
              <span>{title}</span>
            </a>
          );
        })}
      </div>
      <div className="reel-foot">
        <span>8 seconds per clip · Streams from Apple · Some mature content</span>
        <span>Saved on this device only</span>
      </div>
      <PastFilms />
      <Credits />
    </section>
  );
}
export function Screening() {
  const root = useRef<HTMLDivElement>(null);
  const [s, set] = useState<Run | undefined>(restore);
  const [active, show] = useState(false);
  const [temporary, warn] = useState(false);
  const [fallback, reportFallback] = useState(false);
  const [muted, mute] = useState(false);
  const [confirm, ask] = useState(false);
  const [testing, begin] = useState(false);
  const complete = !!s && finished(s);
  const blind = !!s?.locked.length;
  const beforeTest = blind && !complete && !testing && !s.answers.length;
  const round = (s?.rounds.length ?? 0) + (s?.answers.length ?? 0);
  const pair = useMemo(
    () => (s && active && !complete && !beforeTest ? current(s) : undefined),
    [s, active, complete, beforeTest],
  );
  const hint = useMemo(() => (s && s.rounds.length >= 4 && !blind ? leaning(s)[0] : undefined), [s, blind]);
  useEffect(() => () => dispose(), []);
  useEffect(() => {
    root.current?.scrollTo(0, 0);
    root.current?.focus({ preventScroll: true });
  }, [active, round, beforeTest, confirm]);
  function commit(updated: Run) {
    warn(!save(updated));
    set(updated);
  }
  function go() {
    if (!s) commit(start(crypto.getRandomValues(new Uint32Array(1))[0]!));
    show(true);
  }
  function choose(c: Choice) {
    if (!s) return;
    reportFallback(false);
    commit(vote(s, c));
  }
  function erase() {
    reportFallback(false);
    warn(!save());
    set(undefined);
    ask(false);
    show(false);
    begin(false);
  }
  function leave() {
    move(
      () => {
        ask(false);
        show(false);
        begin(false);
      },
      { kind: "page" },
    );
  }
  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Taste discovery"
      data-keys="own"
      tabIndex={-1}
      className="quiz screening"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          if (confirm) ask(false);
          else leave();
        }
      }}
    >
      <header className="quiz-bar">
        <span className="quiz-brand">spectrum</span>
        {active && !complete && (
          <progress aria-label="Pairs completed" value={round} max={(blind ? s!.rounds.length : TRAIN) + TEST} />
        )}
        {active && (
          <button type="button" className="quiz-link" onClick={leave}>
            {complete ? "Back to start" : "Pause screening"}
          </button>
        )}
      </header>
      <div className="reel-body">
        {temporary && <p role="alert">Storage unavailable. Leave this screen and the session may be lost.</p>}
        {confirm ? (
          <section className="reel-lock">
            <h1 className="quiz-q">Erase your choices?</h1>
            <p className="reel-copy">
              This clears the screening and its predictions. Your viewing notes are separate. Delete them under “Viewing history”
              in your results.
            </p>
            <div className="reel-actions">
              <button className="quiz-go" onClick={() => ask(false)}>
                Keep session
              </button>
              <button className="quiz-link" onClick={erase}>
                Erase permanently
              </button>
            </div>
          </section>
        ) : !active || !s ? (
          <Intro go={go} prior={s} reset={() => ask(true)} />
        ) : complete ? (
          <Report s={s} exit={leave} reset={() => ask(true)} />
        ) : beforeTest ? (
          <section className="reel-lock">
            <p className="reel-kicker">{model(s).examples} training choices · 4 predictions saved</p>
            <h1 className="quiz-q">My picks are in.</h1>
            <p className="reel-copy">
              Eight different films. The model is frozen. I’ll reveal its picks after you’ve chosen. If you recognise either film,
              mark the pair as familiar and I’ll leave it out of the score.
            </p>
            <div className="reel-actions">
              <button className="quiz-go" onClick={() => begin(true)}>
                Play the blind test
              </button>
              <button className="quiz-link" onClick={() => download(s)}>
                Save predictions before playing
              </button>
            </div>
            <p className="reel-note">The saved file contains spoilers. Open it after the test.</p>
          </section>
        ) : pair ? (
          <section className="reel-stage">
            <div className="reel-heading">
              <div>
                <p className="reel-kicker" aria-live="polite">
                  {blind ? "Blind test · " + (s.answers.length + 1) + " of 4" : "Learning · " + (round + 1) + " of 12"}
                </p>
                <h1 className="quiz-q">Which would you keep watching?</h1>
              </div>
              <span className="reel-note">
                {blind
                  ? "Predictions locked"
                  : hint
                    ? "So far, you lean toward " + hint.label + "."
                    : round
                      ? model(s).examples + (model(s).examples === 1 ? " choice used" : " choices used")
                      : "Pick anytime. Press A or B."}
              </span>
            </div>
            {fallback && (
              <p className="reel-note" role="status">
                A preview didn’t load. Here’s another pair. No vote counted.
              </p>
            )}
            <Projection
              key={round + "-" + s.replacements.length}
              onUnavailable={
                !blind && s.replacements.filter((i) => i === round).length < 2
                  ? () => {
                      reportFallback(true);
                      commit(replacePair(s));
                    }
                  : undefined
              }
              pair={pair}
              blind={blind}
              onChoose={choose}
              muted={muted}
              mute={mute}
            />
            {!blind && model(s).examples >= MIN && (
              <div className="reel-secondary">
                {!s.local && plan(s, model(s)).stable && (
                  <span className="reel-note">Your leading pick looks stable. You can stop here.</span>
                )}
                <button className="quiz-link" onClick={() => commit({ ...s, locked: forecast(s) })}>
                  Test my predictions now
                </button>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
