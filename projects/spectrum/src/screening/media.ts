import type { films } from "../data/reels.ts";
import type { Clip } from "./catalog.ts";

const assets = new Map<string, string>();
/** The portable file embeds the very same cuts, decoded lazily on first use. */
export function asset(id: string, type: "webm" | "jpg") {
  const name = id + "." + type;
  const inline = document.getElementById("reel-" + name);
  if (!inline) return (location.protocol === "file:" ? "./apps/web/public/reels/" : "/reels/") + name;
  if (!assets.has(name)) {
    const data = Uint8Array.from(atob(inline.textContent!), (c) => c.charCodeAt(0));
    assets.set(name, URL.createObjectURL(new Blob([data], { type: type === "jpg" ? "image/jpeg" : "video/webm" })));
  }
  return assets.get(name)!;
}
export function inlineVideo(id: string, base64: string) {
  const key = id + ".mp4";
  if (!assets.has(key)) {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    assets.set(key, URL.createObjectURL(new Blob([bytes], { type: "video/mp4" })));
  }
  return assets.get(key)!;
}
export function dispose() {
  for (const url of assets.values()) URL.revokeObjectURL(url);
  assets.clear();
}
export const time = (n: number) => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
export function license(f: (typeof films)[number]) {
  if (f.silent) return "https://creativecommons.org/publicdomain/mark/1.0/";
  const [, kind, v] = f.license.match(/^CC-(.*)-(\d\.\d)$/)!;
  return "https://creativecommons.org/licenses/" + kind!.toLowerCase() + "/" + v + "/";
}
// Dialogue transcribed from the indicated shots, relative to each excerpt.
const dialogue: Record<string, [number, number, string][]> = {
  tears1: [
    [4, 6, "There she is."],
    [6.5, 7.5, "Now."],
    [8, 9, "You love her."],
    [10, 11.5, "She is your passion!"],
    [13, 14, "Be tender to her."],
    [14.5, 17, "Be honest! Eh… be tender."],
  ],
  tears2: [
    [1, 4, "Why don’t you just admit that you’re freaked out by my robot hand?"],
    [10, 13, "Listen Celia, I was young…"],
    [13.5, 15, "…and a dick."],
    [15, 17, "But that’s no reason to destroy the world."],
  ],
  elephants0: [[11.23, 12.48, "Follow me!"]],
  elephants1: [
    [1.44, 3.06, "You’re not paying attention!"],
    [3.06, 7.31, "I–I just want to answer the phone."],
    [7.31, 10.04, "Emo, look… I mean, listen."],
    [12.14, 15, "You have to learn to listen."],
    [16.14, 17, "This is not some game."],
  ],
  elephants2: [
    [1.31, 3.42, "Emo, close your eyes."],
    [4.15, 5.4, "– Why?   – Now!"],
    [11.15, 11.97, "OK."],
    [13.11, 14.68, "Good."],
  ],
  sprite0: [
    [5.33, 8.2, "It’s incredible. It’s a new species."],
    [8.2, 10.88, "What the bloody hell are those things?"],
    [10.88, 13.54, "It’s like a gnome shagged a mushroom."],
  ],
  sintel0: [
    [7.25, 10.5, "We’re almost done. Shhh…"],
    [10.75, 13.5, "Hey, sit still."],
  ],
  cosmos0: [[6, 8.2, "[Vocalizing]"]],
};
export const subtitles = (c: Clip) => dialogue[c.file] ?? [];
