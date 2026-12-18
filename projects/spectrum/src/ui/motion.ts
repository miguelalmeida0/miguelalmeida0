import { flushSync } from "react-dom";

/**
 * Page changes, with the browser's View Transitions. Different moves for different moments, kept
 * rare so they stay special:
 *   curtain  only into Together, Tonight and I remember: the six mood colours sweep across the screen,
 *            the new section behind them;
 *   page     everything else: a quick, quiet cross-fade. When a film is being opened or closed, its
 *            poster flies between its two places instead: from the card you pressed into the big poster
 *            of its page, and back into its card;
 *   swap     the same page shows another film (another deal, another guess): only the poster changes.
 * Text is never morphed from one sentence into another: two sentences crossing always overlap.
 * With reduced motion, or a browser without View Transitions, pages simply change.
 */
export type Move = "curtain" | "page" | "swap";

type Doc = Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };

let pressed: Element | null = null;
if (typeof window !== "undefined") addEventListener("pointerdown", (e) => (pressed = e.target as Element), true);

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}

/** The poster of a film on screen: the one just pressed, else the page's big one, else any card. */
function posterOf(film: number, prefer?: Element | null): HTMLElement | undefined {
  const sel = `.poster[data-film="${film}"]`;
  const near = prefer?.closest(".card, .row, .poster-button, .stage-poster, .example")?.querySelector<HTMLElement>(sel);
  if (near && onScreen(near)) return near;
  const stage = document.querySelector<HTMLElement>(`.stage-poster ${sel}`);
  if (stage && onScreen(stage)) return stage;
  for (const el of document.querySelectorAll<HTMLElement>(sel)) if (onScreen(el)) return el;
  return undefined;
}

const named = new Set<HTMLElement>();
function name(el: HTMLElement | undefined, n: string) {
  if (!el) return;
  el.style.viewTransitionName = n;
  named.add(el);
}
function unname() {
  for (const el of named) el.style.viewTransitionName = "";
  named.clear();
}

/** The curtain for section changes: six bands, one per mood, in strip order. */
function curtain(): HTMLElement {
  const c = document.createElement("div");
  c.className = "curtain";
  c.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 6; i++) c.appendChild(document.createElement("i"));
  return c;
}

let current = 0;

/**
 * Runs `update` (which changes the page) as a transition of the given kind. `film` is the film that
 * flies: the one being opened, or the one whose page is being left. `to` is the film that takes its
 * place in a swap.
 */
export function move(update: () => void, o: { kind: Move; film?: number | undefined; to?: number | undefined }): void {
  const doc = document as Doc;
  if (!doc.startViewTransition || reduced()) {
    update();
    return;
  }
  const token = ++current;
  unname();
  const root = document.documentElement;
  // a page change with a film to fly is a "film" move; without one, a plain fade
  const from = o.kind !== "curtain" && o.film !== undefined ? posterOf(o.film, pressed) : undefined;
  root.dataset.move = o.kind === "page" ? (from ? "film" : "fade") : o.kind;
  // the top bar holds still only if it is on screen; scrolled away, it fades with its page
  if (scrollY > 60) root.dataset.scrolled = "";
  else delete root.dataset.scrolled;
  name(from, "hero");
  let sheet: HTMLElement | undefined;
  const vt = doc.startViewTransition(() => {
    flushSync(update);
    // names from the old page may sit on elements React kept: the new page names its own
    unname();
    if (o.kind !== "swap") scrollTo({ top: 0, behavior: "instant" });
    if (o.kind === "curtain") {
      sheet = curtain();
      document.body.appendChild(sheet);
    } else if (from) {
      const film = o.kind === "swap" ? (o.to ?? o.film) : o.film;
      if (film !== undefined) name(posterOf(film), "hero");
    }
  });
  void vt.finished.finally(() => {
    sheet?.remove();
    if (token !== current) return;
    unname();
    delete root.dataset.move;
    delete root.dataset.scrolled;
  });
}
