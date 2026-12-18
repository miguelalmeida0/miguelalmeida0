import rows from "../data/previews.json";
import { films as shorts } from "../data/reels.ts";
import { diff, type Vector } from "./learn.ts";

const genres = [
  ["comedy", /Comedy/],
  ["drama", /Drama/],
  ["action and adventure", /Action|Adventure/],
  ["thrillers", /Thriller|Mystery/],
  ["horror", /Horror/],
  ["romance", /Romance/],
  ["science fiction and fantasy", /Sci-Fi|Fantasy/],
  ["documentaries", /Documentary/],
  ["family films", /Kids|Family/],
  ["musicals", /Musical/],
  ["westerns", /Western/],
] as const;
const topics = [
  "love and marriage",
  "family ties",
  "friendship",
  "growing up",
  "loss",
  "crime",
  "war",
  "secrets",
  "memory and identity",
  "survival",
  "artists and performers",
  "politics and power",
  "science and technology",
  "the supernatural",
];
export const labels: [string, string][] = [
  ["brighter images", "darker images"],
  ["strong contrast", "soft contrast"],
  ["vivid colours", "muted colours"],
  ["more movement", "steadier shots"],
  ["abrupt visual changes", "fewer visual changes"],
  ["louder sound", "quieter sound"],
  ["swings in volume", "even volume"],
  ["higher frequencies", "lower frequencies"],
  ["newer films", "older films"],
  ...[...genres.map(([name]) => name), ...topics].map((name): [string, string] => [name, "less emphasis on " + name]),
];
type Row = (typeof rows)[number];
export type Film = Row & { silent: boolean; local: boolean };
export type Clip = { film: Film; file: string; start: number; x: Vector };
const online = rows.map((r): Film => ({ ...r, silent: false, local: false }));
const offline = shorts.map(
  (s): Film => ({
    id: s.id,
    title: s.title,
    director: s.author,
    year: s.year,
    genre: "Short film",
    original: "",
    image: "",
    preview: "",
    indie: false,
    train: s.train,
    silent: s.silent,
    source: s.source,
    topics: [],
    av: s.samples[0]!.x.slice(0, 8),
    local: true,
  }),
);
export const streams = online.filter((f) => f.preview);
const raw = (f: Film, av = f.av) => [...av, f.year, ...genres.map(([, re]) => Number(re.test(f.genre))), ...f.topics];
const avg = (xs: Vector[]) => xs[0]!.map((_, i) => xs.reduce((sum, x) => sum + x[i]!, 0) / xs.length);
const reference = streams.filter((f) => f.train).map((f) => raw(f));
const centre = avg(reference);
const scale = avg(reference.map((x) => diff(x, centre).map((v) => v * v))).map((v) => Math.max(0.001, Math.sqrt(v)));
// Missing evidence contributes zero to the centred utility. Never invent audiovisual measurements.
function encode(f: Film, av = f.av) {
  const values = raw(f, av.length ? av : centre.slice(0, 8));
  return centre.map((m, i) => {
    if (f.local && i >= 8) return 0;
    const z = (values[i]! - m) / scale[i]!;
    return Math.max(-2.2, Math.min(2.2, z)) * (i < 8 ? 0.21 : i === 8 ? 0.25 : 0.18);
  });
}
const onlineClips = online.map((film): Clip => ({ film, file: film.id, start: 7, x: encode(film) }));
const localClips = offline.flatMap((film, i) =>
  shorts[i]!.samples.map(
    (sample, j): Clip => ({
      film,
      file: film.id + j,
      start: sample.start,
      x: encode(film, sample.x.slice(0, 8)),
    }),
  ),
);
export const training = [...onlineClips.filter((c) => c.film.train), ...localClips.filter((c) => c.film.train)];
export const tests = [
  ...onlineClips.filter((c) => !c.film.train && c.film.preview),
  ...localClips.filter((c) => !c.film.train && c.file.endsWith("0")),
];
export const catalog = onlineClips;
export const archive = localClips.filter((c) => c.file.endsWith("0"));
export const profile = (clip: Clip) =>
  clip.film.local ? avg(localClips.filter((c) => c.film === clip.film).map((c) => c.x)) : clip.x;
export const evidence = (f: Film) =>
  f.local ? "Short film · footage" : f.preview ? "Trailer, genre and story" : "Genre, year and story only • No footage measured";
