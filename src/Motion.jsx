import { createContext, useContext, useEffect, useRef, useState } from "react";

const MotionContext = createContext({
  enabled: false,
  reduced: false,
  toggle() {},
});
const preferenceKey = "axiom-motion-v1";

export function MotionProvider({ children }) {
  // SSR and the first browser render agree; content is always readable without JS.
  const [paused, setPaused] = useState(true);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const syncSystem = () => setReduced(media.matches);
    const syncStorage = () => {
      try {
        setPaused(localStorage.getItem(preferenceKey) === "paused");
      } catch {
        setPaused(false);
      }
    };
    const syncVisibility = () => {
      document.documentElement.dataset.pageVisible = document.hidden
        ? "false"
        : "true";
    };
    syncSystem();
    syncStorage();
    syncVisibility();
    if (media.addEventListener) media.addEventListener("change", syncSystem);
    else media.addListener?.(syncSystem);
    window.addEventListener("storage", syncStorage);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", syncSystem);
      else media.removeListener?.(syncSystem);
      window.removeEventListener("storage", syncStorage);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);
  const enabled = !paused && !reduced;
  useEffect(() => {
    document.documentElement.dataset.motion = enabled ? "full" : "reduced";
    return () => {
      delete document.documentElement.dataset.motion;
    };
  }, [enabled]);
  function toggle() {
    const next = !paused;
    setPaused(next);
    try {
      localStorage.setItem(preferenceKey, next ? "paused" : "full");
    } catch {
      /* Preference storage can be unavailable. */
    }
  }
  return (
    <MotionContext.Provider value={{ enabled, reduced, toggle }}>
      {children}
    </MotionContext.Provider>
  );
}

export function useMotion() {
  return useContext(MotionContext);
}

export function MotionToggle({ compact = false }) {
  const { enabled, reduced, toggle } = useMotion();
  return (
    <button
      type="button"
      className={`motion-toggle${compact ? " motion-toggle-compact" : ""}`}
      onClick={toggle}
      disabled={reduced}
      aria-pressed={enabled}
      title={
        reduced
          ? "Используются настройки уменьшения движения вашего устройства"
          : enabled
            ? "Приостановить анимацию"
            : "Включить анимацию"
      }
    >
      <span className="motion-toggle-icon" aria-hidden="true">
        {enabled ? "Ⅱ" : "▷"}
      </span>
      <span>
        {reduced
          ? "Движение уменьшено"
          : enabled
            ? "Анимация: вкл"
            : "Анимация: выкл"}
      </span>
    </button>
  );
}

export function MotionScene({ children, interactive = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const scene = ref.current;
    if (!("IntersectionObserver" in window)) {
      scene.dataset.inView = "true";
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        scene.dataset.inView = entry.isIntersecting ? "true" : "false";
      },
      { threshold: 0 },
    );
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className="hero-art"
      data-in-view="false"
      aria-hidden={interactive ? undefined : true}
    >
      {children}
    </div>
  );
}

// No CSS pre-hiding: failed/disabled JS can never leave the content invisible.
export function useScrollReveal(pathname) {
  const { enabled } = useMotion();
  useEffect(() => {
    if (
      !enabled ||
      pathname.startsWith("/admin") ||
      !("IntersectionObserver" in window) ||
      !Element.prototype.animate
    )
      return;
    const animations = new Set();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          observer.unobserve(el);
          if (el.contains(document.activeElement)) continue;
          const animation = el.animate(
            [
              { opacity: 0, transform: "translate3d(0, 20px, 0)" },
              { opacity: 1, transform: "translate3d(0, 0, 0)" },
            ],
            {
              duration: 680,
              delay: Number(el.dataset.revealDelay || 0),
              easing: "cubic-bezier(.22,1,.36,1)",
              fill: "backwards",
            },
          );
          animations.add(animation);
          animation.finished.then(
            () => animations.delete(animation),
            () => animations.delete(animation),
          );
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -20px 0px" },
    );
    const frame = requestAnimationFrame(() => {
      const groups = new Map();
      document
        .querySelectorAll(
          "main .section-heading, main .observatory-panel, main .solution-row, main .price-card, main .evidence-main, main .evidence-side > a, main .process-grid > article, main .audit-copy, main .form-card, main .report-teaser, main .report-toolkit-grid > a, .page-content > h1, .page-content > section, .obs-section > .page-display",
        )
        .forEach((el) => {
          // Keep initially visible content stable during hydration.
          if (el.getBoundingClientRect().top < window.innerHeight) return;
          const order = groups.get(el.parentElement) || 0;
          groups.set(el.parentElement, order + 1);
          el.dataset.revealDelay = String(Math.min(order * 65, 195));
          observer.observe(el);
        });
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      animations.forEach((animation) => animation.cancel());
    };
  }, [pathname, enabled]);
}
