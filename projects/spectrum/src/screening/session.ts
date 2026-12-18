import { plan } from "./plan.ts";
import { adapt, coordinates, contributions, reasons } from "./cinema.ts";
import { diff, type fit } from "./learn.ts";
import { training, tests, catalog, archive, type Clip } from "./catalog.ts";
export { training, tests, profile, labels, type Film, type Clip } from "./catalog.ts";
export const TRAIN = 12,
  TEST = 4,
  MIN = 5;
export type Choice = "a" | "b" | "neither" | "seen";
type Pair = { a: number; b: number };
type Trial = Pair & { prediction: "a" | "b" | null; pA: number; contributions: number[] };
export type Run = {
  replacements: number[];
  seed: number;
  local: boolean;
  rounds: (Pair & { choice: Choice })[];
  locked: Trial[];
  answers: Choice[];
};
export function start(seed: number, local = false): Run {
  return { seed, local, replacements: [], rounds: [], locked: [], answers: [] };
}
// Keep failed streams separate from preference labels. Replaying a run applies
// replacements only when their original round is reached.
export function replacePair(s: Run): Run {
  if (s.locked.length || s.rounds.length >= TRAIN || s.replacements.filter((i) => i === s.rounds.length).length >= 2) return s;
  return { ...s, replacements: [...s.replacements, s.rounds.length] };
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const learned = new WeakMap<Run, ReturnType<typeof fit>>();
export function model(s: Run) {
  const cached = learned.get(s);
  if (cached) return cached;
  const learner = learn(s);
  learned.set(s, learner);
  return learner;
}
function learn(s: Run) {
  return adapt(
    s.rounds.flatMap(({ a, b, choice }) =>
      choice === "a" || choice === "b"
        ? [{ x: diff(coordinates(training[a]!), coordinates(training[b]!)), first: choice === "a" }]
        : [],
    ),
    s.local,
  );
}

// Bound cost independently of catalog size. Sample fresh candidate pairs before
// measuring information gain. Interleave independent features with wider releases.
const selections = new WeakMap<Run, Pair>();
export function next(s: Run): Pair {
  const cached = selections.get(s);
  if (cached) return cached;
  const pair = select(s);
  selections.set(s, pair);
  return pair;
}
function select(s: Run): Pair {
  const fit = model(s);
  if (!s.local) return plan(s, fit).pair;
  const used = new Set(s.rounds.flatMap((r) => [r.a, r.b]));
  const recent = s.rounds.slice(-1).flatMap((r) => [training[r.a]!.film, training[r.b]!.film]);
  const rng = random(s.seed + s.rounds.length * 8609);
  const pool = training.flatMap((c, i) => (c.film.local === s.local && !used.has(i) ? [i] : []));
  let selected: Pair | undefined,
    best = -Infinity;
  function check(a: number, b: number) {
    const x = training[a]!,
      y = training[b]!;
    if (x.film === y.film) return;
    const gain = fit.information(diff(coordinates(x), coordinates(y)));
    const score = gain * (recent.includes(x.film) || recent.includes(y.film) ? 0.48 : 1) * (0.94 + 0.12 * rng());
    if (score > best) {
      best = score;
      selected = { a, b };
    }
  }
  pool.forEach((a, i) => pool.slice(i + 1).forEach((b) => check(a, b)));
  if (!selected) throw Error("No unseen pair remains");
  return rng() < 0.5 ? selected : { a: selected.b, b: selected.a };
}
export function forecast(s: Run): Trial[] {
  const fit = model(s);
  if (fit.examples < MIN) return [];
  // Choose the pairs using only the seed, never how strongly the model favours one film.
  const pool = tests.flatMap((clip, i) => (clip.film.local === s.local ? [i] : []));
  const rng = random(s.seed ^ 0x2da81);
  const pull = () => pool.splice(Math.floor(rng() * pool.length), 1)[0]!;
  return Array.from({ length: TEST }, () => {
    const a = pull(),
      b = pull();
    const x = diff(coordinates(tests[a]!, true), coordinates(tests[b]!, true));
    const pA = fit.predict(x);
    return {
      a,
      b,
      pA,
      prediction: Math.abs(pA - 0.5) < 1e-9 ? null : pA > 0.5 ? "a" : "b",
      contributions: contributions(x, fit.weights),
    };
  });
}
export function current(s: Run): [Clip, Clip] {
  const blind = !!s.locked.length;
  const pair = blind ? s.locked[s.answers.length]! : next(s);
  const pool = blind ? tests : training;
  return [pool[pair.a]!, pool[pair.b]!];
}
export function vote(s: Run, choice: Choice): Run {
  if (!s.locked.length && s.rounds.length < TRAIN) {
    const updated = { ...s, rounds: [...s.rounds, { ...next(s), choice }] };
    if (updated.rounds.length === TRAIN) updated.locked = forecast(updated);
    return updated;
  }
  if (s.answers.length >= s.locked.length) return s;
  return { ...s, answers: [...s.answers, choice] };
}
export const finished = (s: Run) => (s.rounds.length === TRAIN || !!s.locked.length) && s.answers.length === s.locked.length;
export function evaluate(s: Run) {
  const valid = s.locked.filter((p, i) => p.prediction && (s.answers[i] === "a" || s.answers[i] === "b"));
  let correct = 0,
    error = 0;
  s.locked.forEach((p, i) => {
    const answer = s.answers[i];
    if (!p.prediction || !(answer === "a" || answer === "b")) return;
    correct += Number(p.prediction === answer);
    error += (p.pA - Number(answer === "a")) ** 2;
  });
  return { n: valid.length, correct, brier: valid.length ? error / valid.length : null };
}

// Predictions in the test stay frozen. Only the subsequent catalog ranking
// incorporates the additional explicit choices from completed tests.
export function ranking(s: Run) {
  const observations = s.rounds;
  const seen = new Set(s.rounds.flatMap((r) => [training[r.a]!.film, training[r.b]!.film]));
  const examples = observations.flatMap(({ a, b, choice }) =>
    choice === "a" || choice === "b"
      ? [{ x: diff(coordinates(training[a]!), coordinates(training[b]!)), first: choice === "a" }]
      : [],
  );
  if (finished(s))
    s.locked.forEach(({ a, b }, i) => {
      const left = tests[a]!,
        right = tests[b]!,
        choice = s.answers[i];
      seen.add(left.film);
      seen.add(right.film);
      if (choice === "a" || choice === "b")
        examples.push({ x: diff(coordinates(left, true), coordinates(right, true)), first: choice === "a" });
    });
  const learner = adapt(examples, s.local);
  return (s.local ? archive : catalog)
    .map((clip) => {
      const x = coordinates(clip, true);
      const impacts = contributions(x, learner.weights);
      const driver = impacts.reduce((best, v, i) => (Math.abs(v) > Math.abs(impacts[best]!) ? i : best), 0);
      return {
        clip,
        seen: seen.has(clip.film),
        score: learner.predict(x),
        driver: Math.abs(impacts[driver]!) < 1e-8 ? "No clear signal" : reasons[driver]![x[driver]! > 0 ? 0 : 1],
        positive: impacts[driver]! > 0,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
