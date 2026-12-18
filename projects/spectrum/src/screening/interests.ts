import measurements from "../data/segments.json";
import { coordinates } from "./cinema.ts";
import { type Clip, training, tests } from "./catalog.ts";
import { dot, type Vector } from "./learn.ts";
import type { Run } from "./session.ts";

type Window = { seconds: number; segments: number[][] };
export const windows: Record<string, Window> = measurements;
const unit = (x: Vector) => {
  const d = Math.sqrt(dot(x, x)) || 1;
  return x.map((v) => v / d);
};
const cache = new WeakMap<Clip, Vector>();
// Separate the shape of the signal from the overall trailer brightness and volume.
export function style(c: Clip) {
  const cached = cache.get(c);
  if (cached) return cached;
  const seq = windows[c.file]?.segments;
  const timing = seq
    ? seq.flatMap((piece) =>
        piece.map((x, j) => {
          const avg = seq.reduce((s, row) => s + row[j]!, 0) / seq.length;
          return Math.tanh((x - avg) / [0.18, 0.06, 0.12, 12][j]!);
        }),
      )
    : Array<number>(16).fill(0);
  const semantic = unit(c.x.slice(8));
  const film = unit(c.x.slice(0, 8));
  const factors = unit(coordinates(c).slice(34, -1));
  const vec = unit([
    ...semantic,
    ...film.map((v) => v * 0.46),
    ...unit(timing).map((v) => v * 0.5),
    ...factors.map((v) => v * 1.14),
  ]);
  cache.set(c, vec);
  return vec;
}
export function preferences(s: Run) {
  const pairs: { win: Clip; lose: Clip }[] = [];
  const add = (a: Clip, b: Clip, v: string) => {
    if (v === "a" || v === "b") pairs.push(v === "a" ? { win: a, lose: b } : { win: b, lose: a });
  };
  for (const r of s.rounds) add(training[r.a]!, training[r.b]!, r.choice);
  for (const [i, r] of s.locked.entries()) add(tests[r.a]!, tests[r.b]!, s.answers[i] ?? "");
  return pairs;
}
export type Interest = { title: string; center: Vector; examples: Clip[] };
function centroid(clips: Clip[]) {
  return unit(style(clips[0]!).map((_, i) => clips.reduce((sum, c) => sum + style(c)[i]!, 0)));
}
// Agglomerate close winners. Distinct clusters stay independent at retrieval.
export function interests(s: Run): Interest[] {
  const groups = preferences(s).map((p) => [p.win]);
  while (groups.length > 1) {
    const means = groups.map(centroid);
    let best = -Infinity,
      a = 0,
      b = 0;
    for (let i = 0; i < groups.length; i++)
      for (let j = 0; j < i; j++) {
        const sim = dot(means[i]!, means[j]!);
        if (sim > best) {
          best = sim;
          a = i;
          b = j;
        }
      }
    if (best < 0.38 && groups.length <= 4) break;
    groups[b]!.push(...groups.splice(a, 1)[0]!);
  }
  return groups
    .map((examples) => {
      const center = centroid(examples);
      examples.sort((a, b) => dot(center, style(b)) - dot(center, style(a)));
      return { center, examples, title: examples[0]!.film.title };
    })
    .sort((a, b) => b.examples.length - a.examples.length);
}
