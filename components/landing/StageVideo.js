"use client";
import { useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

// The video layer of the opening stage. Scroll.js (GSAP) decides when it plays and how far it has grown.
// preload="none" keeps the file from downloading until it is first played.
export default function StageVideo({ src, poster, label, caption }) {
  const video = useRef(null);
  const [live, setLive] = useState(false);
  const [muted, setMuted] = useState(true);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    v.muted = !muted;
    setMuted(!muted);
  };

  return (
    <div className={"lp-vid" + (live ? " is-live" : "")}>
      <video ref={video} src={src} poster={poster} preload="none" playsInline loop muted aria-label={label} onPlaying={() => setLive(true)} />
      {!live && (
        <span className="lp-cover" aria-hidden="true">
          <span className="lp-pulse" /><span className="lp-pulse lp-pulse-late" /><span className="lp-dot" />
        </span>
      )}
      <div className="lp-vid-cap"><p>{caption}</p></div>
      <button type="button" className="lp-mute" onClick={toggle} aria-label={muted ? "Unmute video" : "Mute video"} aria-pressed={!muted}>
        {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
      </button>
    </div>
  );
}
