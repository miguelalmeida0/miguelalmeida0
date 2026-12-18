import { labels, type Clip } from "./catalog.ts";
import { windows } from "./interests.ts";

// Explain observed commonalities, without attributing motive to the viewer.
export function explainOverlap(c: Clip, anchor: Clip) {
  const name = anchor.film.title;
  if (c.film.director !== "Unknown" && c.film.director === anchor.film.director)
    return "You chose " + name + ". Both films are directed by " + c.film.director + ".";
  const topic = c.film.topics.findIndex((v, i) => v > 0 && anchor.film.topics[i]! > 0);
  if (topic >= 0) return "You chose " + name + ". Both synopses mention " + labels[20 + topic]![0] + ".";
  const left = windows[c.file]?.segments,
    right = windows[anchor.file]?.segments;
  if (left && right) {
    const count = left.length - 1;
    for (const [i, threshold, rise, fall] of [
      [3, 5, "get louder", "get quieter"],
      [1, 0.045, "show more movement", "show less movement"],
      [0, 0.13, "get brighter", "get darker"],
    ] as const) {
      const a = left[count]![i]! - left[0]![i]!,
        b = right[count]![i]! - right[0]![i]!;
      if (a * b > 0 && Math.min(Math.abs(a), Math.abs(b)) >= threshold)
        return "You chose " + name + ". Both samples " + (a > 0 ? rise : fall) + " from the first section to the last.";
    }
  }
  if (c.film.genre === anchor.film.genre) return "You chose " + name + ". Both are listed under " + c.film.genre + ".";
  return "Of the films you chose in this group, " + name + " is closest in the combined trailer, story and audience data.";
}
