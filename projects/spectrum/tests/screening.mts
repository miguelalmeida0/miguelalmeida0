import assert from "node:assert/strict";
import { start, replacePair, current, finished, evaluate, vote, forecast, ranking } from "../src/screening/session.ts";
import { interests } from "../src/screening/interests.ts";
import { discover } from "../src/screening/discover.ts";
const cache = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => cache.set(key, value),
    removeItem: (key: string) => cache.delete(key),
  },
});

import { restore, save } from "../src/screening/history.ts";
import { empty, writeDiary, readDiary } from "../src/screening/experience.ts";
for (let seed = 0; seed < 32; seed++) {
  let run = start(seed);
  const count = seed % 2 ? 12 : 5;
  const ids = new Set<string>();
  const checkPair = () => {
    for (const c of current(run)) {
      assert(c.film.preview.startsWith("https://video-ssl.itunes.apple.com/"));
      assert(!ids.has(c.file));
      ids.add(c.file);
    }
  };
  for (let i = 0; i < count; i++) {
    if (seed % 2 === 0 && i === 1) {
      const before = current(run);
      run = replacePair(run);
      assert.notDeepEqual(current(run), before);
      assert.equal(run.rounds.length, 1);
      assert(save(run));
      assert.deepEqual(restore(), run);
    }
    checkPair();
    run = vote(run, (i + seed) % 3 ? "b" : "a");
    if (i === 2) {
      assert(save(run));
      assert.deepEqual(restore(), run);
    }
  }
  if (count === 5) run = { ...run, locked: forecast(run) };
  assert.equal(run.locked.length, 4);
  const saved = structuredClone(run.locked);
  for (const c of ["a", "b", "seen", "neither"] as const) {
    checkPair();
    run = vote(run, c);
  }
  assert(finished(run));
  assert.deepEqual(run.locked, saved);
  assert.equal(evaluate(run).n, 2);
  assert(save(run));
  assert.deepEqual(restore(), run);
  const rows = ranking(run);
  assert.equal(rows.length, 669);
  assert(rows.every((r) => Number.isFinite(r.score)));
  assert(rows.filter((r) => r.clip.film.title === "Inception").length > 0);
  const group = interests(run),
    subset = rows.filter((r) => r.clip.film.preview);
  const recommended = discover(subset, group, empty(), "solo", Date.now())[0]!;
  assert(recommended && !ids.has(recommended.row.clip.file));
  const note = {
    context: "solo",
    id: recommended.row.clip.file,
    opened: Date.now(),
    expected: 1,
    forecast: recommended.forecast,
    interested: true,
    worth: true,
    watched: Date.now(),
  } as const;
  writeDiary({ ...empty(), notes: [note] });
  assert.deepEqual(readDiary().notes, [note]);
  assert.notEqual(discover(subset, group, readDiary(), "solo", Date.now())[0]!.row.clip.file, note.id);
  writeDiary(empty());
  assert.deepEqual(readDiary(), empty());
  assert(save());
  assert.equal(restore(), undefined);
}
console.log(
  "Passed 32 sessions with 5 or 12 training rounds, pause and restore, blind test, excluded pairs, locked scores, search, 669 rows, recommendations, viewing notes and erase",
);
