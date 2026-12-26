import { BeforeAfterCompare, EvidenceConnections } from "./InteractiveMotion";
import { useMotion } from "./Motion";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Navbar from "./Navbar";
import SiteFooter from "./SiteFooter";
import evidence from "./content/report-evidence.json";
import { PromptLab } from "./ReportWidgets";
import "./reports.css";

const archiveUrl = "/research/geo-ai-pilot-v1-public.json";
const percent = (n) => (n === null ? "—" : `${n}%`);
function Download({ kind, children }) {
  return (
    <a
      className="button button-secondary"
      href={`/reports/axiom-${kind}-report.pdf`}
      download
    >
      {children || "Скачать PDF"} <span aria-hidden="true">↓</span>
    </a>
  );
}
function Counts({ type, metric, onSelect, active }) {
  const g = evidence[type];
  return (
    <button
      type="button"
      className={`answer-count ${type} metric-control`}
      aria-pressed={active}
      onClick={onSelect}
    >
      <span>
        {type === "branded"
          ? "В вопросе уже назван Axiom AI"
          : "Клиент выбирает без подсказки бренда"}
      </span>
      <strong>
        {percent(metric === "citations" ? g.citationRate : g.mentionRate)}
      </strong>
      <span>
        {metric === "citations" ? g.citations : g.mentions} из {g.answered}{" "}
        ответов{" "}
        {metric === "citations" ? "содержат ссылку на домен" : "содержат бренд"}
      </span>
    </button>
  );
}
function AIReport() {
  const { enabled } = useMotion();
  const explorer = useRef(null);
  const [metric, setMetric] = useState("mentions");
  const [type, setType] = useState("unbranded");
  const [query, setQuery] = useState("Q1");
  const [repeat, setRepeat] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [archive, setArchive] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const questions = evidence.observations.filter(
    (o) => o.type === type && o.repeat === 1,
  );
  const selected =
    evidence.observations.find(
      (o) => o.queryId === query && o.repeat === repeat,
    ) || questions[0];
  const full = archive?.observations.find(
    (o) => o.queryId === selected.queryId && o.repeat === selected.repeat,
  )?.summary;
  useEffect(() => {
    if (!expanded || archive) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(archiveUrl, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!Array.isArray(data.observations)) throw Error();
        setArchive(data);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError(
            "Не удалось загрузить архив. Откройте публичный JSON по ссылке ниже.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [expanded, archive]);
  function chooseType(t) {
    setType(t);
    setQuery(t === "branded" ? "Q6" : "Q1");
    setRepeat(1);
    setExpanded(false);
  }
  return (
    <section className="report-sheet" aria-labelledby="ai-report-heading">
      <div className="report-sheet-header">
        <div>
          <span className="section-kicker">
            РЕАЛЬНОЕ ИССЛЕДОВАНИЕ / CHATGPT SEARCH
          </span>
          <h2 id="ai-report-heading">
            Бренд назвали.
            <br />
            Но выбрали ли его?
          </h2>
        </div>
        <div className="report-seal">
          <span>AXIOM AI</span>
          <strong>12 / 36</strong>
          <span>
            ответов получено
            <br />
            из плана по трём системам
          </span>
        </div>
      </div>
      <p className="report-lead">
        На нашем собственном примере видно: ответ о названной компании и
        самостоятельное обнаружение бренда — разные задачи.
      </p>
      <p className="archive-disclaimer">В открытом отчёте даны краткие пересказы. Названия сторонних организаций и адреса сайтов заменены постоянными обозначениями. Все показатели сохранены. В клиентском отчёте по AI-видимости указаны реальные названия и ссылки.</p>
      <div className="report-metric-picker" aria-label="Показатель отчёта">
        <button
          aria-pressed={metric === "mentions"}
          onClick={() => setMetric("mentions")}
        >
          Упоминания бренда
        </button>
        <button
          aria-pressed={metric === "citations"}
          onClick={() => setMetric("citations")}
        >
          Ссылки на домен
        </button>
        <span>Нажмите на показатель, чтобы открыть разборы ответов ↓</span>
      </div>
      <div className="report-counts">
        <Counts
          type="branded"
          metric={metric}
          active={type === "branded"}
          onSelect={() => {
            chooseType("branded");
            explorer.current?.scrollIntoView({
              block: "start",
              behavior: enabled ? "smooth" : "auto",
            });
            explorer.current?.focus({ preventScroll: true });
          }}
        />
        <div className="count-separator" aria-hidden="true">
          ≠
        </div>
        <Counts
          type="unbranded"
          metric={metric}
          active={type === "unbranded"}
          onSelect={() => {
            chooseType("unbranded");
            explorer.current?.scrollIntoView({
              block: "start",
              behavior: enabled ? "smooth" : "auto",
            });
            explorer.current?.focus({ preventScroll: true });
          }}
        />
      </div>
      <div className="analyst-note">
        <span>ВЫВОД АНАЛИТИКА</span>
        <p>
          В 10 ответах на небрендовые вопросы Axiom AI не упомянут. Два
          брендовых ответа содержат имя и ссылку, но название уже было в
          вопросе. Это исходный срез, а не доказательство роста или
          рекомендаций.
        </p>
      </div>
      <div
        className="answer-explorer"
        ref={explorer}
        tabIndex={-1}
        role="region"
        aria-labelledby="answer-explorer-heading"
      >
        <div className="metric-evidence-trail">
          <span>
            ОТВЕТЫ В РАСЧЁТЕ:{" "}
            {evidence.observations.filter((o) => o.type === type).length}
          </span>
          <div>
            {evidence.observations
              .filter((o) => o.type === type)
              .map((o) => (
                <button
                  key={o.id}
                  aria-pressed={selected.id === o.id}
                  className={
                    (metric === "mentions" ? o.mentions : o.cited)
                      ? "has-signal"
                      : "no-signal"
                  }
                  onClick={() => {
                    setQuery(o.queryId);
                    setRepeat(o.repeat);
                    setExpanded(false);
                  }}
                >
                  {o.queryId} · {o.repeat}
                  <span aria-hidden="true">
                    {(metric === "mentions" ? o.mentions : o.cited) ? "✓" : "—"}
                  </span>
                </button>
              ))}
          </div>
        </div>
        <div className="explorer-topline">
          <div>
            <span className="section-kicker">РАЗБОР ВЫБОРКИ</span>
            <h3 id="answer-explorer-heading">Что показал каждый ответ</h3>
          </div>
          <div className="segmented-control" aria-label="Тип вопроса">
            {[
              ["unbranded", "Без бренда"],
              ["branded", "О бренде"],
            ].map(([v, l]) => (
              <button
                key={v}
                aria-pressed={type === v}
                onClick={() => chooseType(v)}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="question-list" aria-label="Вопрос исследования">
          {questions.map((o) => (
            <button
              key={o.queryId}
              aria-pressed={query === o.queryId}
              onClick={() => {
                setQuery(o.queryId);
                setExpanded(false);
              }}
            >
              <span>{o.queryId}</span>
              {o.query}
            </button>
          ))}
        </div>
        <div className="observation-card">
          <div className="observation-meta">
            <span>CHATGPT SEARCH · 15.11.2026</span>
            <div className="repeat-picker" aria-label="Независимый повтор">
              {[1, 2].map((n) => (
                <button
                  key={n}
                  aria-pressed={repeat === n}
                  onClick={() => {
                    setRepeat(n);
                    setExpanded(false);
                  }}
                >
                  Повтор {n}
                </button>
              ))}
            </div>
          </div>
          <p className="observed-question" key={selected.id}>
            «{selected.query}»
          </p>
          <div className="signal-pills">
            <span
              className={
                selected.mentions ? "signal-positive" : "signal-negative"
              }
            >
              {selected.mentions ? "✓ Бренд упомянут" : "— Бренд не упомянут"}
            </span>
            <span
              className={selected.cited ? "signal-positive" : "signal-negative"}
            >
              {selected.cited
                ? "✓ Ссылка на домен есть"
                : "— Ссылки на домен нет"}
            </span>
            <span>Поисковый режим</span>
          </div>
          <EvidenceConnections
            key={selected.id}
            text={expanded && full ? full : selected.snippet}
            sources={selected.sources}
            expanded={expanded}
            hasFull={Boolean(full)}
            onExpand={() => {
              setExpanded(!expanded);
              setError("");
            }}
            loading={loading}
            error={error}
          />
        </div>
      </div>
      <div className="source-map">
        <div>
          <span className="section-kicker">КАРТА ИСТОЧНИКОВ</span>
          <h3>
            На какие источники
            <br />
            ссылаются ответы?
          </h3>
          <p>
            Частота ссылок в 10 небрендовых ответах. Повтор ссылки внутри одного
            ответа не увеличивает счётчик. Это не рейтинг качества сайтов.
          </p>
        </div>
        <div className="source-bars">
          {evidence.sources.slice(0, 6).map((s) => (
            <div className="source-bar" key={s.host}>
              <div>
                <span>{s.host}</span>
                <strong>
                  {s.answers} / {evidence.unbranded.answered}
                </strong>
              </div>
              <meter
                min={0}
                max={evidence.unbranded.answered}
                value={s.answers}
                aria-label={`${s.host}: в ${s.answers} из ${evidence.unbranded.answered} ответов`}
              />
            </div>
          ))}
        </div>
      </div>
      <details className="report-method">
        <summary>Методика и границы выводов</summary>
        <p>
          Шесть фиксированных русскоязычных вопросов, два независимых повтора,
          новые диалоги, видимый режим веб-поиска. Период: {evidence.period}.
          Модель и фактический регион не раскрыты. Получены ответы одной
          системы; замеры Яндекса с Алисой и Perplexity не завершены из-за
          ограничений доступа. Маленькая выборка не представляет весь рынок.
        </p>
        <a href="/research/ai-visibility-pilot">
          Полный протокол и ограничения ↗
        </a>
      </details>
      <div className="report-downloads">
        <Download kind="visibility">Забрать реальный отчёт PDF</Download>
        <a href="/reports/axiom-observations.csv" download>
          Таблица наблюдений CSV ↓
        </a>
        <a href={archiveUrl} download>
          Обезличенные данные JSON ↓
        </a>
      </div>
    </section>
  );
}
function TechnicalReport() {
  const [phase, setPhase] = useState("after");
  const [onlyRecovered, setOnlyRecovered] = useState(false);
  const [selected, setSelected] = useState("/about");
  const rows = onlyRecovered
    ? evidence.technical.filter((r) => r.recovered)
    : evidence.technical;
  const record = evidence.technical.find((r) => r.path === selected) || rows[0];
  const success = evidence.technical.filter((r) => r[phase] === 200).length;
  return (
    <section
      className="report-sheet technical-sheet"
      aria-labelledby="technical-report-heading"
    >
      <div className="report-sheet-header">
        <div>
          <span className="section-kicker">ВНУТРЕННИЙ КЕЙС / AXIOM-AI.SU</span>
          <h2 id="technical-report-heading">
            Исправления,
            <br />
            которые можно проверить.
          </h2>
        </div>
        <div className="technical-gain">
          <strong>+6</strong>
          <span>
            адресов стали доступны
            <br />в той же выборке
          </span>
        </div>
      </div>
      <p className="report-lead">
        17 адресов. Два замера. Сравните исходное состояние и результат
        исправлений самостоятельно.
      </p>
      <BeforeAfterCompare rows={evidence.technical} />
      <div className="technical-stage">
        <div className="tech-stage-top">
          <div className="segmented-control" aria-label="Период HTTP-проверки">
            {[
              ["before", "До исправлений"],
              ["after", "После исправлений"],
            ].map(([v, l]) => (
              <button
                key={v}
                aria-pressed={phase === v}
                onClick={() => setPhase(v)}
              >
                {l}
              </button>
            ))}
          </div>
          <span>
            15 ноября 2026 · {phase === "before" ? "15:23" : "19:25"} мск
          </span>
        </div>
        <div className="technical-score">
          <strong>
            {success}
            <span>/ {evidence.technical.length}</span>
          </strong>
          <div>
            <h3>адресов вернули HTTP 200</h3>
            <p>
              {phase === "before"
                ? "Шесть адресов отвечали ошибкой 404."
                : "Все адреса исходной выборки доступны."}
            </p>
          </div>
        </div>
        <div
          className="url-signal-map"
          aria-label="Выберите адрес для просмотра доказательства"
        >
          {evidence.technical.map((r, i) => (
            <button
              key={r.path}
              aria-pressed={selected === r.path}
              onClick={() => setSelected(r.path)}
              className={`${r[phase] === 200 ? "url-ok" : "url-fail"} ${r.recovered ? "was-recovered" : ""}`}
              aria-label={`${r.path}: HTTP ${r[phase]}`}
            >
              <span>{String(i + 1).padStart(2, "0")}</span>
              <strong>{r[phase]}</strong>
              <small>{r.path}</small>
            </button>
          ))}
        </div>
        <div className="url-evidence" aria-live="polite">
          <span className="mini-label">ДОКАЗАТЕЛЬСТВО / {record.path}</span>
          <div>
            <span>
              <b className={record.before === 200 ? "code-ok" : "code-fail"}>
                {record.before}
              </b>
              <small>
                {new Date(record.beforeAt).toLocaleString("ru-RU", {
                  timeZone: "Europe/Moscow",
                })}{" "}
                мск
              </small>
            </span>
            <span aria-hidden="true">→</span>
            <span>
              <b className="code-ok">{record.after}</b>
              <small>
                {new Date(record.afterAt).toLocaleString("ru-RU", {
                  timeZone: "Europe/Moscow",
                })}{" "}
                мск
              </small>
            </span>
          </div>
        </div>
      </div>
      <div className="tech-table-top">
        <h3>Один список URL — честное сравнение.</h3>
        <label>
          <input
            type="checkbox"
            checked={onlyRecovered}
            onChange={(e) => setOnlyRecovered(e.target.checked)}
          />{" "}
          Только исправленные (
          {evidence.technical.filter((r) => r.recovered).length})
        </label>
      </div>
      <div className="table-scroll">
        <table className="tech-comparison-table">
          <caption className="sr-only">
            Сопоставление HTTP-статусов 15 ноября 2026 года
          </caption>
          <thead>
            <tr>
              <th>Адрес</th>
              <th>До</th>
              <th>После</th>
              <th>Результат</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.path}>
                <td>{r.path}</td>
                <td>
                  <span className={r.before === 200 ? "code-ok" : "code-fail"}>
                    {r.before}
                  </span>
                </td>
                <td>
                  <span className="code-ok">{r.after}</span>
                </td>
                <td>{r.recovered ? "Восстановлен" : "Без изменений"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="analyst-note">
        <span>ЧТО ЭТО МЕНЯЕТ</span>
        <p>
          Устранены обнаруженные ошибки публикации адресов. Это необходимая
          техническая основа для доступа к информации. HTTP 200 не подтверждает
          индексацию, рост трафика или цитирований в AI-ответах.
        </p>
      </div>
      <details className="report-method">
        <summary>Как выполнялась проверка</summary>
        <p>
          GET-запросы к www.axiom-ai.su с проверкой TLS и переходами по
          редиректам, с одной сетевой точки. Повторён тот же список из 17
          адресов. Выборка включает страницы и технические файлы и не
          представляет весь сайт. Это архивный кейс, не проверка состояния сайта
          прямо сейчас.
        </p>
        <a href="/cases/axiom-technical-audit">
          Описание исправлений и ограничений ↗
        </a>
      </details>
      <div className="report-downloads">
        <Download kind="technical">Забрать технический отчёт PDF</Download>
        <a href="/research/axiom-technical-baseline-2026-11-15.json" download>
          Исходный замер JSON ↓
        </a>
        <a href="/research/axiom-technical-followup-2026-11-15.json" download>
          Повторный замер JSON ↓
        </a>
      </div>
    </section>
  );
}

export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "technical" ? "technical" : "visibility";
  return (
    <div className="site-shell">
      <Navbar />
      <main id="main-content" className="report-showcase">
        <section className="report-showcase-intro obs-section">
          <span className="section-kicker">
            AXIOM REPORTS / ВНУТРИ РЕАЛЬНОГО ОТЧЁТА
          </span>
          <div className="report-intro-layout">
            <div>
              <h1 className="page-display">
                Не просто цифры.
                <br />
                <span>Вот доказательства.</span>
              </h1>
              <p className="page-intro">
                Изучите разборы ответов, частоту ссылок и результаты проверки адресов.
                Так выводы превращаются в понятный план действий.
              </p>
            </div>
            <div className="report-intro-stamp">
              <span>ДВА ОТЧЁТА</span>
              <strong>
                REAL
                <br />
                DATA.
              </strong>
              <span>AXIOM AI · 15.11.2026</span>
            </div>
          </div>
          <p className="report-provenance">
            Собственные исследования Axiom AI, не результаты клиентских
            проектов. Вместе с протоколом опубликована обезличенная выборка. Эти
            отчёты не обещают аналогичный результат вашему бизнесу.
          </p>
        </section>
        <div className="report-viewer obs-section" id="report-viewer">
          <div className="report-switcher" aria-label="Выберите реальный отчёт">
            <button
              aria-pressed={view === "visibility"}
              onClick={() => setParams({}, { replace: true })}
            >
              <span>01 / AI-ВИДИМОСТЬ</span>
              <strong>Как бренд находят в ответах</strong>
              <small>12 ответов · вопросы · источники</small>
            </button>
            <button
              aria-pressed={view === "technical"}
              onClick={() =>
                setParams({ view: "technical" }, { replace: true })
              }
            >
              <span>02 / ДОСТУПНОСТЬ</span>
              <strong>Технический аудит до / после</strong>
              <small>17 адресов · 2 замера · 6 исправлений</small>
            </button>
          </div>
          {view === "visibility" ? <AIReport /> : <TechnicalReport />}
        </div>
        <PromptLab />
        <section className="obs-section report-toolkit">
          <div className="section-heading">
            <div>
              <span className="section-kicker">ОТ ВЫВОДА К ВНЕДРЕНИЮ</span>
              <h2>
                Что ещё
                <br />
                передаём в работу.
              </h2>
            </div>
            <p>
              Ниже — шаблоны материалов, а не результаты клиентов. Заполняем их
              по данным вашего проекта.
            </p>
          </div>
          <div className="report-toolkit-grid">
            {[
              [
                "Реестр проблем",
                "URL, доказательство, приоритет и способ повторной проверки.",
                "/examples/geo-audit-register.csv",
                "CSV",
              ],
              [
                "Дорожная карта",
                "Последовательность действий и критерии результата.",
                "/examples/geo-roadmap.csv",
                "CSV",
              ],
              [
                "Контент-бриф",
                "Вопрос покупателя, прямой ответ и подтверждения.",
                "/examples/aeo-content-brief.md",
                "MD",
              ],
            ].map(([title, p, href, type]) => (
              <a href={href} download key={title}>
                <span className="mini-label">ШАБЛОН / {type}</span>
                <h3>{title}</h3>
                <p>{p}</p>
                <span>Скачать ↓</span>
              </a>
            ))}
          </div>
          <div className="report-final-cta">
            <div>
              <span className="section-kicker">
                СЛЕДУЮЩИМ МОЖЕТ БЫТЬ ВАШ БРЕНД
              </span>
              <h2>
                Посмотрим
                <br />
                вашу картину?
              </h2>
            </div>
            <a className="button button-primary" href="/express">
              Получить бесплатный отчёт ↗
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
