import { training } from "./catalog.ts";
import { coordinates } from "./cinema.ts";
import { diff, dot, type fit, type Vector } from "./learn.ts";
type Run = { replacements: number[]; seed: number; rounds: { a: number; b: number }[] };

type Model = ReturnType<typeof fit>;
type Plan = { pair: { a: number; b: number }; gain: number; evaluated: number; stable: boolean };
const saved = new WeakMap<Run, Plan>();
const features = (i: number) => coordinates(training[i]!);
const online = training.flatMap((c, i) => (!c.film.local ? [i] : []));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
// A local Laplace update for both hypothetical labels. Score the expected
// change in best available utility, excluding the questions themselves.
export function value(learner: Model, question: Vector, options: { x: Vector; score: number }[]) {
  const direction = learner.covariance.slice(0, question.length).map((row) => dot(question, row));
  const variance = dot(question, direction);
  const p = sigmoid(learner.utility(question) / Math.sqrt(1 + (Math.PI * variance) / 8));
  const curvature = 1 + p * (1 - p) * variance;
  let yes = -Infinity,
    no = -Infinity;
  for (const { x, score } of options) {
    const shift = dot(x, direction) / curvature;
    yes = Math.max(yes, score + (1 - p) * shift);
    no = Math.max(no, score - p * shift);
  }
  const gain = Math.max(0, p * yes + (1 - p) * no - options[0]!.score);
  return { gain, information: Math.log(curvature) };
}
export function plan(s: Run, learner: Model): Plan {
  const prior = saved.get(s);
  if (prior) return prior;
  const attempts = s.replacements.filter((i) => i === s.rounds.length).length;
  const rng = generator(s.seed + s.rounds.length * 8609 + attempts * 7919);
  const used = new Set(s.rounds.flatMap((r) => [r.a, r.b]));
  const pool = online.filter((i) => !used.has(i));
  // The blind pool never participates, even as a hypothetical recommendation.
  const candidates = pool
    .map((i) => ({ i, x: features(i), score: learner.utility(features(i)), tie: rng() }))
    .sort((a, b) => b.score - a.score || a.tie - b.tie)
    .slice(0, 28);
  const avoid = new Set(candidates.map((c) => c.i));
  const playable = pool;
  const open = playable.filter((i) => !avoid.has(i));
  const options =
    open.filter((i) => training[i]!.film.indie).length && open.filter((i) => !training[i]!.film.indie).length > 2
      ? open
      : playable;
  const wide = options.filter((i) => !training[i]!.film.indie);
  const indie = options.filter((i) => training[i]!.film.indie);
  const draw = (xs: number[]) => xs[Math.floor(rng() * xs.length)]!;
  let best = -Infinity,
    gain = 0,
    evaluated = 0,
    winner = { a: 0, b: 1 };
  for (let attempt = 0; attempt < 96; attempt++) {
    const a = draw(s.rounds.length % 2 === 0 && indie.length ? indie : wide),
      b = draw(wide);
    if (a === b) continue;
    const proposal = value(learner, diff(features(a), features(b)), candidates);
    evaluated++;
    // Preserve exploration when all sampled questions leave the winner unchanged.
    const score = proposal.gain + 0.012 * proposal.information;
    if (score > best) {
      best = score;
      winner = { a, b };
    }
    gain = Math.max(gain, proposal.gain);
  }
  const pair = rng() < 0.5 ? winner : { a: winner.b, b: winner.a };
  const result = { pair, gain, evaluated, stable: learner.examples >= 5 && gain < 0.025 };
  saved.set(s, result);
  return result;
}
