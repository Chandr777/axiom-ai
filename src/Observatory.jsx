import { Radar, AnswerJourney } from "./InteractiveMotion";
import { ReportPreview, PromptLab } from "./ReportWidgets";
import { MotionToggle } from "./Motion";
import { useEffect, useRef, useState } from "react";
import Navbar from "./Navbar";
import SiteFooter from "./SiteFooter";
import { offers, homeFaq } from "./observatoryData";
import { track } from "./telemetry";

export function Arrow({ diagonal = false }) {
  return (
    <span className="action-arrow" aria-hidden="true">
      {diagonal ? "↗" : "↗"}
    </span>
  );
}
export function LogoMark() {
  const mark = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "600px" });
    observer.observe(mark.current);
    return () => observer.disconnect();
  }, []);
  return (
    <svg ref={mark} viewBox="34 70 1187 1058" fill="none" aria-hidden="true" focusable="false">
      {visible && <image href="/brand/axiom-eye.webp" width="1254" height="1254" />}
    </svg>
  );
}
const variants = {
  ChatGPT: [8, 5, 3],
  Perplexity: [6, 4, 2],
  Gemini: [5, 3, 2],
};
export function Demo({ compact = false }) {
  const [platform, setPlatform] = useState("ChatGPT");
  const [mode, setMode] = useState("overview");
  const [query, setQuery] = useState(0);
  const [mentions, citations, recs] = variants[platform];
  const queries = [
    "Какое GEO-агентство выбрать для B2B?",
    "Как измерить видимость бренда в AI-поиске?",
    "Что входит в GEO-аудит сайта?",
  ];
  function select(v) {
    setPlatform(v);
    track("demo_open", { platform: v });
  }
  function download() {
    const blob = new Blob(
      [
        "\ufeff" +
          [
            "ДЕМО — иллюстративные данные, не результаты клиентов",
            "Платформа;Ответы;Упоминания;Ссылки;Рекомендации",
            `${platform};12;${mentions};${citations};${recs}`,
          ].join("\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = "axiom-demo.csv";
    a.click();
    URL.revokeObjectURL(u);
  }
  return (
    <div className={`observatory-panel ${compact ? "compact" : ""}`}>
      <div className="panel-chrome">
        <div className="panel-brand">
          <LogoMark /> AXIOM <span>OBSERVATORY</span>
        </div>
        <span className="demo-badge">ДЕМО</span>
      </div>
      <div className="panel-layout">
        <aside className="panel-sidebar">
          <span className="sidebar-caption">РАБОЧЕЕ ПРОСТРАНСТВО</span>
          {[
            ["overview", "◫", "Обзор"],
            ["answers", "☷", "Ответы и источники"],
            ["actions", "↗", "План действий"],
          ].map(([id, icon, label]) => (
            <button
              key={id}
              onClick={() => {
                setMode(id);
                track("demo_open", { view: id });
              }}
              className={mode === id ? "selected" : ""}
            >
              <span aria-hidden="true">{icon}</span>
              {label}
            </button>
          ))}
          <div className="sidebar-bottom">
            <span className="status-dot" /> Иллюстративный проект
          </div>
        </aside>
        <div className="panel-body">
          <div className="panel-title">
            <div>
              <span className="mini-label">ДЕМОНСТРАЦИОННЫЙ БРЕНД</span>
              <h3>
                {mode === "overview"
                  ? "Картина AI-видимости"
                  : mode === "answers"
                    ? "За каждой цифрой — ответ"
                    : "От наблюдения к действию"}
              </h3>
            </div>
            <button
              className="icon-button"
              aria-label="Скачать демоданные CSV"
              onClick={download}
            >
              ↓
            </button>
          </div>
          <div className="platform-tabs" aria-label="Платформа">
            {Object.keys(variants).map((v) => (
              <button
                key={v}
                aria-pressed={platform === v}
                onClick={() => select(v)}
              >
                {v}
              </button>
            ))}
            <span>12 ответов · учебная выборка</span>
          </div>
          <div className="demo-view" key={`${mode}-${platform}`}>
            {mode === "overview" ? (
              <>
                <div className="metric-grid">
                  {[
                    ["Упоминания", mentions],
                    ["Ссылки на сайт", citations],
                    ["Рекомендации", recs],
                  ].map(([label, val]) => (
                    <div className="metric" key={label}>
                      <span>{label}</span>
                      <strong>
                        {Math.round((val / 12) * 100)}
                        <small>%</small>
                      </strong>
                      <span>{val} из 12 ответов</span>
                    </div>
                  ))}
                </div>
                <div className="chart-header">
                  <strong>Присутствие в ответах</strong>
                  <span>
                    <i /> Ваш бренд
                  </span>
                </div>
                <div className="chart">
                  <div className="chart-labels">
                    <span>100%</span>
                    <span>50%</span>
                    <span>0%</span>
                  </div>
                  <svg
                    viewBox="0 0 520 155"
                    role="img"
                    aria-label={`Учебный пример: ${mentions} из 12 ответов содержат упоминание. График не отражает реальные замеры.`}
                  >
                    <defs>
                      <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                        <stop stopColor="#8bbbd4" stopOpacity=".35" />
                        <stop offset="1" stopColor="#8bbbd4" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {[20, 75, 130].map((y) => (
                      <path
                        key={y}
                        d={`M0 ${y}H520`}
                        stroke="#e3e9eb"
                        strokeDasharray="4 5"
                      />
                    ))}
                    <path
                      className="chart-area"
                      d="M0 129C40 129 40 107 85 110S140 110 174 85 230 100 265 68 335 85 370 43 455 60 520 17V155H0Z"
                      fill="url(#area)"
                    />
                    <path
                      className="chart-line"
                      pathLength="1"
                      d="M0 129C40 129 40 107 85 110S140 110 174 85 230 100 265 68 335 85 370 43 455 60 520 17"
                      fill="none"
                      stroke="#287293"
                      strokeWidth="3"
                    />
                    <circle cx="520" cy="17" r="5" fill="#287293" />
                  </svg>
                </div>
                <div className="chart-foot">
                  <span>Иллюстрация динамики</span>
                  <button onClick={() => setMode("answers")}>
                    Открыть ответы ↗
                  </button>
                </div>
              </>
            ) : mode === "answers" ? (
              <div className="answer-view">
                <label className="mini-label" htmlFor="demo-query">
                  ВОПРОС ПОКУПАТЕЛЯ
                </label>
                <select
                  id="demo-query"
                  value={query}
                  onChange={(e) => setQuery(Number(e.target.value))}
                >
                  {queries.map((q, i) => (
                    <option key={q} value={i}>
                      {q}
                    </option>
                  ))}
                </select>
                <blockquote>
                  <span className="demo-badge">ПРИМЕР ОТВЕТА</span>
                  <p>
                    {query === 0 ? (
                      <>
                        Для выбора подрядчика сравните{" "}
                        <mark>демонстрационный бренд</mark> и другие компании по
                        методике, составу работ и доступным подтверждениям.
                      </>
                    ) : query === 1 ? (
                      "Фиксируйте вопросы, условия и повторные ответы. Различайте упоминание бренда, ссылку на сайт и рекомендацию."
                    ) : (
                      "Проверка технического доступа, качества фактов, контента и внешних источников. Результат — реестр проблем и план исправлений."
                    )}
                  </p>
                  <p>Кого предлагает ИИ: демонстрационный бренд и сопоставимые агентства. В реальном отчёте здесь указаны названия из сохранённого ответа.</p>
                  <p>Ссылки из ответа: <a href="/methodology">[1] Методика Axiom AI ↗</a>. Другие сайты показываем только если система действительно сослалась на них.</p>
                  <p>Первый шаг: проверить, опубликованы ли состав услуги и цена на странице, которую можно открыть по ссылке.</p>
                </blockquote>
                <p className="small-muted">
                  Текст создан для демонстрации интерфейса. Это не ответ{" "}
                  {platform} и не клиентский результат.
                </p>
              </div>
            ) : (
              <div className="actions-view">
                {[
                  "Уточнить состав услуги и стоимость на посадочной странице",
                  "Устранить расхождения в официальных профилях",
                  "Повторить замер по той же выборке вопросов",
                ].map((x, i) => (
                  <div key={x}>
                    <span>0{i + 1}</span>
                    <p>{x}</p>
                    <span className="pill">
                      {i === 0 ? "Приоритет" : "Следующий этап"}
                    </span>
                  </div>
                ))}
                <a href="/examples/geo-roadmap.csv" download>
                  Скачать пример дорожной карты ↓
                </a>
              </div>
            )}
          </div>
          <div className="panel-note">
            <span className="status-dot" /> Демо: условные данные. Реальное
            исследование доступно{" "}
            <a href="/research/ai-visibility-pilot">по ссылке</a>.
          </div>
        </div>
      </div>
    </div>
  );
}
export function PricingGrid() {
  return (
    <div className="pricing-grid">
      {offers.map((p, i) => (
        <article
          id={p.id}
          className={`price-card ${i === 1 ? "featured" : ""}`}
          key={p.id}
        >
          <span className="mini-label">{p.label}</span>
          <h3>{p.name}</h3>
          <p>{p.desc}</p>
          <div className="price-value">{p.price}</div>
          <span className="small-muted">{p.period}</span>
          <a
            className={`button ${i === 1 ? "button-primary" : "button-secondary"}`}
            href={p.id === "free" ? "/express" : `/?plan=${p.id}#audit`}
            onClick={() => track("pricing_view", { plan: p.id })}
          >
            {p.cta} <Arrow />
          </a>
          <ul>
            {p.features.map((f) => (
              <li key={f}>
                <span aria-hidden="true">✓</span>
                {f}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
export function LeadForm() {
  const [form, setForm] = useState({
    company: "",
    website: "",
    contact: "",
    websiteConfirm: "",
    personalDataConsent: false,
  });
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const [id, setId] = useState("");
  const [key, setKey] = useState("");
  const [selectedPlan, setSelectedPlan] = useState("");
  useEffect(() => {
    setSelectedPlan(new URLSearchParams(window.location.search).get("plan") || "");
  }, []);
  const planName = selectedPlan === "pro" ? "Strategy" : selectedPlan === "business" ? "Growth" : "первый срез AI-видимости";
  async function submit(e) {
    e.preventDefault();
    if (status === "sending") return;
    setStatus("sending");
    track("lead_start");
    const requestKey = key || crypto.randomUUID();
    setKey(requestKey);
    try {
      const r = await fetch("/api/leads", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": requestKey,
        },
        body: JSON.stringify({ ...form, plan: selectedPlan || "visibility-review" }),
      });
      const b = await r.json();
      if (!r.ok)
        throw Error(
          b.error || "Не удалось сохранить заявку. Попробуйте ещё раз.",
        );
      setId(b.id);
      setStatus("sent");
      setKey("");
      track("lead_success");
    } catch (e) {
      setStatus("error");
      setMessage(e.message);
    }
  }
  return (
    <section className="audit-block" id="audit">
      <div className="audit-copy">
        <span className="section-kicker">ВАШ СЛЕДУЮЩИЙ ШАГ</span>
        <h2>
          Начните
          <br />с ясной картины.
        </h2>
        <p>
          Расскажите о компании. Согласуем вопросы и подготовим первый срез
          AI-видимости.
        </p>
        <a className="button button-secondary" href="/pricing#packages">Сравнить тарифы →</a>
        <div className="audit-includes">
          <span>01 / Ответы и источники</span>
          <span>02 / Сравнение с конкурентами</span>
          <span>03 / Приоритеты для роста</span>
        </div>
        <a href="mailto:info@axiom-ai.su">
          info@axiom-ai.su <Arrow />
        </a>
      </div>
      <div className="form-card">
        <span className="mini-label">ОБСУДИТЬ ЗАДАЧУ</span>
        <h3>{selectedPlan ? `Обсудить ${planName}` : "С чего начнём работу?"}</h3>
        {selectedPlan && <p className="small-muted">Вы выбрали тариф {planName}. Уточним задачу, сроки и состав проекта.</p>}
        {status === "sent" ? (
          <div className="success-message" role="status">
            <span className="success-icon">✓</span>
            <h4>Заявка сохранена</h4>
            <p>
              Номер: <strong>{id}</strong>
            </p>
            <p>
              Заявка передаётся команде в Telegram. Специалист свяжется с вами
              по email для согласования состава и срока отчёта.
            </p>
            <a href="/demo">Пока посмотрите пример отчёта ↗</a>
          </div>
        ) : (
          <form onSubmit={submit} className="lead-form">
            {[
              ["company", "Компания или бренд", "Название компании", "text"],
              ["website", "Сайт компании", "example.ru", "text"],
              ["contact", "Рабочий email", "you@company.ru", "email"],
            ].map(([name, label, placeholder, type]) => (
              <label key={name} htmlFor={`lead-${name}`}>
                {label}
                <input
                  id={`lead-${name}`}
                  name={name}
                  type={type}
                  inputMode={name === "website" ? "url" : undefined}
                  required
                  maxLength={
                    name === "contact" ? 254 : name === "website" ? 300 : 120
                  }
                  autoComplete={
                    name === "contact"
                      ? "email"
                      : name === "company"
                        ? "organization"
                        : "url"
                  }
                  value={form[name]}
                  placeholder={placeholder}
                  onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                />
              </label>
            ))}
            <label className="privacy-consent">
              <input
                type="checkbox"
                required
                checked={form.personalDataConsent}
                onChange={(e) =>
                  setForm({ ...form, personalDataConsent: e.target.checked })
                }
              />
              <span>
                Даю <a href="/consent">согласие на обработку данных</a> для
                ответа на заявку. <a href="/privacy">Политика обработки</a>.
              </span>
            </label>
            <input
              className="honeypot"
              tabIndex={-1}
              aria-hidden="true"
              autoComplete="off"
              value={form.websiteConfirm}
              onChange={(e) =>
                setForm({ ...form, websiteConfirm: e.target.value })
              }
            />
            {status === "error" && (
              <p role="alert" className="error-message">
                {message} Вы также можете написать на info@axiom-ai.su.
              </p>
            )}
            <button
              className="button button-primary"
              disabled={status === "sending"}
            >
              {status === "sending"
                ? "Сохраняем заявку…"
                : "Обсудить задачу"}{" "}
              <Arrow />
            </button>
            <p className="form-note">
              Без подписки и обязательств. Срок подтвердит специалист после
              проверки заявки.
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
export default function Observatory() {
  return (
    <div className="site-shell">
      <Navbar />
      <main id="main-content">
        <section className="obs-hero">
          <div className="hero-grid-bg" />
          <div className="hero-topline">
            <span className="section-kicker">
              <i className="status-dot" /> GEO / AEO · ВИДИМОСТЬ В ОТВЕТАХ ИИ
            </span>
            <div className="hero-motion-tools">
              <span className="hero-edition">AXIOM RESEARCH / 2026</span>
              <MotionToggle compact />
            </div>
          </div>
          <div className="obs-hero-content">
            <div className="obs-hero-copy">
              <h1>
                Что ИИ рекомендует
                <br />вашим <span>клиентам?</span>
              </h1>
              <p>
                Axiom AI — российское агентство GEO/AEO для бизнеса. Проверяем, появляется ли ваша компания в ответах ИИ, какие источники он использует и что можно улучшить.
              </p>
              <div className="hero-buttons">
                <a href="/report" className="button button-primary">
                  Посмотреть пример разбора <Arrow />
                </a>
                <a href="/pricing#packages" className="text-button">
                  Выбрать формат работы
                </a>
              </div>
              <div className="hero-footnote">
                <span className="tiny-cross">+</span>
                <span>
                  Собственное исследование Axiom AI
                  <br />
                  с обезличенными результатами и ограничениями выборки.
                </span>
              </div>
            </div>
            <Radar />
          </div>
          <div className="hero-bottom">
            <span>ТЕХНИЧЕСКАЯ ДОСТУПНОСТЬ</span>
            <span>ТОЧНОСТЬ ФАКТОВ</span>
            <span>ПРОВЕРЯЕМЫЕ ИСТОЧНИКИ</span>
            <a href="/methodology">Наша методология ↗</a>
          </div>
        </section>
        <section className="obs-section evidence-teaser" aria-labelledby="evidence-teaser-title">
          <span className="section-kicker">СОБСТВЕННОЕ ИССЛЕДОВАНИЕ · CHATGPT SEARCH</span>
          <div className="section-heading">
            <h2 id="evidence-teaser-title">Знать бренд и рекомендовать его — разные вещи.</h2>
            <a href="/report" className="text-button">Открыть исследование <Arrow /></a>
          </div>
          <p>Мы проверили 12 ответов ChatGPT Search. Когда название Axiom AI уже звучало в вопросе, модель упомянула агентство в обоих ответах (100%). Когда мы попросили выбрать подрядчика без подсказки, агентство не появилось ни в одном из десяти ответов (0%).</p>
          <p>Среди источников были сайты агентств, отраслевые рейтинги и профильные СМИ. В отчёте можно посмотреть, какие источники повторялись и как менялся результат в зависимости от вопроса.</p>
          <p className="small-muted">Это небольшой первичный срез ChatGPT Search, не рейтинг рынка и не клиентский кейс. Первый шаг для бизнеса — проверить те же вопросы без названия бренда и зафиксировать рекомендованные компании и источники.</p>
        </section>
        <AnswerJourney />
        <section className="obs-section demo-section" id="demo">
          <div className="section-heading">
            <div>
              <span className="section-kicker">01 / НАБЛЮДАТЬ</span>
              <h2>
                Увидеть то,
                <br />
                что видит AI.
              </h2>
            </div>
            <p>
              Упоминание — ещё не рекомендация.
              <br />
              Ссылка — ещё не прочитанная страница.
              <br />
              Разбираем каждый сигнал отдельно.
            </p>
          </div>
          <Demo />
          <div className="demo-under">
            <span>Попробуйте переключить платформу и открыть ответы.</span>
            <a href="/demo">
              Полноэкранное демо <Arrow />
            </a>
          </div>
        </section>
        <section className="obs-section solutions-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">02 / ДЕЙСТВОВАТЬ</span>
              <h2>
                От вопроса
                <br />к точке роста.
              </h2>
            </div>
            <p>
              Четыре направления.
              <br />
              Один прозрачный процесс.
            </p>
          </div>
          <div className="solution-list">
            {[
              [
                "01",
                "GEO-аудит",
                "Где вас не видят — и почему.",
                "Проверяем доступность, факты и ответы. Передаём реестр проблем с доказательствами.",
                "geo-audit",
              ],
              [
                "02",
                "GEO-продвижение",
                "Превращаем выводы в изменения.",
                "Исправляем техническую основу, структуру информации и внешние подтверждения.",
                "geo-promotion",
              ],
              [
                "03",
                "AEO-оптимизация",
                "На вопросы должны быть ответы.",
                "Создаём страницы с понятными условиями, ограничениями и проверяемыми фактами.",
                "aeo",
              ],
              [
                "04",
                "Мониторинг",
                "Измеряем на одной системе координат.",
                "Повторяем вопросы, сохраняем ответы и отделяем реальную динамику от шума.",
                "ai-visibility-monitoring",
              ],
            ].map(([n, title, lead, text, slug]) => (
              <a className="solution-row" href={`/services/${slug}`} key={n}>
                <span className="solution-num">{n}</span>
                <div>
                  <h3>{title}</h3>
                  <span>{lead}</span>
                </div>
                <p>{text}</p>
                <Arrow />
              </a>
            ))}
          </div>
        </section>
        <section className="evidence-section">
          <div className="obs-section">
            <div className="section-heading">
              <div>
                <span className="section-kicker">03 / ПРОВЕРЯТЬ</span>
                <h2>
                  Доверие начинается
                  <br />с исходных данных.
                </h2>
              </div>
              <a className="text-button" href="/cases">
                Все доказательства <Arrow />
              </a>
            </div>
            <ReportPreview />
          </div>
        </section>
        <section className="obs-section process-section">
          <span className="section-kicker">04 / УЛУЧШАТЬ</span>
          <div className="section-heading">
            <h2>
              От первого замера
              <br />
              к проверяемым изменениям.
            </h2>
            <a href="/methodology" className="text-button">
              Как устроена проверка <Arrow />
            </a>
          </div>
          <div className="process-grid">
            {[
              [
                "01",
                "Фиксируем вопросы",
                "Согласуем намерение покупателя, регион и формулировки; сохраняем условия замера.",
              ],
              [
                "02",
                "Проводим диагностику",
                "Смотрим исходные ответы, рекомендации и ссылки; отделяем наблюдения от предположений.",
              ],
              [
                "03",
                "Исправляем по приоритету",
                "Передаём задания или внедряем согласованные изменения в контенте и технической основе.",
              ],
              [
                "04",
                "Повторяем замер",
                "Проверяем те же вопросы в сопоставимых условиях и показываем исходные ответы рядом.",
              ],
            ].map(([n, t, p]) => (
              <article key={n}>
                <span>{n}</span>
                <h3>{t}</h3>
                <p>{p}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="obs-section pricing-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">05 / НАЧАТЬ</span>
              <h2>
                Выберите
                <br />
                масштаб задачи.
              </h2>
            </div>
            <a href="/pricing" className="text-button">
              Полный состав и условия <Arrow />
            </a>
          </div>
          <PricingGrid />
          <p className="pricing-note">
            Стоимость из действующих тарифов Axiom AI. Состав, сроки и внешние
            расходы фиксируются до начала проекта. Доступность платформ
            согласуется отдельно. Позиции в ответах моделей не гарантируются.
          </p>
        </section>
        <section className="obs-section home-faq">
          <div>
            <span className="section-kicker">ЕСТЬ ВОПРОСЫ?</span>
            <h2>
              Давайте
              <br />
              разберёмся.
            </h2>
            <a href="/faq" className="text-button">
              Больше ответов <Arrow />
            </a>
          </div>
          <div>
            {homeFaq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <PromptLab />
        <LeadForm />
      </main>
      <SiteFooter />
    </div>
  );
}
export function DemoPage() {
  return (
    <div className="site-shell">
      <Navbar />
      <main id="main-content" className="obs-section">
        <span className="section-kicker">AXIOM OBSERVATORY</span>
        <h1 className="page-display">
          Исследуйте
          <br />
          AI-видимость.
        </h1>
        <p className="page-intro">
          Интерактивный образец интерфейса. Все числа и ответы в панели —
          иллюстративные.
        </p>
        <h2>Как устроена панель отчёта?</h2>
        <Demo />
        <section className="notice-panel"><h2>Как пользоваться демонстрацией?</h2><p>Выберите платформу и посмотрите, как меняются показатели в панели. Затем переключитесь между обзором и ответами, выберите вопрос и изучите показанный текст. Ссылки и выделения помогают понять, где искать упоминание бренда и как связывать вывод с источником. Скачивание CSV показывает формат передачи сводных данных.</p><p>Демонстрация работает на заранее подготовленном наборе. Переключение платформ не отправляет запрос в нейросеть и не запускает проверку вашего сайта. Здесь показана логика интерфейса: числа, названия и тексты нельзя использовать как доказательство эффективности продвижения или результат клиентского проекта.</p></section>
        <section className="notice-panel"><h2>Чем отличаются показатели видимости?</h2><p>Упоминание означает, что бренд назван в ответе. Цитирование означает наличие ссылки на проверяемый домен. Рекомендация учитывается отдельно: система может назвать компанию без совета обратиться к ней. Для реального отчёта каждый показатель должен сопровождаться исходным числом наблюдений и понятным правилом подсчёта.</p><p>Один ответ не характеризует всю выдачу. Вопрос, язык, регион, режим поиска и время могут влиять на результат. Поэтому сначала фиксируют выборку и условия, сохраняют полные ответы, а затем повторяют проверку в сопоставимом режиме. Ошибки получения ответа отделяют от ответов без упоминания компании.</p></section>
        <section className="notice-panel"><h2>Где посмотреть реальные данные?</h2><p>В разделе <a href="/report">реальных отчётов</a> доступны собственные исследования Axiom AI: архив AI-ответов с источниками и техническая проверка сайта до и после изменений. Там можно сравнить наблюдения, изучить ограничения и скачать материалы. Это отдельные данные, которые не связаны с иллюстративными числами этой панели.</p><p>Чтобы подготовить проверку своего проекта, определите бренд, сайт, рынок и вопросы покупателей. На странице <a href="/services/ai-visibility-monitoring">мониторинга AI-видимости</a> описаны состав работ и журнал наблюдений, а в <a href="/methodology">методологии</a> — порядок измерения. Для первичного запроса используйте <a href="/express">форму Express</a>; состав и доступность платформ подтверждаются до сбора ответов.</p><p><a href="https://dzen.ru/a/awH6Qf8-YWVOKsPI#kogo_posovetyet_neiiroset_esli_klient_e" rel="noopener noreferrer">Как проверить, рекомендует ли ИИ ваш бизнес: пошаговый разбор в Дзене</a></p></section>
        <p>
          Реальные наблюдения доступны в{" "}
          <a href="/research/ai-visibility-pilot">открытом исследовании</a>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
