import { readPreference, writePreference } from "./browser-storage.js";
import { useScrollReveal } from "./Motion";
import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import SiteFooter from "./SiteFooter";
export function ConsentBanner() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(!readPreference("axiom-analytics"));
    const fn = () => setOpen(true);
    window.addEventListener("privacy-settings", fn);
    return () => window.removeEventListener("privacy-settings", fn);
  }, []);
  function choose(v) {
    writePreference("axiom-analytics", v);
    setOpen(false);
  }
  return open ? (
    <aside className="consent-banner" aria-label="Настройки аналитики">
      <div>
        <strong>Только полезная аналитика</strong>
        <p>
          С вашего согласия сохраняем обезличенные события использования. Без
          рекламных трекеров. <a href="/privacy">Подробнее</a>
        </p>
      </div>
      <button onClick={() => choose("declined")}>Отклонить</button>
      <button className="accept" onClick={() => choose("accepted")}>
        Разрешить
      </button>
    </aside>
  ) : null;
}
export function RouteEffects() {
  const { pathname, hash } = useLocation();
  useScrollReveal(pathname);
  useEffect(() => {
    document.querySelector("main")?.setAttribute("id", "main-content");
    if (hash) {
      setTimeout(
        () =>
          document
            .getElementById(hash.slice(1).split("?")[0])
            ?.scrollIntoView(),
        60,
      );
    } else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}
export function NotFound() {
  return (
    <div>
      <Navbar />
      <main id="main-content" className="obs-section">
        <span className="section-kicker">404 / ВНЕ ПОЛЯ ЗРЕНИЯ</span>
        <h1 className="page-display">
          Здесь пока
          <br />
          нет сигнала.
        </h1>
        <p>
          Страница не найдена. Вернитесь на главную или изучите решения Axiom
          AI.
        </p>
        <a href="/" className="button button-primary">
          На главную ↗
        </a>
      </main>
      <SiteFooter />
    </div>
  );
}
