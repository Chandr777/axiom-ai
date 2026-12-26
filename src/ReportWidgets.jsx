import { useState } from "react";
import { createPromptBrief } from "./reportAnalytics";
import evidence from "./content/report-summary.json";
import "./reports.css";

const percent = (n) => (n === null ? "—" : `${n}%`);
export function ReportPreview() {
  return (
    <div className="real-report-preview">
      <a className="report-teaser teaser-ai" href="/report">
        <div className="teaser-eyebrow">
          <span>ОТЧЁТ 01 / AI-ВИДИМОСТЬ</span>
          <span>↗</span>
        </div>
        <h3>
          100% — ещё
          <br />
          не вся картина.
        </h3>
        <div className="teaser-comparison">
          <strong className="comparison-branded">{percent(evidence.branded.mentionRate)}</strong>
          <span className="comparison-divider" aria-hidden="true">
            ≠
          </span>
          <strong className="comparison-unbranded">{percent(evidence.unbranded.mentionRate)}</strong>
          <span className="comparison-caption comparison-caption-branded">
            в вопросах о бренде<br />
            {evidence.branded.mentions} из {evidence.branded.answered} ответов
          </span>
          <span className="comparison-caption comparison-caption-unbranded">
            при выборе подрядчика<br />
            {evidence.unbranded.mentions} из {evidence.unbranded.answered} ответов
          </span>
        </div>
        <p>
          Один бренд. Разные вопросы. Откройте разборы ответов и узнайте, что
          скрывается за процентами.
        </p>
        <span className="teaser-action">
          Разобрать отчёт <span>↗</span>
        </span>
      </a>
      <a className="report-teaser teaser-tech" href="/report?view=technical">
        <div className="teaser-eyebrow">
          <span>ОТЧЁТ 02 / ТЕХНИЧЕСКИЙ АУДИТ</span>
          <span>↗</span>
        </div>
        <h3>
          Шесть адресов
          <br />
          снова доступны.
        </h3>
        <div className="teaser-url-matrix" aria-hidden="true">
          {evidence.technical.map((r) => (
            <span key={r.path} className={r.recovered ? "recovered" : ""}>
              {r.recovered ? "↗" : "✓"}
            </span>
          ))}
        </div>
        <div className="teaser-before-after">
          <span>
            <strong>11</strong> до
          </span>
          <span aria-hidden="true">→</span>
          <span>
            <strong>17</strong> после
          </span>
        </div>
        <p>
          Сравните одни и те же URL до и после исправлений. В каждой строке —
          статус и время проверки.
        </p>
        <span className="teaser-action">
          Сравнить результаты <span>↗</span>
        </span>
      </a>
      <p className="report-provenance">
        Два собственных отчёта Axiom AI от 15 ноября 2026 года. Исследования
        агентства, не клиентские кейсы. Техническая доступность не доказывает
        рост AI-видимости.
      </p>
    </div>
  );
}

export function PromptLab() {
  const [brief, setBrief] = useState({
    brand: "Axiom AI",
    niche: "GEO-продвижение",
    region: "Россия",
    audience: "b2b",
  });
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const prompts = createPromptBrief(brief);
  const [active, setActive] = useState("choice");
  const selected = prompts.find((p) => p.id === active) || prompts[0];
  const text = () =>
    [
      "Вопросы для предварительного GEO-аудита",
      `Бренд: ${brief.brand}; ниша: ${brief.niche}; регион: ${brief.region}`,
      "Шаблоны вопросов. AI-замеры ещё не выполнялись.",
      "",
      ...prompts.map(
        (p, i) =>
          `${i + 1}. ${p.label} [${p.type === "branded" ? "брендовый" : "небрендовый"}]\n${p.text}`,
      ),
    ].join("\n\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setError("");
    } catch {
      setError("Копирование недоступно. Скачайте вопросы файлом.");
    }
  }
  function download() {
    const blob = new Blob(["\ufeff" + text()], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "axiom-audit-questions.txt";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="obs-section prompt-lab-section" id="prompt-lab">
      <div className="section-heading">
        <div>
          <span className="section-kicker">ПОПРОБУЙТЕ НА СВОЁМ БИЗНЕСЕ</span>
          <h2>
            А что ваши клиенты
            <br />
            спрашивают у AI?
          </h2>
        </div>
        <p>
          Соберите стартовый набор вопросов для аудита. Данные остаются в
          браузере; запросы к AI не выполняются.
        </p>
      </div>
      <div className="prompt-lab">
        <div className="prompt-lab-inputs">
          <span className="mini-label">01 / ВАША ЗАДАЧА</span>
          {[
            ["brand", "Бренд"],
            ["niche", "Ниша или услуга"],
            ["region", "Регион"],
          ].map(([key, label]) => (
            <label key={key} htmlFor={`lab-${key}`}>
              {label}
              <input
                id={`lab-${key}`}
                value={brief[key]}
                maxLength={100}
                onChange={(e) => {
                  setBrief({ ...brief, [key]: e.target.value });
                  setCopied(false);
                }}
              />
            </label>
          ))}
          <label htmlFor="lab-audience">
            Тип бизнеса
            <select
              id="lab-audience"
              value={brief.audience}
              onChange={(e) => {
                setBrief({ ...brief, audience: e.target.value });
                setCopied(false);
              }}
            >
              <option value="b2b">B2B и услуги</option>
              <option value="commerce">Интернет-магазин</option>
              <option value="local">Локальный бизнес</option>
            </select>
          </label>
          <p>
            Подсказка: конкретная ниша даёт более полезные вопросы. Например,
            «CRM для застройщика», а не «IT».
          </p>
        </div>
        <div className="prompt-lab-output">
          <div className="lab-output-top">
            <span className="mini-label">
              02 / ШЕСТЬ РАКУРСОВ ОДНОГО БРЕНДА
            </span>
            <span className="lab-template-badge">ШАБЛОНЫ ВОПРОСОВ</span>
          </div>
          <div className="intent-buttons" aria-label="Намерение покупателя">
            {prompts.map((p) => (
              <button
                key={p.id}
                aria-pressed={active === p.id}
                onClick={() => setActive(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="generated-question">
            <span>
              {selected.type === "branded"
                ? "БРЕНДОВЫЙ ВОПРОС"
                : "НЕБРЕНДОВЫЙ ВОПРОС"}
            </span>
            <p>{selected.text}</p>
          </div>
          <p className="lab-explanation">
            {selected.type === "branded"
              ? "Проверяет точность сведений об уже названной компании. Не показывает самостоятельное обнаружение бренда."
              : "Показывает, как клиент может искать решение без названия вашей компании. Для выводов нужно выполнить и сохранить реальные замеры."}
          </p>
          <div className="lab-actions">
            <button className="button button-primary" onClick={copy}>
              {copied ? "Скопировано ✓" : "Скопировать все 6 вопросов"}
            </button>
            <button className="text-button" onClick={download}>
              Скачать TXT ↓
            </button>
          </div>
          <span className="sr-only" role="status">
            {copied ? "Шесть вопросов скопированы" : ""}
          </span>
          {error && (
            <p className="small-muted" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <div className="lab-next-step">
        <span>
          Вопросы — начало. Ответы и источники покажут реальную картину.
        </span>
        <a className="text-button" href="/express">
          Заказать первый срез ↗
        </a>
      </div>
    </section>
  );
}
