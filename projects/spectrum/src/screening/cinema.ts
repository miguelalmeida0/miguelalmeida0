import data from "../data/discovery.json";
import { labels, profile, type Clip } from "./catalog.ts";
import { fit, type Vector } from "./learn.ts";
import type { Evidence } from "./audience.ts";

export { reasons, contributions } from "./audience.ts";
export const audience: Evidence = data;
export const metadata = (c: Clip) =>
  c.film.local ? "" : audience[c.film.id]![0] ? "MovieLens ratings" : "Estimated from related films";
export function priorChoice(a: Clip, b: Clip) {
  if (a.film.local || b.film.local) return null;
  const gap = audience[a.film.id]![1]! - audience[b.film.id]![1]!;
  return gap === 0 ? null : gap > 0 ? "a" : "b";
}
export function represent(c: Clip, source = audience) {
  if (c.film.local) return c.x;
  const row = source[c.film.id]!;
  return [...c.x.map((v) => 0.35 * v), ...row.slice(2), 1.95 * row[1]!];
}
const cache = new WeakMap<Clip, Vector>();
export function coordinates(c: Clip, whole = false) {
  if (c.film.local) return whole ? profile(c) : c.x;
  const old = cache.get(c);
  if (old) return old;
  const x = represent(c);
  cache.set(c, x);
  return x;
}
// Keep the observation coordinates fixed. Change the Gaussian prior on
// collaborative weights as evidence accumulates, equivalent to scaling the inputs.
export function adapt(examples: { x: Vector; first: boolean }[], local = false) {
  if (local) return fit(examples, labels.length);
  const strength = 2.4 + 0.8 * Math.min(1, Math.max(0, examples.length - 5) / 7);
  return fit(examples, labels.length + 17, { fixedLast: true, orderScale: 0.25, scale: strength });
}
