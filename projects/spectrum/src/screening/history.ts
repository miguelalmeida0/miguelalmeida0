import {
  start,
  replacePair,
  vote,
  forecast,
  ranking,
  finished,
  tests,
  training,
  labels,
  model,
  evaluate,
  type Run,
  type Choice,
} from "./session.ts";
const key = "spectrum.public.screening.5";
const options: Choice[] = ["a", "b", "neither", "seen"];
export function save(run?: Run) {
  try {
    if (run) localStorage.setItem(key, JSON.stringify(run));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
/** Reconstruct the run in order, rejecting corrupt choices and stale forecasts. */
export function restore(): Run | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const s = JSON.parse(raw) as Run;
    if (s.local && document.documentElement.hasAttribute("data-streaming-only")) return;
    if (!Number.isInteger(s.seed) || s.rounds.length > 12 || s.answers.length > 4) return;
    if (s.local !== false || !Array.isArray(s.replacements) || s.replacements.length > 24) return;
    let r = start(s.seed);
    for (let i = 0; i <= s.rounds.length; i++) {
      for (const index of s.replacements) if (index === i) r = replacePair(r);
      if (i === s.rounds.length) break;
      const choice = s.rounds[i]!.choice;
      if (!options.includes(choice)) return;
      r = vote(r, choice);
    }
    if (s.locked.length && !r.locked.length) r = { ...r, locked: forecast(r) };
    for (const choice of s.answers) {
      if (!options.includes(choice)) return;
      r = vote(r, choice);
    }
    if (JSON.stringify(r) === raw) return r;
  } catch {
    return;
  }
  return;
}
export function download(s: Run) {
  const learner = model(s);
  const record = {
    version: 5,
    local: s.local,
    task: "Which film would you continue? Scores are estimates, not calibrated probabilities.",
    seed: s.seed,
    replacements: s.replacements,
    features: [
      ...labels.map(([a]) => a),
      ...(s.local ? [] : [...Array.from({ length: 16 }, (_, i) => "joint factor " + (i + 1)), "population offset"]),
    ],
    contributionGroups: [...labels.map(([a]) => a), ...(s.local ? [] : ["co-rating sum", "population offset"])],
    weights: learner.weights,
    positionBias: learner.bias,
    training: s.rounds.map((r) => ({ ...r, files: [training[r.a]!.file, training[r.b]!.file] })),
    predictions: s.locked.map((r, i) => ({
      ...r,
      films: [tests[r.a]!.film.title, tests[r.b]!.film.title],
      response: s.answers[i] ?? null,
    })),
    completed: s.answers.length,
    metrics: evaluate(s),
    catalog:
      finished(s) && s.locked.length
        ? ranking(s).map(({ clip, score, rank, seen }) => ({
            id: clip.film.id,
            title: clip.film.title,
            year: clip.film.year,
            rank,
            relativeToAverage: score,
            shown: seen,
          }))
        : undefined,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = s.answers.length ? "Spectrum-results.json" : "Spectrum-forecasts.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Cache one validated ranking while navigating the original film pages.
let lastRaw: string | undefined;
let lastRanks: ReturnType<typeof ranking> = [];
export function personalRank(title: string, year: number) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    if (raw !== lastRaw) {
      const run = restore();
      lastRanks = run && !run.local && finished(run) && run.locked.length ? ranking(run) : [];
      lastRaw = raw;
    }
    return lastRanks.find(({ clip: { film } }) => film.original && film.title === title && film.year === year);
  } catch {
    return;
  }
}
