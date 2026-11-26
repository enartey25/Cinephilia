import { useEffect, useRef } from 'react';

/**
 * Adds `is-in` to the element (and keeps it) once it scrolls into view.
 * Content is visible by default; the hidden starting pose only applies once
 * JS has marked the document with `.js-reveal`, so nothing is lost without it.
 */
export function useReveal({ threshold = 0.18, rootMargin = '0px 0px -8% 0px' } = {}) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!('IntersectionObserver' in window)) { el.classList.add('is-in'); return undefined; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.add('is-in'); io.disconnect(); }
    }, { threshold, rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, rootMargin]);
  return ref;
}

document.documentElement.classList.add('js-reveal');
