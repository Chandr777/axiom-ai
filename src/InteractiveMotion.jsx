import { useEffect, useRef, useState } from "react";
import { MotionScene, useMotion } from "./Motion";
import { revealPercent, evidenceParts } from "./interactionLogic";
import "./interactive-motion.css";

function useSceneActivity() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [foreground, setForeground] = useState(true);
  useEffect(() => {
    const el = ref.current;
    const sync = () => setForeground(!document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    let observer;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        ([entry]) => setVisible(entry.isIntersecting),
        { threshold: 0.1 },
      );
      observer.observe(el);
    } else setVisible(true);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return { ref, active: visible && foreground };
}
function useStory(size, delay) {
  const { enabled } = useMotion();
  const { ref, active } = useSceneActivity();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!enabled || !playing || !active) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % size), delay);
    return () => clearTimeout(t);
  }, [enabled, playing, active, step, size, delay]);
  const choose = (i) => {
    setPlaying(false);
    setStep((i + size) % size);
  };
  return {
    ref,
    step,
    choose,
    setStep,
    playing,
    setPlaying,
    running: playing && enabled && active,
    enabled,
  };
}
export {default as Radar} from "./Radar";
const steps = [
  {
    label: "Вопрос",
    icon: "?",
    title: "Клиент ищет решение",
    text: "«Как выбрать GEO-агентство для B2B?»",
    detail:
      "Начинаем с реального намерения покупателя. В небрендовом вопросе нет подсказки с названием компании.",
  },
  {
    label: "AI-поиск",
    icon: "✳",
    title: "Платформа формирует ответ",
    text: "Поисковый режим и условия фиксируются.",
    detail:
      "Сохраняем формулировку, платформу, язык, дату и доступные параметры. Разные режимы не считаем одним и тем же замером.",
  },
  {
    label: "Источники",
    icon: "↗",
    title: "Проверяем показанные ссылки",
    text: "Каждый источник доступен для проверки.",
    detail:
      "Отделяем присутствие ссылки в ответе от факта чтения страницы и достоверности её содержания.",
  },
  {
    label: "Бренд",
    icon: "◎",
    title: "Разделяем сигналы",
    text: "Упоминание · ссылка · рекомендация",
    detail:
      "Это разные показатели. Называем исходные количества и сохраняем ответ, из которого сделан вывод.",
  },
];
export function AnswerJourney() {
  const story = useStory(4, 4800);
  const touch = useRef(null);
  const current = steps[story.step];
  function end(e) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3)
      story.choose(story.step + (dx < 0 ? 1 : -1));
  }
  return (
    <section className="obs-section journey-section" ref={story.ref}>
      <div className="section-heading">
        <div>
          <span className="section-kicker">ОДИН ВОПРОС / ЧЕТЫРЕ ЭТАПА</span>
          <h2>
            Как вопрос покупателя
            <br />
            превращается в рекомендацию ИИ.
          </h2>
        </div>
        <p>
          Выберите этап и посмотрите, какие данные помогают ИИ понять предложение
          компании. На телефоне листайте карточку влево и вправо.
        </p>
      </div>
      <div
        className="answer-journey"
        onFocusCapture={() => story.setPlaying(false)}
        data-running={story.running}
      >
        <div
          className="journey-steps"
          aria-label="Этапы пути от вопроса к ответу"
        >
          {steps.map((s, i) => (
            <button
              key={s.label}
              aria-pressed={story.step === i}
              className={i < story.step ? "is-complete" : ""}
              onClick={() => story.choose(i)}
            >
              <span className="journey-icon" aria-hidden="true">
                {s.icon}
              </span>
              <span className="journey-step-name">
                <small>0{i + 1}</small>
                {s.label}
              </span>
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
        <div
          className="journey-detail"
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" || e.target.closest("button,a,input"))
              return;
            touch.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={end}
          onPointerCancel={() => (touch.current = null)}
          style={{ touchAction: "pan-y" }}
        >
          <div key={story.step} className="journey-detail-content">
            <span className="mini-label">
              ЭТАП 0{story.step + 1} / {steps.length}
            </span>
            <h3>{current.title}</h3>
            <blockquote>{current.text}</blockquote>
            <p>{current.detail}</p>
          </div>
          <div className="journey-controls">
            <button
              aria-label="Предыдущий этап"
              onClick={() => story.choose(story.step - 1)}
            >
              ←
            </button>
            <span>
              {story.step + 1} / {steps.length}
            </span>
            <button
              aria-label="Следующий этап"
              onClick={() => story.choose(story.step + 1)}
            >
              →
            </button>
            <button
              className="journey-play"
              aria-pressed={story.playing && story.enabled}
              disabled={!story.enabled}
              onClick={() => story.setPlaying((p) => !p)}
            >
              {story.playing && story.enabled
                ? "Ⅱ Пауза"
                : "▷ Смотреть цепочку"}
            </button>
          </div>
        </div>
      </div>
      <p className="journey-footnote">
        Иллюстрация методики. Автопросмотр не выполняет запросы к AI-системам.
      </p>
    </section>
  );
}

export function BeforeAfterCompare({ rows }) {
  const [position, setPosition] = useState(50);
  const pointer = useRef(null);
  const slider = useRef(null);
  const changed = rows.filter((r) => r.recovered);
  const update = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPosition(revealPercent(e.clientX, rect.left, rect.width));
  };
  const layer = (phase) => (
    <div className={`compare-layer compare-${phase}`} aria-hidden="true">
      <span className="compare-layer-title">
        {phase === "before"
          ? "ДО ИСПРАВЛЕНИЙ / 6 ОШИБОК"
          : "ПОСЛЕ ИСПРАВЛЕНИЙ / 6 ВОССТАНОВЛЕНИЙ"}
      </span>
      <div className="compare-cards">
        {changed.map((r) => (
          <div key={r.path}>
            <span>{r.path}</span>
            <strong>{r[phase]}</strong>
            <small>{phase === "before" ? "Не найден" : "Доступен"}</small>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="before-after-compare">
      <div className="compare-heading">
        <div>
          <span className="section-kicker">ПЕРЕДВИНЬТЕ РАЗДЕЛИТЕЛЬ</span>
          <h3>Одни адреса. Два состояния.</h3>
        </div>
        <span>Слева — после · справа — до</span>
      </div>
      <div
        className="compare-scene"
        style={{ "--reveal": `${position}%`, touchAction: "pan-y" }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          slider.current?.focus({ preventScroll: true });
          update(e);
        }}
        onPointerMove={(e) => {
          if (pointer.current === e.pointerId) update(e);
        }}
        onPointerUp={() => {
          pointer.current = null;
        }}
        onPointerCancel={() => {
          pointer.current = null;
        }}
      >
        {layer("before")}
        <div
          className="compare-after-mask"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          {layer("after")}
        </div>
        <div className="compare-divider" aria-hidden="true">
          <span>↔</span>
        </div>
      </div>
      <label className="compare-slider-label" htmlFor="audit-compare-range">
        Сравнить исходный и повторный замер
        <input
          ref={slider}
          id="audit-compare-range"
          type="range"
          min="0"
          max="100"
          step="1"
          value={position}
          onChange={(e) => setPosition(Number(e.target.value))}
          aria-valuetext={`${position}% области показывает результат после исправлений`}
        />
      </label>
      <div className="compare-buttons">
        <button onClick={() => setPosition(0)}>Показать до</button>
        <button onClick={() => setPosition(50)}>Сравнить</button>
        <button onClick={() => setPosition(100)}>Показать после</button>
      </div>
      <p className="small-muted">
        Показаны шесть исправленных адресов из выборки 17 URL. Промежуточных
        замеров нет: ползунок меняет только область просмотра.
      </p>
    </div>
  );
}

export function EvidenceConnections({
  text,
  sources,
  expanded,
  hasFull,
  onExpand,
  loading,
  error,
}) {
  const [active, setActive] = useState(() => Math.max(0, sources.findIndex(s => s.host === "Axiom AI")));
  const [open, setOpen] = useState(false);
  const source = sources[active];
  const parts = evidenceParts(text, sources);
  function choose(i) {
    setActive(i);
    setOpen(true);
  }
  return (
    <div className="evidence-connections">
      <div
        className="record-answer"
        tabIndex={0}
        aria-label={
          expanded
            ? "Подробности ответа"
            : "Пересказ ответа"
        }
      >
        <span className="mini-label">
          {expanded && hasFull
            ? "ПЕРЕСКАЗ И ИСТОЧНИКИ"
            : "КРАТКИЙ ПЕРЕСКАЗ"}
        </span>
        <p>
          {parts.map((part, i) =>
            part.sourceIndex === null ? (
              <span key={i}>{part.text}</span>
            ) : (
              <button
                key={i}
                className={`evidence-token ${active === part.sourceIndex || sources[active]?.host === sources[part.sourceIndex]?.host ? "is-linked" : ""}`}
                onClick={() => choose(part.sourceIndex)}
                onMouseEnter={() => setActive(part.sourceIndex)}
                onFocus={() => setActive(part.sourceIndex)}
                aria-label={`${part.text} — показать источник`}
              >
                {part.text}
                <span aria-hidden="true">↗</span>
              </button>
            ),
          )}
        </p>
      </div>
      {loading && (
        <p role="status" className="small-muted">
          Загружаем данные…
        </p>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <button
        className="text-button report-text-button"
        aria-expanded={expanded}
        onClick={onExpand}
      >
        {expanded ? "Свернуть подробности ↑" : "Показать подробности ↓"}
      </button>
      {source && (
        <div className="linked-evidence-detail">
          <div className="evidence-connector" aria-hidden="true">
            <i />
            <span />
            <i />
          </div>
          <div className="linked-source-content" key={active}>
            <span className="mini-label">
              СВЯЗАННЫЙ ИСТОЧНИК ИЗ ЭТОГО ОТВЕТА
            </span>
            <strong>{source.host}</strong>
            <p>Выберите источник в списке или в тексте. Одинаковая подпись обозначает один домен. Несколько ссылок на него в одном ответе учитываются на диаграмме один раз.</p>
          </div>
        </div>
      )}
      <details
        className="record-sources"
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
      >
        <summary>
          Источники этого ответа <span>{sources.length}</span>
        </summary>
        <ul>
          {sources.map((s, i) => (
            <li
              key={i}
              className={active === i ? "source-is-linked" : ""}
            >
              <button
                aria-pressed={active === i}
                onClick={() => choose(i)}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                {s.host}
              </button>
            </li>
          ))}
        </ul>
      </details>
      <p className="archive-disclaimer">
        Указаны источники, показанные в ответе. Наличие ссылки само по себе не подтверждает, что модель прочитала страницу.
      </p>
    </div>
  );
}
