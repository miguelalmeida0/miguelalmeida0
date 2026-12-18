import { catalog, type Clip } from "./catalog.ts";
export const byId = new Map<string, Clip>(catalog.map((c) => [c.file, c]));
export type Impression = -1 | 0 | 1;
export type Context = "solo" | "together";
export type Forecasts = { expectation: number | null; attraction: number | null; worth: number | null };
export type Note = {
  id: string;
  context: Context;
  opened: number;
  forecast: Forecasts;
  expected: Impression;
  interested?: boolean;
  worth?: boolean;
  watched?: number;
  lasting?: boolean;
};
export type Exchange = { version: 1; favorites: string[]; surprises: string[] };
export type Diary = { notes: Note[]; guests: Exchange[]; known: string[] };
export const empty = (): Diary => ({ notes: [], guests: [], known: [] });
const key = "spectrum.cinema.memory.1";
function ids(data: unknown, max: number): data is string[] {
  return (
    Array.isArray(data) &&
    data.length <= max &&
    new Set(data).size === data.length &&
    data.every((id) => typeof id === "string" && byId.has(id))
  );
}
export function readExchange(data: unknown): Exchange {
  const x = data as Exchange;
  if (x?.version !== 1 || !ids(x.favorites, 16) || x.favorites.length < 2 || !ids(x.surprises, 100) || !x.surprises.length)
    throw Error("Invalid discovery file");
  return { version: 1, favorites: x.favorites, surprises: x.surprises };
}
export function exchange(favorites: string[], notes: Note[]): Exchange {
  return readExchange({
    version: 1,
    favorites: [...new Set(favorites)].slice(0, 16),
    surprises: notes
      .filter((n) => n.expected < 0 && n.worth === true)
      .map((n) => n.id)
      .slice(-100),
  });
}
export function readDiary(): Diary {
  const parsed = JSON.parse(localStorage.getItem(key) ?? "null") as Diary | null;
  if (!parsed) return empty();
  if (
    !Array.isArray(parsed.notes) ||
    !ids(
      parsed.notes.map((n) => n.id),
      catalog.length,
    ) ||
    !ids(parsed.known, catalog.length) ||
    !Array.isArray(parsed.guests) ||
    parsed.guests.length > 24
  )
    throw Error("Invalid memory");
  for (const n of parsed.notes) {
    if (
      ![-1, 0, 1].includes(n.expected) ||
      !["solo", "together"].includes(n.context) ||
      !Number.isFinite(n.opened) ||
      ![n.interested, n.worth, n.lasting].every((v) => v === undefined || typeof v === "boolean") ||
      (n.worth !== undefined && !Number.isFinite(n.watched)) ||
      ![n.forecast.expectation, n.forecast.attraction, n.forecast.worth].every(
        (v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 1),
      )
    )
      throw Error("Invalid note");
  }
  return { ...parsed, guests: parsed.guests.map(readExchange) };
}
export function writeDiary(data: Diary) {
  if (data.notes.length || data.guests.length || data.known.length) localStorage.setItem(key, JSON.stringify(data));
  else localStorage.removeItem(key);
}
export function saveJSON(value: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const due = (n: Note, now: number) =>
  n.watched !== undefined && n.lasting === undefined && now - n.watched >= 3 * 86400000;
