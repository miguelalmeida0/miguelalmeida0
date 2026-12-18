import { Discovery } from "./Discovery.tsx";
import { reasons, priorChoice } from "./cinema.ts";
import { Predictions } from "./Predictions.tsx";
import { time } from "./media.ts";
import { download } from "./history.ts";
import { model, training, tests, evaluate, labels, type Run, type Film } from "./session.ts";

export function Credits() {
  return (
    <details className="screen-credits">
      <summary>Film credits &amp; licences</summary>
      <p>
        Film previews stream directly from Apple. Follow the links to find each film on Apple TV. Availability varies by region.
      </p>
      <p>
        Research edition. MovieLens 32M, GroupLens, University of Minnesota. F. Maxwell Harper and Joseph A. Konstan (2015),{" "}
        <a href="https://doi.org/10.1145/2827872" target="_blank" rel="noreferrer">
          The MovieLens Datasets
        </a>
        .{" "}
        <a href="/MovieLens-README.txt" target="_blank" rel="noreferrer">
          Research use terms
        </a>{" "}
        apply to the derived rating data.
      </p>
    </details>
  );
}
export function leaning(s: Run) {
  const learner = model(s);
  const sorted = learner.weights
    .slice(0, labels.length)
    .map((v, i) => ({ i, v, strength: Math.abs(v) / Math.sqrt(learner.covariance[i]![i]!) }))
    .sort((a, b) => b.strength - a.strength);
  return sorted
    .map(({ i, v, strength }) => {
      const relevant = s.rounds.filter(
        (r) => (r.choice === "a" || r.choice === "b") && Math.abs(training[r.a]!.x[i]! - training[r.b]!.x[i]!) > 0.16,
      );
      const agree = relevant.filter((r) => training[r.a]!.x[i]! > training[r.b]!.x[i]! === (r.choice === "a" ? v > 0 : v < 0));
      return { i, label: labels[i]![v > 0 ? 0 : 1], strength, agree: agree.length, n: relevant.length };
    })
    .filter((x) => x.n >= 3 && x.agree > x.n / 2 && x.strength > 0.25);
}
function Source({ film }: { film: Film }) {
  return (
    <a target="_blank" rel="noreferrer" href={film.source}>
      {film.title}
    </a>
  );
}
export function Report({ s, reset, exit }: { s: Run; reset: () => void; exit: () => void }) {
  const result = evaluate(s);
  const learner = model(s);
  const changed = s.locked.flatMap((p, i) => {
    const answer = s.answers[i];
    const baseline = priorChoice(tests[p.a]!, tests[p.b]!);
    return baseline && p.prediction && baseline !== p.prediction && (answer === "a" || answer === "b")
      ? [answer === p.prediction]
      : [];
  });
  const signal = leaning(s).slice(0, 3);
  return (
    <section className="reel-report">
      <p className="reel-kicker">Your screening · {learner.examples} training choices</p>
      <h1 className="quiz-q">{result.n ? `${result.correct} of ${result.n} predicted.` : "No score this time."}</h1>
      <p className="reel-copy">
        {!s.locked.length
          ? "I need five clear A or B choices to make a prediction. Skips and neither don’t train the model."
          : !result.n
            ? "None of the test pairs had both a prediction and a new choice."
            : "These were guesses about which film you’d keep watching. Four pairs are too few to establish accuracy."}
      </p>
      {!!s.locked.length && (
        <>
          {!s.local && result.n > 0 && (
            <p className="reel-note">
              {changed.length
                ? `Your choices changed ${changed.length} of ${result.n} scored predictions compared with the audience estimate. You agreed with ${changed.filter(Boolean).length} of those changes.`
                : "Your choices didn’t reverse any scored audience prediction this time."}
            </p>
          )}
          {!s.local && <Discovery s={s} />}
          <div className="report-layout">
            <section>
              <h2>What I picked up</h2>
              {signal.length ? (
                signal.map((x) => (
                  <p key={x.i}>
                    <b>{x.label[0]!.toUpperCase() + x.label.slice(1)}</b>
                    <br />
                    {x.agree} of {x.n} choices when the scenes differed on this.{" "}
                    {x.i >= 8
                      ? x.i >= 20
                        ? "Inferred from synopsis words."
                        : "From catalog metadata."
                      : "Measured from the footage."}
                  </p>
                ))
              ) : (
                <p>Your choices didn’t show a consistent preference on any single feature.</p>
              )}
              <p>These are patterns in the clips you picked. Other features may explain the same choices.</p>
            </section>
            <Predictions s={s} />
          </div>
          <h2>Predictions made before playback</h2>
          <p>
            {s.local
              ? "Each estimate used three samples per film."
              : "Estimates combine your choices, film features and audience rating patterns."}{" "}
            Open a comparison to see what tipped it.
          </p>
          {s.locked.map((p, i) => {
            const choice = s.answers[i]!;
            const predicted = p.prediction ? tests[p[p.prediction]]!.film : null;
            const index = p.contributions.reduce((best, v, j) => (Math.abs(v) > Math.abs(p.contributions[best]!) ? j : best), 0);
            const lead = reasons[index]![p.contributions[index]! > 0 === (p.prediction === "a") ? 0 : 1];
            const pair = [tests[p.a]!, tests[p.b]!];
            const baseline = priorChoice(tests[p.a]!, tests[p.b]!);
            return (
              <details key={i} className="report-pair">
                <summary>
                  {i + 1}.{" "}
                  {choice === "seen"
                    ? "Familiar · excluded"
                    : choice === "neither"
                      ? "No choice · excluded"
                      : !predicted
                        ? "No prediction"
                        : choice === p.prediction
                          ? "Matched"
                          : "Missed"}{" "}
                  · {predicted?.title ?? "Tied"}
                </summary>
                <p>
                  I picked <b>{predicted?.title ?? "neither"}</b>.{" "}
                  {choice === "a" || choice === "b" ? "You picked " + tests[p[choice]]!.film.title + "." : ""}{" "}
                  {baseline && "The audience estimate favored " + tests[p[baseline]]!.film.title + ". "}
                  {predicted && "The strongest influence was " + lead + "."}
                </p>
                {pair.map((clip, j) => (
                  <p key={j}>
                    {j ? "B" : "A"} · <Source film={clip.film} /> · {Math.round(100 * (j ? 1 - p.pA : p.pA))}% model estimate ·
                    excerpt at {time(clip.start)}
                  </p>
                ))}
              </details>
            );
          })}
          {result.brier !== null && (
            <p className="reel-note">
              Brier score {result.brier.toFixed(3)} · Always guessing 50/50 scores 0.250. Lower is better. Estimates haven’t been
              calibrated on other viewers.
            </p>
          )}
          <details className="report-pair">
            <summary>Your {s.rounds.length} comparisons</summary>
            {s.rounds.map(({ a, b, choice }, i) => (
              <p key={i}>
                {i + 1}. <Source film={training[a]!.film} /> ({time(training[a]!.start)}) or <Source film={training[b]!.film} /> (
                {time(training[b]!.start)}) · {choice === "neither" ? "Passed" : "Chose " + choice.toUpperCase()}
              </p>
            ))}
          </details>
        </>
      )}
      <div className="reel-actions">
        <button className="quiz-go" onClick={exit}>
          Back to start
        </button>
        <button className="quiz-link" onClick={() => download(s)}>
          Save results
        </button>
        <button className="quiz-link" onClick={reset}>
          Erase session
        </button>
      </div>
      <Credits />
    </section>
  );
}
