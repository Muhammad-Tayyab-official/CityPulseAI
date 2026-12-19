import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/** Scroll reveal, step reveal and 3D tilt. Everything is skipped for prefers-reduced-motion. */
export function useUiEffects(path: string) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target as HTMLElement;
        el.classList.add(el.classList.contains('string-card-reveal') ? 'is-inview' : 'reveal-visible');
        io.unobserve(el);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    const prep = () => {
      if (reduce) return;
      document.querySelectorAll<HTMLElement>('.page-content > *:not(.page-heading):not([data-reveal]), .reveal-on-scroll:not([data-reveal])').forEach(el => {
        el.dataset.reveal = '1'; el.classList.add('reveal-on-scroll'); io.observe(el);
      });
      document.querySelectorAll<HTMLElement>('.workflow-step:not([data-reveal]), .activity-item:not([data-reveal])').forEach((el, i) => {
        el.dataset.reveal = '1'; el.classList.add('string-card-reveal', 'evaluator-string-node');
        el.style.transitionDelay = `${Math.min(i, 8) * 60}ms`; io.observe(el);
      });
    };
    prep();
    let raf = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(prep); });
    const observeRoot = document.querySelector('.page-content') ?? document.querySelector('main');
    if (observeRoot) mo.observe(observeRoot, { childList: true, subtree: true });

    let cur: HTMLElement | null = null;
    const reset = (el: HTMLElement) => { el.classList.remove('is-tilting'); el.style.transform = ''; };
    const move = (e: PointerEvent) => {
      if (reduce || !fine) return;
      const el = (e.target as HTMLElement).closest?.('[data-tilt-3d]') as HTMLElement | null;
      if (cur && cur !== el) reset(cur);
      cur = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add('is-tilting');
      el.style.transform = `perspective(800px) rotateX(${(0.5 - y) * 8}deg) rotateY(${(x - 0.5) * 10}deg) scale(1.015)`;
      const g = el.querySelector<HTMLElement>('.tilt-3d-glare');
      if (g) { g.style.setProperty('--gx', `${x * 100}%`); g.style.setProperty('--gy', `${y * 100}%`); }
    };
    const ripple = (e: PointerEvent) => {
      if (reduce) return;
      const el = (e.target as HTMLElement).closest?.('.nav-item, .rd-card, .rd-row, .city-pill') as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dot = document.createElement('span');
      dot.className = 'cp-ripple';
      dot.style.left = `${e.clientX - r.left}px`;
      dot.style.top = `${e.clientY - r.top}px`;
      el.appendChild(dot);
      window.setTimeout(() => dot.remove(), 700);
    };
    document.addEventListener('pointerdown', ripple, { passive: true });
    document.addEventListener('pointermove', move, { passive: true });
    return () => { io.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); document.removeEventListener('pointermove', move); document.removeEventListener('pointerdown', ripple); if (cur) reset(cur); };
  }, [path]);
}

export function ScrollChrome() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const bar = document.getElementById('scroll-progress-bar');
    let raf = 0;
    const update = () => {
      raf = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.transform = `scaleX(${h > 0 ? Math.min(1, window.scrollY / h) : 0})`;
      setShow(window.scrollY > 500 && h > 700);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <>
      <div id="scroll-progress-bar" aria-hidden="true" />
      <button id="back-to-top-btn" type="button" className={show ? 'show' : ''} aria-label="Back to top" tabIndex={show ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
        <ArrowUp className="size-5" />
      </button>
    </>
  );
}
