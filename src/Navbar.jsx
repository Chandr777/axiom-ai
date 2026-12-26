import { useRef, useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import Breadcrumbs from "./Breadcrumbs";
import { getPage } from "./siteData";
import BrandWordmark from "./BrandWordmark";
export default function Navbar() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();
  const page = getPage(location.pathname);
  const en = page?.lang === "en";
  const links = en
    ? [
        ["/en/services", "Solutions"],
        ["/en/methodology", "Method"],
        ["/en/cases", "Evidence"],
        ["/en/pricing", "Pricing"],
        ["/en/about", "About"],
      ]
    : [
        ["/services", "Решения"],
        ["/methodology", "Как работаем"],
        ["/cases", "Доказательства"],
        ["/pricing", "Цены"],
        ["/about", "О компании"],
      ];
  useEffect(() => setOpen(false), [location.pathname]);
  return (
    <>
      <a className="skip-link" href="#main-content">
        Перейти к содержимому
      </a>
      <header
        className="site-header"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            ref.current?.focus();
          }
        }}
      >
        <div className="header-inner">
          <Link
            to={en ? "/en" : "/"}
            className="brand"
            aria-label="Axiom AI — главная"
          >
            <BrandWordmark />
          </Link>
          <nav className="nav" aria-label="Основная навигация">
            {links.map(([path, label]) => (
              <Link
                key={path}
                to={path}
                aria-current={location.pathname === path ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            {page?.alternate && (
              <Link
                className="language-link"
                to={page.alternate}
                lang={en ? "ru" : "en"}
              >
                {en ? "RU" : "EN"}
              </Link>
            )}
            <a className="header-cta" href="/express">
              {en ? "Get a report" : "Получить отчёт"} ↗
            </a>
            <button
              ref={ref}
              className="menu-toggle"
              aria-label={open ? "Закрыть меню" : "Открыть меню"}
              aria-expanded={open}
              aria-controls="mobile-navigation"
              onClick={() => setOpen(!open)}
            >
              <span />
              <span />
            </button>
          </div>
          <nav
            id="mobile-navigation"
            className={`mobile-nav ${open ? "is-open" : ""}`}
            aria-label="Мобильная навигация"
          >
            {links.map(([path, label]) => (
              <Link key={path} to={path}>
                {label}
              </Link>
            ))}
            <Link to="/research">Исследования</Link>
            <Link to="/demo">Интерактивное демо</Link>
            <Link to="/contacts">Контакты</Link>
          </nav>
        </div>
      </header>
      {!["/", "/admin"].includes(location.pathname) && <Breadcrumbs />}
    </>
  );
}
