// useScrollReveal — fades and slides an element up when it enters the viewport.
// Uses the Intersection Observer API (no library needed).
// Pass the returned ref to any element's ref prop.
//
// Usage:
//   const ref = useScrollReveal({ delay: 100 });
//   <div ref={ref}>...</div>
//
// CSS classes "scroll-reveal" and "scroll-reveal-visible" must exist in style.css.

import { useEffect, useRef } from "react";

function useScrollReveal({ threshold = 0.12, delay = 0 } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Respect the user's motion preference — skip animation if requested
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    el.classList.add("scroll-reveal");

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.style.transitionDelay = `${delay}ms`;
          el.classList.add("scroll-reveal-visible");
          observer.unobserve(el);
        }
      },
      { threshold }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [delay, threshold]);

  return ref;
}

export default useScrollReveal;
