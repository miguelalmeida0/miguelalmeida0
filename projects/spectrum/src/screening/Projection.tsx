import { useState, useRef, useEffect } from "react";

import { asset, subtitles } from "./media.ts";
import type { Clip, Choice } from "./session.ts";

type Props = {
  onUnavailable: (() => void) | undefined;
  pair: [Clip, Clip];
  blind: boolean;
  onChoose: (c: Choice) => void;
  muted: boolean;
  mute: (v: boolean) => void;
};
type Side = 0 | 1;
export function Projection({ onUnavailable, pair, blind, onChoose, muted, mute }: Props) {
  const players = useRef<(HTMLVideoElement | null)[]>([]);
  const [active, show] = useState<Side>(0);
  const [replay, restart] = useState(0);
  const [blocked, block] = useState(false);
  const [manual, tap] = useState(false);

  const fallback = useRef(onUnavailable);
  useEffect(() => {
    fallback.current = onUnavailable;
  }, [onUnavailable]);
  const [ready, mark] = useState([false, false]);
  const [revealed, reveal] = useState(false);
  const [full, extend] = useState(false);
  const [review, finish] = useState(false);
  const [secondFirst, reverse] = useState(false);
  const [slow, waiting] = useState(false);
  const played = useRef(new Set<Side>());
  const clip = pair[active],
    letter = active ? "B" : "A";
  function switchTo(i: Side, entire = false) {
    players.current[active]?.pause();
    if (entire !== full && !clip.film.local) mark((values) => values.map((value, j) => (j === active ? false : value)));

    tap(false);
    waiting(false);
    finish(false);
    extend(entire);
    show(i);
    restart((r) => r + 1);
  }
  // Play the ready trailer first if the other CDN response is slow.
  // Never reorder the pair in the model or interrupt an explicit switch.
  useEffect(() => {
    if (replay || blocked || active || full || manual || review) return;
    const a = players.current[0]!,
      b = players.current[1]!;
    const preferReady = () => {
      if (a.readyState >= 2 || b.readyState < 3 || document.hidden || played.current.size) return;
      reverse(true);
      switchTo(1);
    };
    const timer = window.setTimeout(() => {
      preferReady();
      b.addEventListener("canplay", preferReady);
    }, 1500);
    return () => {
      window.clearTimeout(timer);
      b.removeEventListener("canplay", preferReady);
    };
  }, [active, replay, blocked, full, manual, review]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (blocked) return;
      if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === "a" || k === "b") {
        e.preventDefault();
        onChoose(k);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onChoose, blocked, blind]);
  useEffect(() => {
    const els = players.current;
    for (const i of [0, 1] as const) {
      const v = els[i]!;
      const lines = subtitles(pair[i]);
      if (lines.length && !v.textTracks.length) {
        const track = v.addTextTrack("captions", "English", "en");
        for (const [a, b, t] of lines) track.addCue(new VTTCue(a, b, t));
        track.mode = "showing";
      }
    }
    return () => {
      els.forEach((v) => v?.pause());
    };
  }, [pair]);
  useEffect(() => {
    const v = players.current[active]!;
    if (blocked) return;
    const offset = full || clip.film.local ? 0 : clip.start;
    let live = true;
    let timer: number;
    let hintTimer: number;
    function recover() {
      if (!live) return;
      live = false;
      window.clearTimeout(timer);
      if (fallback.current && !full) fallback.current();
      else {
        v.pause();
        block(true);
      }
    }
    const watch = () => {
      window.clearTimeout(timer);
      window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => {
        if (!document.hidden && !v.paused) waiting(true);
      }, 2600);
      timer = window.setTimeout(
        () => {
          if (!document.hidden && !v.paused) recover();
        },
        full || blind ? 18000 : 8500,
      );
    };
    const clear = () => {
      window.clearTimeout(timer);
      window.clearTimeout(hintTimer);
    };
    const play = async () => {
      if (v.error) return recover();
      if (v.readyState && Math.abs(v.currentTime - offset) > 0.15) v.currentTime = offset;
      if (document.hidden) return;
      watch();
      try {
        await v.play();
      } catch (error) {
        if (!live || !(error instanceof DOMException) || error.name === "AbortError") return;
        if (error.name !== "NotAllowedError") return recover();
        v.muted = true;
        mute(true);
        try {
          await v.play();
        } catch {
          if (live) tap(true);
        }
      }
    };
    const pauseOnHide = () => {
      if (document.hidden) v.pause();
    };
    document.addEventListener("visibilitychange", pauseOnHide);
    v.addEventListener("error", recover);
    v.addEventListener("waiting", watch);
    v.addEventListener("playing", clear);
    void play();
    return () => {
      live = false;
      clear();
      document.removeEventListener("visibilitychange", pauseOnHide);
      v.removeEventListener("error", recover);
      v.removeEventListener("waiting", watch);
      v.removeEventListener("playing", clear);
      v.pause();
    };
  }, [active, clip, full, replay, blocked, mute, blind]);
  function end() {
    if (review) return;
    players.current[active]?.pause();
    if (!full && !played.current.has(active ? 0 : 1)) switchTo(active ? 0 : 1);
    else finish(true);
  }
  return (
    <div className="projection">
      <div className="cinema-frame">
        {([0, 1] as const).map((i) => {
          const c = pair[i],
            f = c.film;
          return (
            <video
              key={c.file + (i === active && full && !f.local ? "-full" : "")}
              ref={(v) => {
                players.current[i] = v;
              }}
              playsInline
              controls
              muted={muted}
              className={active === i && !blocked ? "" : "reel-standby"}
              aria-hidden={active !== i}
              preload="auto"
              aria-label={"Preview " + (i ? "B" : "A")}
              poster={f.local ? asset(c.file, "jpg") : f.image}
              src={f.preview}
              onVolumeChange={(e) => {
                if (active === i) mute(e.currentTarget.muted);
              }}
              onLoadedMetadata={(e) => {
                if (!f.local) e.currentTarget.currentTime = i === active && full ? 0 : c.start;
              }}
              onLoadedData={() => mark((r) => r.map((v, j) => i === j || v))}
              onPlaying={() => {
                if (i === active) {
                  played.current.add(i);
                  waiting(false);
                }
              }}
              onPlay={(e) => {
                if (active !== i) e.currentTarget.pause();
                else {
                  tap(false);
                  if (review) finish(false);
                }
              }}
              onTimeUpdate={(e) => {
                if (
                  i === active &&
                  !full &&
                  !review &&
                  !e.currentTarget.paused &&
                  e.currentTarget.currentTime >= (f.local ? 8 : c.start + 8)
                )
                  end();
              }}
              onEnded={() => {
                if (i === active) end();
              }}
            />
          );
        })}
        {(!ready[active] || slow) && !blocked && !manual && (
          <span className="reel-wait">
            {slow ? "Slow connection. You can switch or skip." : full ? "Loading full preview…" : "Loading " + letter + "…"}
          </span>
        )}
        {manual && !blocked && (
          <div className="reel-error">
            <button type="button" className="pill" onClick={() => switchTo(active, full)}>
              Tap to play {letter}
            </button>
          </div>
        )}
        {blocked && (
          <div className="reel-text" role="status">
            <p>This preview didn’t load. Open either film on Apple TV or skip this pair.</p>
            {pair.map(({ film }, i) => (
              <a key={film.id} target="_blank" rel="noreferrer" href={film.source}>
                <b>
                  {i ? "B" : "A"} · {film.title} ({film.year}) ↗
                </b>
                <small>
                  {film.director} · {film.genre}
                </small>
              </a>
            ))}
          </div>
        )}
      </div>
      {secondFirst && active === 1 && !review && !full && !blocked && (
        <div role="status" className="reel-note">
          B loaded first. A plays next.
        </div>
      )}
      {!blocked && (
        <div className="reel-controls">
          <b>
            {letter} · {full ? "Full preview" : review ? "Your choice" : "8 sec"}
          </b>
          <button className="quiz-link" onClick={() => switchTo(active ? 0 : 1)}>
            Play {active ? "A" : "B"} now
          </button>
          <button className="quiz-link" onClick={() => switchTo(active, true)}>
            {clip.film.local ? "Full clip" : "Full trailer"}
          </button>
          <button className="quiz-link" onClick={() => switchTo(active)}>
            Replay {letter}
          </button>
          <a className="store-link" href={clip.film.source} target="_blank" rel="noreferrer">
            View {letter} on Apple TV
          </a>
        </div>
      )}
      {!blocked && (
        <div className="reel-votes">
          {([0, 1] as const).map((i) => {
            const f = pair[i].film,
              l = i ? "B" : "A";
            return (
              <div key={i}>
                <button type="button" className="quiz-go" onClick={() => onChoose(i ? "b" : "a")}>
                  Keep watching {l}
                </button>
                {(revealed || f.local) && (
                  <>
                    {" "}
                    <a target="_blank" rel="noreferrer" href={f.source}>
                      {f.title}
                    </a>
                    <small>
                      {f.year} · {f.local ? "Commons" : "Apple TV"}
                    </small>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="reel-secondary">
        <button type="button" className="quiz-link" onClick={() => onChoose("neither")}>
          Skip pair
        </button>
        {!blocked && !clip.film.local && !revealed && (
          <button className="quiz-link" onClick={() => reveal(true)}>
            Reveal titles
          </button>
        )}
        {blind && (
          <button type="button" className="quiz-link" onClick={() => onChoose("seen")}>
            I’ve seen one before
          </button>
        )}
      </div>
    </div>
  );
}
