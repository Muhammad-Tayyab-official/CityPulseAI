import { useEffect, useState, type CSSProperties } from 'react';
import { slides, sceneFor } from '@/lib/citypulse/backgrounds';

export function BgSlideshow({ path }: { path: string }) {
  const scene = sceneFor(path);
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (scene.still !== null || slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => { if (!document.hidden) setIdx(i => (i + 1) % slides.length); }, 10000);
    return () => window.clearInterval(t);
  }, [scene.still]);
  const shown = (scene.still ?? idx) % slides.length;
  const style = { '--s-top': slides[shown].top, '--s-bot': slides[shown].bottom } as CSSProperties;
  return (
    <div className="bg-stage" aria-hidden="true" style={style}>
      {slides.map((s, i) => (
        <img key={s.src} src={s.src} alt="" className={`bg-slide${i === shown ? ' on' : ''}`} style={{ objectPosition: s.pos }} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
      ))}
      <div className="bg-scrim" />
    </div>
  );
}
