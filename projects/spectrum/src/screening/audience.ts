import aggregates from "../data/audience.json";
import { labels, type Clip, profile } from "./catalog.ts";
import { fit, type Vector } from "./learn.ts";

// MovieLens 32M research data. Rebuild and attribution in docs/movielens.
// Each row holds support, relative rating, then 16 co-rating coordinates.
// A zero count marks an estimate from similar films with 50% shrinkage.
export type Evidence = Record<string, number[]>;
export const audience: Evidence = aggregates;
export function represent(clip: Clip, source = audience) {
  if (clip.film.local) return clip.x;
  const row = source[clip.film.id]!;
  return [...clip.x.map((x) => 0.35 * x), ...row.slice(2).map((x) => 2.2 * x), 2 * row[1]!];
}
const cache = new WeakMap<Clip, Vector>();
export function coordinates(clip: Clip, whole = false) {
  if (clip.film.local && whole) return profile(clip);
  const old = cache.get(clip);
  if (old) return old;
  const x = represent(clip);
  cache.set(clip, x);
  return x;
}
export function adapt(examples: { x: Vector; first: boolean }[], local = false) {
  return local ? fit(examples, labels.length) : fit(examples, labels.length + 17, { fixedLast: true, orderScale: 0.25 });
}
export function contributions(x: Vector, w: Vector) {
  const values = x.map((v, i) => v * w[i]!);
  if (x.length === labels.length) return values;
  return [...values.slice(0, labels.length), values.slice(labels.length, -1).reduce((a, b) => a + b, 0), values.at(-1)!];
}
export const reasons = [
  ...labels,
  ["your choices and shared rating patterns", "your choices and shared rating patterns"],
  ["the audience rating estimate", "the audience rating estimate"],
];
export const metadata = (clip: Clip) =>
  clip.film.local ? "" : audience[clip.film.id]![0] ? "MovieLens ratings" : "Estimated from related films";

// Compare signs, so the baseline uses the same pooled signal as the benchmark.
// A missing title borrows a discounted estimate instead of receiving a fake rating.
export function priorChoice(left: Clip, right: Clip) {
  if (left.film.local || right.film.local) return null;
  const gap = audience[left.film.id]![1]! - audience[right.film.id]![1]!;
  return gap === 0 ? null : gap > 0 ? "a" : "b";
}
