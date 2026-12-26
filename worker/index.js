import publicPolicy from "../private/public-policy.json" with { type: "json" };
import sourceLabels from "../private/source-labels.json" with { type: "json" };
import { dzenArticles } from "../src/content/dzenArticles.js";
const blockedName = new RegExp(
  publicPolicy.names.replace(/^\\b/, "(?<![\\p{L}\\p{N}])").replace(/\\b$/, "(?![\\p{L}\\p{N}])").replaceAll("\\w*", "[а-яё]*"), "iu"
);
const outsideSources = Object.keys(sourceLabels).filter(h => !publicPolicy.allowed.includes(h));
function canPublish(article, sources) {
  const text = [article.slug, article.title, article.body, ...sources].join(" ").normalize("NFKC").toLowerCase();
  if (blockedName.test(text) || outsideSources.some(h => text.includes(h))) return false;
  const addresses = [...sources, ...(text.match(/https?:\/\/[^\s<>"']+/gi) || [])];
  return addresses.every(address => {
    try {return publicPolicy.allowed.includes(new URL(address).hostname)}
    catch {return false}
  });
}
import pilotArchive from "../private/geo-ai-pilot-v1-chatgpt.json" with { type: "json" };
import {siteAuditApi} from './site-audit-api.js';
import {expressMcp} from "./express-mcp.js";
import {runAutomation} from "./express-automation.js";
import { expressApi, serveExpressReport } from "./express.js";
import assets from "./assets.js";
import {
  validateLead,
  validateObservation,
  summarize,
  escapeHtml as esc,
} from "./logic.js";
const canonicalOrigin = "https://www.axiom-ai.su";
const publicationsIndexLastmod = "2026-12-20";
const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json;charset=utf-8",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
const now = () => new Date().toISOString();
function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; upgrade-insecure-requests",
  );
  return new Response(response.body, { status: response.status, headers });
}
function adminRole(request, env) {
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!id) return null;
  if (
    env.ADMIN_EMAILS?.split(",")
      .map((x) => x.trim().toLowerCase())
      .includes(email?.toLowerCase())
  )
    return "admin";
  if (
    env.EDITOR_EMAILS?.split(",")
      .map((x) => x.trim().toLowerCase())
      .includes(email?.toLowerCase())
  )
    return "editor";
  return null;
}
async function body(request, max = 20000) {
  const reader = request.body?.getReader();
  if (!reader) throw Error("Пустой запрос.");
  let size = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new RangeError("Запрос слишком большой.");
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let n = 0;
  for (const c of chunks) {
    all.set(c, n);
    n += c.length;
  }
  return JSON.parse(new TextDecoder().decode(all));
}
async function audit(db, actor, action, subject) {
  await db
    .prepare("INSERT INTO audit_log VALUES (?,?,?,?,?)")
    .bind(crypto.randomUUID(), actor, action, subject, now())
    .run();
}
async function limited(db, key, limit = 8) {
  const window = Math.floor(Date.now() / 3600000);
  const k = key + ":" + window;
  const r = await db
    .prepare(
      "INSERT INTO rate_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count",
    )
    .bind(k, Date.now() + 3600000)
    .first();
  return r.count > limit;
}
export async function flush(db, fetcher = fetch, config = {}) {
  await db
    .prepare(
      "UPDATE leads SET delivery_status='failed' WHERE delivery_status='sending' AND next_attempt_at < ?",
    )
    .bind(now())
    .run();
  const items = (
    await db
      .prepare(
        "SELECT * FROM leads WHERE delivery_status IN ('pending','failed') AND next_attempt_at <= ? AND attempts < 8 ORDER BY created_at LIMIT 10",
      )
      .bind(now())
      .all()
  ).results;
  let delivered = 0;
  for (const l of items) {
    const lock = await db
      .prepare(
        "UPDATE leads SET delivery_status='sending', attempts=attempts+1, next_attempt_at=? WHERE id=? AND delivery_status IN ('pending','failed')",
      )
      .bind(new Date(Date.now() + 120000).toISOString(), l.id)
      .run();
    if (!lock.meta.changes) continue;
    try {
      const express = await db.prepare("SELECT id FROM express_reports WHERE lead_id=?").bind(l.id).first();
      const direct = config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHAT_ID;
      const endpoint = direct
        ? `https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/sendMessage`
        : "https://axiom-ai-psi-five.vercel.app/api/telegram";
      const payload = direct
        ? {
            chat_id: config.TELEGRAM_CHAT_ID,
            text: [
              "Новая заявка Axiom AI",
              `Номер: ${l.id}`,
              `Компания: ${l.company}`,
              `Сайт: ${l.website}`,
              `Email: ${l.contact}`,
              `Согласие: ${l.consent_at}`,
              ...(express ? [`Express: ${express.id}`, "Рабочее пространство: https://www.axiom-ai.su/admin"] : []),
            ].join("\n"),
            disable_web_page_preview: true,
          }
        : {
            company: `${l.company.slice(0, 75)} [${l.id}]${express ? ` Express ${express.id}` : ""}`,
            website: l.website,
            contact: l.contact,
            personalDataConsent: true,
            websiteConfirm: "",
          };
      const r = await fetcher(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      const b = await r.json();
      if (!r.ok || b.ok !== true) throw Error("delivery_failed");
      await db
        .prepare(
          "UPDATE leads SET delivery_status='delivered',delivered_at=? WHERE id=?",
        )
        .bind(now(), l.id)
        .run();
      delivered++;
    } catch {
      await db
        .prepare(
          "UPDATE leads SET delivery_status='failed',next_attempt_at=? WHERE id=?",
        )
        .bind(
          new Date(
            Date.now() + Math.min(86400000, 60000 * 2 ** l.attempts),
          ).toISOString(),
          l.id,
        )
        .run();
    }
  }
  return delivered;
}
async function api(request, env, ctx, url) {
  const db = env.DB;
  if (!db)
    return json(
      { error: "Хранилище ещё не подключено. Напишите на info@axiom-ai.su." },
      503,
    );
  const p = url.pathname;
  let role;
  if (p.startsWith("/api/admin/")) {
    role = adminRole(request, env);
    if (!role)
      return json(
        {
          error:
            "Доступ закрыт. Нужны вход в ChatGPT и роль администратора или редактора. Список разрешённых email настраивается владельцем.",
        },
        403,
      );
    if (
      role !== "admin" &&
      !["/api/admin/content", "/api/admin/history"].includes(p)
    )
      return json({ error: "Требуется роль администратора." }, 403);
  }
  if (request.method === "POST") {
    const origin = request.headers.get("origin");
    if (origin && ![url.origin, "https://www.axiom-ai.su", "https://axiom-ai.su"].includes(origin))
      return json({ error: "Недопустимый источник запроса." }, 403);
    if (!request.headers.get("content-type")?.includes("application/json"))
      return json({ error: "Ожидается JSON." }, 415);
  }
  if(p==='/api/audit'||p.startsWith('/api/audit/')){const result=await siteAuditApi(request,env,ctx,url,{json,body,limited,validateLead,flush,audit});if(result)return result;}
  if (p.startsWith("/api/express/") || p.startsWith("/api/admin/express")) {
    const result = await expressApi(request, env, ctx, url, role, { json, body, limited, validateLead, flush, audit });
    if (result) return result;
  }
  if (p === "/api/leads" && request.method === "POST") {
    const b = await body(request);
    if (b.websiteConfirm) return json({ ok: true, id: "ignored" });
    let v;
    try {
      v = validateLead(b);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
    const key = request.headers.get("Idempotency-Key");
    if (!key || !/^[a-zA-Z0-9-]{20,80}$/.test(key))
      return json({ error: "Обновите форму и повторите отправку." }, 400);
    const existing = await db
      .prepare("SELECT id FROM leads WHERE idempotency_key=?")
      .bind(key)
      .first();
    if (existing) return json({ ok: true, id: existing.id });
    const hashed = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(
            request.headers.get("cf-connecting-ip") || "unknown",
          ),
        ),
      ),
    )
      .slice(0, 12)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    if (await limited(db, "leads:" + hashed))
      return json({ error: "Слишком много заявок. Попробуйте позже." }, 429);
    const id = "AX-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    const t = now();
    await db
      .prepare(
        "INSERT INTO leads (id,idempotency_key,company,website,contact,consent_at,created_at,next_attempt_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(idempotency_key) DO NOTHING",
      )
      .bind(id, key, v.company, v.website, v.contact, t, t, t)
      .run();
    const saved = await db
      .prepare("SELECT id FROM leads WHERE idempotency_key=?")
      .bind(key)
      .first();
    ctx.waitUntil(flush(db, fetch, env));
    return json({ ok: true, id: saved.id }, 201);
  }
  if (p === "/api/events" && request.method === "POST") {
    const b = await body(request, 3000);
    if (
      ![
        "demo_open",
        "report_sample_view",
        "pricing_view",
        "lead_start",
        "lead_success",
        "lead_error",
      ].includes(b.event)
    )
      return json({ error: "Неизвестное событие" }, 400);
    if (
      await limited(
        db,
        "events:" + new Date().toISOString().slice(0, 10),
        10000,
      )
    )
      return json({ ok: true });
    const props = {};
    for (const k of ["platform", "plan", "view"])
      if (typeof b.properties?.[k] === "string")
        props[k] = b.properties[k].slice(0, 50);
    await db
      .prepare("INSERT INTO events VALUES (?,?,?,?)")
      .bind(crypto.randomUUID(), b.event, JSON.stringify(props), now())
      .run();
    return json({ ok: true });
  }
  if (p === "/api/admin/leads" && request.method === "GET")
    return json({
      items: (
        await db
          .prepare(
            "SELECT id,company,website,contact,created_at,delivery_status,attempts FROM leads ORDER BY created_at DESC LIMIT 100",
          )
          .all()
      ).results,
    });
  if (p === "/api/admin/delete-lead" && request.method === "POST") {
    const b = await body(request);
    if (typeof b.id !== "string" || !/^AX-[A-F0-9]{8}$/.test(b.id))
      return json({ error: "Некорректный номер." }, 400);
    await db.batch([db.prepare("DELETE FROM express_jobs WHERE report_id IN (SELECT id FROM express_reports WHERE lead_id=?)").bind(b.id),db.prepare("DELETE FROM express_reports WHERE lead_id=?").bind(b.id), db.prepare("DELETE FROM leads WHERE id=?").bind(b.id)]);
    await audit(
      db,
      request.headers.get("oai-authenticated-user-id"),
      "lead_delete",
      b.id,
    );
    return json({ ok: true });
  }
  if (p === "/api/admin/retry" && request.method === "POST") {
    await db
      .prepare(
        "UPDATE leads SET delivery_status='failed', next_attempt_at=? WHERE delivery_status='sending' AND next_attempt_at<?",
      )
      .bind(now(), now())
      .run();
    await db
      .prepare(
        "UPDATE leads SET attempts=0,next_attempt_at=? WHERE delivery_status IN ('pending','failed')",
      )
      .bind(now())
      .run();
    const delivered = await flush(db, fetch, env);
    await audit(
      db,
      request.headers.get("oai-authenticated-user-id"),
      "delivery_retry",
      "leads",
    );
    return json({ delivered });
  }
  if (p === "/api/admin/content" && request.method === "GET")
    return json({
      items: (
        await db
          .prepare("SELECT * FROM content ORDER BY updated_at DESC LIMIT 100")
          .all()
      ).results,
    });
  if (p === "/api/admin/content" && request.method === "POST") {
    const b = await body(request, 50000);
    if (
      !/^[a-z0-9-]{3,80}$/.test(b.slug) ||
      typeof b.title !== "string" ||
      !b.title.trim() ||
      b.title.length > 200 ||
      typeof b.body !== "string" ||
      !b.body.trim() ||
      b.body.length > 40000 ||
      !["draft", "published"].includes(b.status) ||
      typeof b.sources !== "string" ||
      b.sources.length > 5000
    )
      return json(
        { error: "Проверьте адрес, заголовок, текст и статус." },
        400,
      );
    const sources = b.sources.split("\n").filter(Boolean);
    if (
      sources.some((s) => {
        try {
          return new URL(s).protocol !== "https:";
        } catch {
          return true;
        }
      })
    )
      return json({ error: "Источники должны быть HTTPS-адресами." }, 400);
    if (b.status === "published" && !canPublish(b, sources))
      return json({error:"В публикации найдено стороннее название или ссылка вне разрешённого списка. Замените их условным обозначением или сохраните черновик."},400);
    const old = await db
      .prepare("SELECT * FROM content WHERE slug=?")
      .bind(b.slug)
      .first();
    if (old && Number(b.version) !== old.version)
      return json(
        {
          error:
            "Материал изменён в другой сессии. Обновите список и откройте актуальную версию.",
        },
        409,
      );
    const version = (old?.version || 0) + 1;
    const t = now();
    const actor = request.headers.get("oai-authenticated-user-id");
    await db.batch(
      [
        db
          .prepare(
            "INSERT INTO content VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,body=excluded.body,sources=excluded.sources,status=excluded.status,version=excluded.version,updated_at=excluded.updated_at",
          )
          .bind(
            b.slug,
            b.title.trim(),
            b.body.trim(),
            b.sources,
            b.status,
            version,
            old?.created_at || t,
            t,
          ),
        db
          .prepare("INSERT INTO revisions VALUES (?,?,?,?,?,?,?,?,?)")
          .bind(
            crypto.randomUUID(),
            b.slug,
            b.title.trim(),
            b.body.trim(),
            b.sources,
            b.status,
            version,
            t,
            actor,
          ),
      ].map((s) => s),
    );
    await audit(db, actor, "content_save", b.slug);
    return json({ ok: true, version });
  }
  if (p === "/api/admin/history" && request.method === "GET")
    return json({
      items: (
        await db
          .prepare(
            "SELECT * FROM revisions WHERE slug=? ORDER BY version DESC LIMIT 50",
          )
          .bind(url.searchParams.get("slug") || "")
          .all()
      ).results,
    });
  if (p === "/api/admin/observations" && request.method === "POST") {
    const b = await body(request, 1000000);
    if (!Array.isArray(b.items) || b.items.length > 200)
      return json({ error: "Ожидается массив до 200 наблюдений." }, 400);
    let items;
    try {
      items = b.items.map(validateObservation);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
    if (items.length)
      await db.batch(
        items.map((o) =>
          db
            .prepare("INSERT INTO observations VALUES (?,?,?)")
            .bind(crypto.randomUUID(), JSON.stringify(o), now()),
        ),
      );
    await audit(
      db,
      request.headers.get("oai-authenticated-user-id"),
      "observations_import",
      String(items.length),
    );
    return json({ ok: true, count: items.length });
  }
  if (p === "/api/admin/observations" && request.method === "GET") {
    const items = (
      await db
        .prepare(
          "SELECT * FROM observations ORDER BY created_at DESC LIMIT 1000",
        )
        .all()
    ).results.map((r) => ({ ...JSON.parse(r.payload), id: r.id }));
    return json({ items, groups: summarize(items) });
  }
  if (p === "/api/admin/health" && request.method === "GET")
    return json({
      storage: "Cloudflare D1 — подключено",
      telegram:
        "Через существующий сервер axiom-ai.su; статус доставки виден у каждой заявки",
      admin: role,
      monitoring: "import-only",
    });
  if (p === "/api/admin/pilot-original" && role === "admin" && request.method === "GET") {
    return json(pilotArchive, 200, {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, noarchive",
      "Content-Disposition": 'attachment; filename="pilot-original.json"',
    });
  }
  if (p === "/api/admin/backup" && request.method === "GET") {
    const names = [
      "leads",
      "content",
      "revisions",
      "observations",
      "audit_log",
      "express_reports",
      "express_jobs",
      "express_daily_usage",
    ];
    const rows = await Promise.all(
      names.map((n) => db.prepare(`SELECT * FROM ${n} LIMIT 10000`).all()),
    );
    await audit(
      db,
      request.headers.get("oai-authenticated-user-id"),
      "backup_export",
      "all",
    );
    return json(
      {
        version: 1,
        created_at: now(),
        tables: Object.fromEntries(names.map((n, i) => [n, rows[i].results])),
      },
      200,
      {
        "Content-Disposition": `attachment; filename="axiom-backup-${now().slice(0, 10)}.json"`,
      },
    );
  }
  if (p === "/api/admin/restore" && request.method === "POST") {
    const b = await body(request, 5000000);
    if (b.version !== 1 || !b.tables || typeof b.tables !== "object")
      return json({ error: "Неверный формат копии." }, 400);
    const columns = {
      leads: [
        "id",
        "idempotency_key",
        "company",
        "website",
        "contact",
        "consent_at",
        "created_at",
        "delivery_status",
        "attempts",
        "next_attempt_at",
        "delivered_at",
      ],
      content: [
        "slug",
        "title",
        "body",
        "sources",
        "status",
        "version",
        "created_at",
        "updated_at",
      ],
      revisions: [
        "id",
        "slug",
        "title",
        "body",
        "sources",
        "status",
        "version",
        "created_at",
        "actor",
      ],
      express_reports: ["id","lead_id","token","brief","questions","observations","review","status","version","created_at","updated_at","published_at"],
      express_jobs: ["id","report_id","kind","platform","question_id","state","attempts","next_at","lease_token","lease_until","result","error","created_at","updated_at"],
      express_daily_usage: ["day","calls"],
      observations: ["id", "payload", "created_at"],
      audit_log: ["id", "actor", "action", "subject", "created_at"],
    };
    const stmts = [];
    for (const [name, cols] of Object.entries(columns)) {
      const rows = b.tables[name] || [];
      if (!Array.isArray(rows) || rows.length > 5000)
        return json({ error: "Слишком много записей." }, 400);
      for (const row of rows)
        stmts.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO ${name} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`,
            )
            .bind(...cols.map((c) => row[c] ?? null)),
        );
    }
    for (let i = 0; i < stmts.length; i += 50)
      await db.batch(stmts.slice(i, i + 50));
    await audit(
      db,
      request.headers.get("oai-authenticated-user-id"),
      "backup_restore",
      String(stmts.length),
    );
    return json({ ok: true, count: stmts.length });
  }
  return json({ error: "Маршрут не найден." }, 404);
}
async function publicationIndex(env) {
  if (!env.DB) return new Response("Хранилище недоступно", { status: 503 });
  const items = (
    await env.DB.prepare(
      "SELECT slug,title,updated_at FROM content WHERE status='published' ORDER BY updated_at DESC LIMIT 200",
    ).all()
  ).results;
  const latestItemDate = Date.parse(items[0]?.updated_at ?? "");
  const indexDate = Number.isFinite(latestItemDate)
    ? new Date(Math.max(latestItemDate, Date.parse(publicationsIndexLastmod))).toISOString()
    : publicationsIndexLastmod;
  const title = "Публикации — Axiom AI";
  const description = "Публикации Axiom AI о GEO и AEO: технические проверки, измерение AI-видимости, исходные данные и практические методы оценки ответов.";
  const canonical = `${canonicalOrigin}/publications`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${canonical}#webpage`,
    url: canonical,
    name: "Публикации редакции",
    description,
    inLanguage: "ru",
    dateModified: indexDate,
    isPartOf: { "@id": `${canonicalOrigin}/#website` },
    about: { "@id": `${canonicalOrigin}/#organization` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "CreativeWork",
          headline: item.title,
          url: `${canonical}/${item.slug}`,
          dateModified: item.updated_at,
        },
      })).concat(dzenArticles.map((article, index) => ({
        "@type": "ListItem",
        position: items.length + index + 1,
        item: { "@type": "WebPage", name: article.title, url: article.url },
      }))),
    },
  };
  const jsonLd = JSON.stringify(schema).replace(/</g, "\\u003c");
  return new Response(
    `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}"><meta name="robots" content="index,follow"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${canonical}"><meta property="og:site_name" content="Axiom AI"><meta property="og:locale" content="ru_RU"><meta property="og:image" content="${canonicalOrigin}/og-image.png"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${canonicalOrigin}/og-image.png"><meta name="yandex-verification" content="cb3b269a30b1fab2"><script type="application/ld+json">${jsonLd}</script><style>body{margin:40px auto;padding:25px;max-width:900px;background:#fafbf9;color:#19343b;font:16px/1.8 Arial}h1{font-weight:400;font-size:48px}a{color:#174f68}article{padding:20px 0;border-bottom:1px solid #d7e3de}</style></head><body><a href="/">AXIOM AI</a><h1>Публикации редакции</h1><main><p>Раздел объединяет материалы редакции Axiom AI о доступности сайта для поисковых систем и измерении видимости бренда в ответах ИИ. Здесь можно выбрать исходную методику, посмотреть опубликованные наблюдения и перейти к материалам исследования. Новые редакционные материалы появляются в списке после публикации; подготовленные черновики посетителям не показываются.</p><section><h2>С чего начать изучение GEO и AEO?</h2><p>Если нужно проверить, могут ли системы прочитать страницы, начните со <a href="/blog/ai-search-technical-checklist">статьи о технической доступности</a>. В ней рассматриваются HTTP-ответы, исходный HTML, правила обхода, canonical и sitemap. Проверка полезна перед изменением контента: доступный адрес и прочитанный текст являются отдельными условиями, которые стоит подтвердить.</p><p>Для оценки упоминаний и ссылок используйте <a href="/blog/measure-ai-citations">протокол измерения цитирований</a>. Он объясняет выбор вопросов, сохранение полных ответов и раздельный подсчёт показателей. До начала сравнения важно определить бренд, домен, платформы и режим поиска, чтобы не смешивать разные условия.</p></section><section><h2>Какие результаты можно проверить?</h2><p><a href="/research/ai-visibility-pilot">Пилотное исследование AI-видимости</a> содержит фиксированные вопросы, пересказы ответов ChatGPT Search, ссылки на источники и ограничения выборки. Брендовые вопросы рассматриваются отдельно от общих коммерческих запросов. Ошибки доступа к другим системам не засчитываются как ответы без упоминания компании.</p><p><a href="/cases/axiom-technical-audit">Технический кейс собственного сайта</a> показывает повторную проверку одного набора адресов до и после исправлений. Исходные файлы позволяют сопоставить HTTP-статусы. Этот результат подтверждает доступность выбранных страниц; выводы о трафике или позициях требуют самостоятельных измерений.</p></section><section><h2>Как применять материалы?</h2><p>Выберите задачу, сохраните исходное состояние и составьте список проверяемых страниц или вопросов. После изменений повторите наблюдения, укажите даты и сопоставьте одинаковые условия. Определения показателей доступны в <a href="/glossary">глоссарии</a>, последовательность работ — в <a href="/methodology">методологии</a>. Вопросы по источникам и предложения исправлений можно отправить на <a href="mailto:info@axiom-ai.su">info@axiom-ai.su</a>, указав материал и проверяемое наблюдение.</p></section><h2>Новые материалы редакции</h2>${items.length ? items.map((p) => `<article><h2><a href="/publications/${esc(p.slug)}">${esc(p.title)}</a></h2><p>Обновлено: ${esc(p.updated_at)}</p></article>`).join("") : '<p>Новых публикаций пока нет. Изучите <a href="/blog">исследования и статьи</a>.</p>'}<section id="dzen"><h2>Материалы на Дзене</h2><p>Подборка опубликованных материалов со ссылками на axiom-ai.su. Ссылки ведут на оригиналы в Дзене.</p><ol>${dzenArticles.map((item, index) => `<li><a href="${esc(item.url)}" rel="noopener">${esc(item.title || `Статья ${index + 1} в Дзене`)}</a></li>`).join("")}</ol></section><p><a href="/blog">Архив исследований</a></p></main></body></html>`,
    {
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
async function publication(request, env, url) {
  const slug = /^\/publications\/([a-z0-9-]+)$/.exec(url.pathname)?.[1];
  if (!slug) return new Response("Страница не найдена", { status: 404 });
  if (!env.DB) return new Response("Хранилище не подключено", { status: 503 });
  const page = await env.DB.prepare("SELECT * FROM content WHERE slug=?")
    .bind(slug)
    .first();
  const preview =
    url.searchParams.get("preview") === "1" && adminRole(request, env);
  if (!page || (page.status !== "published" && !preview))
    return new Response("Страница не найдена", { status: 404 });
  const links = page.sources
    .split("\n")
    .filter(Boolean)
    .map(
      (s) =>
        `<li><a href="${esc(s)}" rel="noopener noreferrer">${esc(s)}</a></li>`,
    )
    .join("");
  const canonical = `${canonicalOrigin}/publications/${esc(slug)}`;
  const pageTitle = `${page.title} — Axiom AI`;
  const description = page.body.slice(0, 160);
  const created = Date.parse(page.created_at);
  const modified = Date.parse(page.updated_at);
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${canonical}#article`,
    headline: page.title,
    description,
    mainEntityOfPage: canonical,
    ...(Number.isFinite(created) ? { datePublished: new Date(created).toISOString() } : {}),
    ...(Number.isFinite(modified) ? { dateModified: new Date(modified).toISOString() } : {}),
    inLanguage: "ru",
    author: { "@type": "Organization", "@id": `${canonicalOrigin}/#organization`, name: "Редакция Axiom AI" },
    publisher: { "@id": `${canonicalOrigin}/#organization` },
    image: `${canonicalOrigin}/og-image.png`,
  };
  const jsonLd = JSON.stringify(schema).replace(/</g, "\\u003c");
  return new Response(
    `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(pageTitle)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${preview ? "noindex,nofollow" : "index,follow"}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="article"><meta property="og:title" content="${esc(pageTitle)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><meta property="og:site_name" content="Axiom AI"><meta property="og:locale" content="ru_RU"><meta property="og:image" content="${canonicalOrigin}/og-image.png"><meta property="article:modified_time" content="${esc(page.updated_at)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(pageTitle)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${canonicalOrigin}/og-image.png"><script type="application/ld+json">${jsonLd}</script><style>body{margin:0;background:#fafbf9;color:#19343b;font:17px/1.9 Arial,sans-serif}header,main,footer{max-width:850px;margin:auto;padding:25px}header{border-bottom:1px solid #d9e2dd}a{color:#174f68}h1{font-weight:400;font-size:clamp(34px,6vw,58px);line-height:1.15;letter-spacing:-1.6px}p{white-space:pre-wrap;overflow-wrap:anywhere}small{color:#546e70}footer{border-top:1px solid #dae4de;font-size:13px}a:focus-visible{outline:3px solid #397c99;outline-offset:4px}</style></head><body><header><a href="/">AXIOM AI</a> / <a href="/blog">Исследования</a></header><main>${preview ? "<p>ПРЕДПРОСМОТР ЧЕРНОВИКА</p>" : ""}<h1>${esc(page.title)}</h1><small>Редакция Axiom AI · версия ${page.version} · обновлено ${esc(page.updated_at)}</small>${page.body
      .split("\n\n")
      .map((p) => `<p>${esc(p)}</p>`)
      .join(
        "",
      )}${links ? `<h2>Источники</h2><ul>${links}</ul>` : ""}<a href="/#audit">Обсудить ваш проект ↗</a></main><footer>© 2026 Axiom AI · <a href="/privacy">Конфиденциальность</a> · <a href="mailto:info@axiom-ai.su">info@axiom-ai.su</a></footer></body></html>`,
    {
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
const mime = (p) =>
  p.endsWith(".webp") ? "image/webp" : p.endsWith(".pdf")
    ? "application/pdf"
    : p.endsWith(".html")
      ? "text/html;charset=utf-8"
      : p.endsWith(".js")
        ? "application/javascript"
        : p.endsWith(".css")
          ? "text/css"
          : p.endsWith(".svg")
            ? "image/svg+xml"
            : p.endsWith(".ttf")
              ? "font/ttf"
            : p.endsWith(".png")
              ? "image/png"
              : p.endsWith(".ico")
                ? "image/x-icon"
                : p.endsWith(".json")
                  ? "application/json"
                  : p.endsWith(".xml")
                    ? "application/xml"
                    : p.endsWith(".zip")
                      ? "application/zip"
                      : p.endsWith(".csv")
                        ? "text/csv;charset=utf-8"
                        : "text/plain;charset=utf-8";
function publicPageRedirect(url, resourcePath) {
  if (resourcePath === "/audit") {
    url.pathname = "/";
    url.hash = "audit";
  } else if (resourcePath === "/knowledge" || resourcePath.startsWith("/knowledge/")) {
    url.pathname = "/faq";
  } else if (resourcePath === "/report/technical-view.html") {
    url.pathname = "/report";
    url.searchParams.set("view", "technical");
  } else if (resourcePath.endsWith("/index.html") && assets[resourcePath]) {
    url.pathname = resourcePath.slice(0, -"/index.html".length) || "/";
  } else if (url.pathname.endsWith("/") && resourcePath !== "/" && (
    assets[`${resourcePath}/index.html`] ||
    /^\/publications(?:\/[a-z0-9-]+)?$/.test(resourcePath)
  )) {
    url.pathname = resourcePath;
  } else {
    return;
  }

  return new Response(null, {
    status: 308,
    headers: { Location: url.pathname + url.search + url.hash, "Cache-Control": "public,max-age=300" },
  });
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === "axiom-ai.su") {
      url.hostname = "www.axiom-ai.su";
      return withSecurityHeaders(new Response(null, {
        status: 308,
        headers: { Location: url.href, "Cache-Control": "public,max-age=300" },
      }));
    }
    let response;
    try {
      const resourcePath =
        decodeURIComponent(url.pathname).replace(/\/+$/, "") || "/";
      if (resourcePath === "/research/geo-ai-pilot-v1-chatgpt.json")
        return withSecurityHeaders(new Response(null, {status:410, headers:{"X-Robots-Tag":"noindex"}}));
      const adminPage = ["/admin", "/admin/index.html"].includes(resourcePath);
      const ownerResource = [
        "/handover",
        "/handover/index.html",
        "/downloads/axiom-observatory-source.zip",
      ].includes(resourcePath);
      if (adminPage || ownerResource) {
        const role = adminRole(request, env);
        if (!role || (ownerResource && role !== "admin")) {
          if (!request.headers.get("oai-authenticated-user-id"))
            return withSecurityHeaders(new Response(null, {
              status: 302,
              headers: {
                Location:
                  "/signin-with-chatgpt?return_to=" +
                  encodeURIComponent(resourcePath),
                "Cache-Control": "no-store",
                "X-Robots-Tag": "noindex",
              },
            }));
          return withSecurityHeaders(json(
            {
              error:
                "Этот раздел доступен только владельцу или уполномоченному редактору.",
            },
            403,
          ));
        }
      }
      if (!adminPage && !ownerResource && ["GET", "HEAD"].includes(request.method)) {
        const redirect = publicPageRedirect(url, resourcePath);
        if (redirect) return withSecurityHeaders(redirect);
      }
      if (url.pathname === "/mcp")
        response = await expressMcp(request, env, adminRole(request,env));
      else if (url.pathname.startsWith("/api/"))
        response = await api(request, env, ctx, url);
      else if (url.pathname.startsWith("/express/r/"))
        response = await serveExpressReport(request, env, url, adminRole(request, env));
      else if (url.pathname === "/publications")
        response = await publicationIndex(env);
      else if (url.pathname.startsWith("/publications/"))
        response = await publication(request, env, url);
      else {
        if (env.DB) { ctx.waitUntil(flush(env.DB, fetch, env)); }
        if (!["GET", "HEAD"].includes(request.method))
          return withSecurityHeaders(new Response("Method not allowed", { status: 405 }));
        let p = decodeURIComponent(url.pathname);
        if (!p.includes(".") && !p.endsWith("/")) p += "/";
        if (p.endsWith("/")) p += "index.html";
        if (
          url.pathname === "/report" &&
          url.searchParams.get("view") === "technical"
        )
          p = "/report/technical-view.html";
        const encoded = assets[p] || assets["/404.html"];
        const bytes = Uint8Array.from(atob(encoded || ""), (c) =>
          c.charCodeAt(0),
        );
        let payload = bytes;
        if (p === "/sitemap.xml" && env.DB) {
          const published = (
            await env.DB.prepare(
              "SELECT slug,updated_at FROM content WHERE status='published' ORDER BY updated_at DESC LIMIT 1000",
            ).all()
          ).results;
          const newestPublication = Date.parse(published[0]?.updated_at ?? "");
          const indexDate = Number.isFinite(newestPublication)
            ? new Date(Math.max(newestPublication, Date.parse(publicationsIndexLastmod))).toISOString()
            : publicationsIndexLastmod;
          const extra = `<url><loc>${canonicalOrigin}/publications</loc><lastmod>${indexDate}</lastmod></url>` + published
            .map(
              (x) =>
                `<url><loc>${canonicalOrigin}/publications/${esc(x.slug)}</loc><lastmod>${esc(x.updated_at)}</lastmod></url>`,
            )
            .join("");
          payload = new TextEncoder().encode(
            new TextDecoder()
              .decode(bytes)
              .replace("</urlset>", extra + "</urlset>"),
          );
        }
        response = new Response(request.method === "HEAD" ? null : payload, {
          status: assets[p] ? 200 : 404,
          headers: {
            "Content-Type": assets[p] ? mime(p) : "text/html;charset=utf-8",
            "Cache-Control": p.startsWith("/assets/")
              ? "public,max-age=31536000,immutable"
              : assets[p] && p.endsWith(".html") && !adminPage && !ownerResource
                ? "no-cache, no-transform"
                : "no-cache",
          },
        });
      }
    } catch (e) {
      console.error("Request failed", e.name);
      response =
        e instanceof RangeError
          ? json({ error: e.message }, 413)
          : e instanceof SyntaxError
            ? json({ error: "Некорректный JSON." }, 400)
            : json(
                {
                  error:
                    "Сервис временно недоступен. Попробуйте ещё раз или напишите на info@axiom-ai.su.",
                },
                503,
              );
    }
    return withSecurityHeaders(response);
  },
  async scheduled(event, env, ctx) {
    if (env.DB) { ctx.waitUntil(flush(env.DB, fetch, env)); }
  },
};
