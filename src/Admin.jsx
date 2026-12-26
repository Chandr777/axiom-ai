import ExpressAdmin from "./ExpressAdmin";
import { useEffect, useState } from "react";
import Navbar from "./Navbar";
import SiteFooter from "./SiteFooter";
const empty = { slug: "", title: "", body: "", status: "draft", sources: "" };
export default function Admin() {
  const [tab, setTab] = useState("leads");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [doc, setDoc] = useState(empty);
  const [history, setHistory] = useState([]);
  const [raw, setRaw] = useState("");
  async function api(path, method = "GET", body) {
    const r = await fetch("/api/admin/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const b = await r.json();
    if (!r.ok) throw Error(b.error || "Ошибка запроса");
    return b;
  }
  async function load(t = tab) {
    setError("");
    try {
      setData(await api(t));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load(tab);
  }, [tab]);
  async function save(e) {
    e.preventDefault();
    try {
      await api("content", "POST", doc);
      setNotice("Версия сохранена");
      setDoc(empty);
      load();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="site-shell">
      <Navbar />
      <main id="main-content" className="obs-section admin">
        <span className="section-kicker">
          AXIOM AI · ЗАЩИЩЁННЫЙ ДОСТУП
        </span>
        <h1 className="page-display">
          Рабочее
          <br />
          пространство.
        </h1>
        <p>
          Заявки, публикации и журнал наблюдений. Доступ к данным проверяется
          сервером.
        </p>
        <div className="admin-tabs">
          {[
            ["leads", "Заявки"],
            ["express", "Express"],
            ["content", "Публикации"],
            ["observations", "Наблюдения"],
            ["health", "Подключения"],
          ].map(([v, l]) => (
            <button
              className={tab === v ? "active" : ""}
              key={v}
              onClick={() => {
                setData(null);
                setTab(v);
                setNotice("");
              }}
            >
              {l}
            </button>
          ))}
        </div>
        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {tab === "express" && <ExpressAdmin />}
        {data && (
          <>
            {tab === "leads" && (
              <>
                <div className="admin-toolbar">
                  <strong>{data.items?.length || 0} последних заявок</strong>
                  <button
                    className="button button-secondary"
                    onClick={async () => {
                      try {
                        const r = await api("retry", "POST", {});
                        setNotice(`Доставка: ${r.delivered} успешно`);
                        load();
                      } catch (e) {
                        setError(e.message);
                      }
                    }}
                  >
                    Повторить доставку в Telegram
                  </button>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Номер / дата</th>
                        <th>Компания</th>
                        <th>Контакт</th>
                        <th>Telegram</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items?.map((l) => (
                        <tr key={l.id}>
                          <td>
                            {l.id}
                            <br />
                            {l.created_at}
                          </td>
                          <td>
                            {l.company}
                            <br />
                            {l.website}
                          </td>
                          <td>{l.contact}</td>
                          <td>
                            {l.delivery_status === "delivered"
                              ? "Доставлена"
                              : l.delivery_status === "pending"
                                ? "В очереди"
                                : "Требует повторной доставки"}
                            <br />
                            <button
                              onClick={async () => {
                                if (
                                  !window.confirm(
                                    "Удалить заявку из базы? Сообщение в Telegram нужно удалить отдельно.",
                                  )
                                )
                                  return;
                                try {
                                  await api("delete-lead", "POST", {
                                    id: l.id,
                                  });
                                  load();
                                } catch (e) {
                                  setError(e.message);
                                }
                              }}
                            >
                              Удалить из базы
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!data.items?.length && (
                  <p>Пока нет заявок. Здесь появятся сохранённые обращения.</p>
                )}
                <a className="text-button" href="/api/admin/backup" download>
                  Скачать резервную копию JSON ↓
                </a>
              </>
            )}
            {tab === "content" && (
              <div className="editor-layout">
                <form onSubmit={save} className="lead-form">
                  <h2>Редактор публикаций</h2>
                  <label>
                    Адрес материала
                    <input
                      required
                      pattern="[a-z0-9-]{3,80}"
                      value={doc.slug}
                      onChange={(e) => setDoc({ ...doc, slug: e.target.value })}
                      placeholder="new-research"
                    />
                  </label>
                  <label>
                    Заголовок
                    <input
                      required
                      maxLength={200}
                      value={doc.title}
                      onChange={(e) =>
                        setDoc({ ...doc, title: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Текст (абзацы через пустую строку)
                    <textarea
                      required
                      rows={10}
                      maxLength={40000}
                      value={doc.body}
                      onChange={(e) => setDoc({ ...doc, body: e.target.value })}
                    />
                  </label>
                  <label>
                    Источники: по одному HTTPS-адресу в строке
                    <textarea
                      rows={3}
                      value={doc.sources}
                      onChange={(e) =>
                        setDoc({ ...doc, sources: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Статус
                    <select
                      value={doc.status}
                      onChange={(e) =>
                        setDoc({ ...doc, status: e.target.value })
                      }
                    >
                      <option value="draft">Черновик</option>
                      <option value="published">Опубликован</option>
                    </select>
                  </label>
                  <button className="button button-primary">
                    Сохранить версию ↗
                  </button>
                </form>
                <div>
                  <h2>Материалы</h2>
                  {data.items?.map((p) => (
                    <article className="notice-panel" key={p.slug}>
                      <h3>{p.title}</h3>
                      <p>
                        {p.status === "published" ? "Опубликован" : "Черновик"}{" "}
                        · v{p.version}
                      </p>
                      <button onClick={() => setDoc(p)}>Редактировать</button>{" "}
                      <a
                        href={`/publications/${p.slug}${p.status === "draft" ? "?preview=1" : ""}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Предпросмотр ↗
                      </a>{" "}
                      <button
                        onClick={async () => {
                          try {
                            setHistory(
                              (await api(`history?slug=${p.slug}`)).items,
                            );
                          } catch (e) {
                            setError(e.message);
                          }
                        }}
                      >
                        История
                      </button>
                    </article>
                  ))}
                  {history.map((h) => (
                    <p key={h.id}>
                      Версия {h.version} · {h.created_at}{" "}
                      <button
                        onClick={() =>
                          setDoc({
                            ...h,
                            version: data.items.find((p) => p.slug === h.slug)
                              ?.version,
                          })
                        }
                      >
                        Восстановить в редактор
                      </button>
                    </p>
                  ))}
                  {!data.items?.length && (
                    <p>
                      Создайте первый материал. Черновики не видны посетителям.
                    </p>
                  )}
                </div>
              </div>
            )}
            {tab === "observations" && (
              <>
                <h2>Импорт реальных наблюдений</h2>
                <p>
                  Загрузите JSON-массив. Обязательные поля: query, platform,
                  answer, status (answered/error), type (branded/unbranded),
                  observedAt; опционально sources (HTTPS-адреса), mentioned,
                  cited, recommended. Канал interface или api указывается
                  отдельно.
                </p>
                <form
                  className="lead-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      const b = JSON.parse(raw);
                      await api("observations", "POST", { items: b });
                      setNotice("Наблюдения сохранены");
                      setRaw("");
                      load();
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  <label>
                    Данные наблюдений
                    <textarea
                      required
                      rows={7}
                      value={raw}
                      onChange={(e) => setRaw(e.target.value)}
                      placeholder='[{"query":"…","platform":"ChatGPT Search","answer":"…","status":"answered","type":"unbranded","observedAt":"2026-11-15T12:00:00Z","channel":"interface"}]'
                    />
                  </label>
                  <button className="button button-primary">
                    Импортировать
                  </button>
                </form>
                <h2>Метрики по сопоставимым группам</h2>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Платформа / канал / тип</th>
                        <th>Валидных ответов</th>
                        <th>Упоминания</th>
                        <th>Ссылки</th>
                        <th>Рекомендации</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.groups?.map((g) => (
                        <tr key={g.key}>
                          <td>{g.key}</td>
                          <td>{g.valid}</td>
                          <td>
                            {g.mentions} / {g.valid}
                          </td>
                          <td>
                            {g.citations} / {g.valid}
                          </td>
                          <td>
                            {g.type === "branded"
                              ? "Не рассчитывается"
                              : `${g.recommendations} / ${g.valid}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>
                  Ошибки доступа исключены из знаменателей. Автоматический сбор
                  ответов ещё не подключён: импорт сохраняет фактически
                  выполненные наблюдения.
                </p>
                {data.items?.map((o) => (
                  <details key={o.id} className="faq-item">
                    <summary>
                      {o.platform} · {o.query}
                    </summary>
                    <p>{o.answer || "Ответ отсутствует: " + o.status}</p>
                    <small>
                      {o.observedAt} · {o.channel}
                    </small>
                  </details>
                ))}
              </>
            )}
            {tab === "health" && (
              <div className="notice-panel">
                <h2>Состояние системы</h2>
                <p>Хранение: {data.storage}</p>
                <p>Доставка: {data.telegram}</p>
                <p>Доступ администратора: {data.admin}</p>
                <p>
                  Сбор AI-ответов: только импорт, автоматические провайдеры не
                  настроены.
                </p>
                <p>Внешние рекламные трекеры: отсутствуют.</p>
                <p>
                  Экспорт содержит персональные данные. Храните его в защищённом
                  месте.
                </p>
                <a href="/api/admin/backup" download>
                  Резервная копия ↓
                </a>
                <p><a href="/api/admin/pilot-original" download>Исследование Axiom AI · оригиналы ответов и ссылок (JSON) ↓</a></p>
                <h3>Восстановить данные</h3>
                <p>
                  Восстановление добавляет отсутствующие записи по их
                  идентификаторам. Существующие данные не удаляются.
                </p>
                <input
                  type="file"
                  accept="application/json"
                  aria-label="Файл резервной копии"
                  onChange={async (e) => {
                    try {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const backup = JSON.parse(await file.text());
                      await api("restore", "POST", backup);
                      setNotice("Резервная копия восстановлена");
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                />
              </div>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
