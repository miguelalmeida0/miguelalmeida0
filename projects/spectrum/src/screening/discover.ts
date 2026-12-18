import { audience } from "./cinema.ts";
import type { Clip } from "./catalog.ts";
import { dot } from "./learn.ts";
import { style, type Interest } from "./interests.ts";
import { byId, type Diary, type Context, type Note, type Forecasts } from "./experience.ts";
import type { ranking } from "./session.ts";
type Row = ReturnType<typeof ranking>[number];
type Channel = keyof Forecasts;
const logistic = (v: number) => 1 / (1 + Math.exp(-v));
const daypart = (ms: number) => Math.floor(new Date(ms).getHours() / 6);
const label = (n: Note, key: Channel) => {
  if (key === "expectation") return (n.expected + 1) / 2;
  if (key === "attraction") return n.interested === undefined ? null : Number(n.interested);
  if (n.worth === undefined) return null;
  return n.lasting === undefined ? Number(n.worth) : 0.8 * Number(n.worth) + 0.2 * Number(n.lasting);
};
// Shrunk local regressions. Unobserved channels stay unknown. A pass never becomes a negative viewing outcome.
export function outcomeModel(data: Diary, context: Context, now: number) {
  const rows = data.notes.map((n) => ({
    id: n.id,
    vec: style(byId.get(n.id)!),
    weight:
      (n.context === context ? 1 : 0.45) *
      (daypart(n.opened) === daypart(now) ? 1 : 0.8) *
      Math.pow(0.5, Math.max(0, now - n.opened) / (365 * 86400000)),
    values: [label(n, "expectation"), label(n, "attraction"), label(n, "worth")],
  }));
  return (c: Clip): Forecasts => {
    const sums = [0, 0, 0],
      weights = [0, 0, 0];
    for (const r of rows) {
      if (c.file === r.id) continue;
      const weight = r.weight * Math.exp(4 * (dot(style(c), r.vec) - 0.55));
      r.values.forEach((v, i) => {
        if (v !== null) {
          sums[i] = sums[i]! + weight * v;
          weights[i] = weights[i]! + weight;
        }
      });
    }
    const pred = (i: number) => (weights[i]! > 0 ? (sums[i]! + 0.75) / (weights[i]! + 1.5) : null);
    return { expectation: pred(0), attraction: pred(1), worth: pred(2) };
  };
}
export function discover(rows: Row[], groups: Interest[], data: Diary, context: Context, now: number, focus = -1) {
  const predict = outcomeModel(data, context, now);
  const excluded = new Set([...data.known, ...data.notes.map((r) => r.id)]);
  const neighbors = new Map<string, number>();
  const favorites = groups.flatMap((g) => g.examples);
  for (const guest of data.guests) {
    const affinity =
      guest.favorites.reduce((s, id) => s + Math.max(0, ...favorites.map((f) => dot(style(f), style(byId.get(id)!)))), 0) /
      guest.favorites.length;
    if (affinity > 0.28) for (const id of guest.surprises) neighbors.set(id, (neighbors.get(id) ?? 0) + affinity);
  }
  return rows
    .filter((r) => !r.seen && r.clip.film.preview && !excluded.has(r.clip.file))
    .map((r) => {
      const c = r.clip;
      const similarities = groups.map((g) => dot(style(c), g.center));
      const idx = groups[focus] ? focus : similarities.indexOf(Math.max(...similarities));
      const anchor = groups[idx]!;
      const closest = anchor.examples.reduce((a, b) => (dot(style(c), style(a)) >= dot(style(c), style(b)) ? a : b));
      const affinity = similarities[idx]!;
      const learned = predict(c);
      const prior = logistic(1.95 * audience[c.file]![1]!);
      const guestSupport = neighbors.get(c.file) ?? 0;
      const uplift = r.score - prior;
      // Before any viewing evidence, nominate a test of taste using the
      // screening only. Never display that as a satisfaction prediction.
      const discoveryGap = learned.worth !== null && learned.expectation !== null ? learned.worth - learned.expectation : 0;
      const value =
        0.55 * r.score +
        0.28 * uplift +
        (focus < 0 ? 0.21 : 0.65) * affinity +
        0.48 * ((learned.worth ?? 0.5) - 0.5) +
        0.22 * discoveryGap +
        0.08 * ((learned.attraction ?? 0.5) - 0.5) +
        0.09 * Math.tanh(guestSupport);
      return { row: r, forecast: learned, closest, affinity, guestSupport, prior, value };
    })
    .sort((a, b) => b.value - a.value);
}
