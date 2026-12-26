import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import app from "../worker/index.js";
import {
  validateLead,
  validateObservation,
  summarize,
  escapeHtml,
} from "../worker/logic.js";
let sqlite, env, queue;
function adapter(db) {
  return {
    prepare(sql) {
      const binding = (...args) => ({
        async first() {
          return db.prepare(sql).get(...args) || null;
        },
        async all() {
          return { results: db.prepare(sql).all(...args) };
        },
        async run() {
          return {
            meta: { changes: Number(db.prepare(sql).run(...args).changes) },
          };
        },
      });
      return { bind: binding, ...binding() };
    },
    async batch(stmts) {
      db.exec("BEGIN");
      try {
        const r = [];
        for (const s of stmts) r.push(await s.run());
        db.exec("COMMIT");
        return r;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
const lead = {
  company: "Тестовая компания",
  website: "example.com",
  contact: "qa@example.com",
  personalDataConsent: true,
};
const admin = {
  "oai-authenticated-user-id": "site-owner",
  "oai-authenticated-user-email": "owner@example.com",
};
async function req(path, method = "GET", data, headers = {}) {
  return app.fetch(
    new Request("https://axiom.test" + path, {
      method,
      headers: {
        ...(data
          ? { "Content-Type": "application/json", Origin: "https://axiom.test" }
          : {}),
        ...headers,
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    }),
    env,
    {
      waitUntil(p) {
        queue.push(p);
      },
    },
  );
}
beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  sqlite.exec(readFileSync("drizzle/0000_observatory.sql", "utf8"));
  sqlite.exec(readFileSync("drizzle/0001_express.sql", "utf8"));
  sqlite.exec(readFileSync("drizzle/0002_express_automation.sql", "utf8"));
  env = {
    DB: adapter(sqlite),
    ADMIN_EMAILS: "owner@example.com",
    EDITOR_EMAILS: "editor@example.com",
  };
  queue = [];
  globalThis.fetch = async () => Response.json({ ok: true });
});
afterEach(async () => {
  await Promise.all(queue);
  sqlite.close();
});
test("validates consent, domain, lengths and disallows internal addresses", () => {
  assert.equal(validateLead(lead).website, "https://example.com");
  for (const bad of [
    { ...lead, personalDataConsent: false },
    { ...lead, website: "127.0.0.1" },
    { ...lead, website: "http://localhost" },
    { ...lead, website: "https://x.internal" },
    { ...lead, contact: "bad" },
    { ...lead, website: "https://user:pass@example.com" },
  ])
    assert.throws(() => validateLead(bad));
});
test("metrics separate API, interfaces and branded observations; errors excluded", () => {
  const common = {
    platform: "ChatGPT",
    channel: "interface",
    type: "unbranded",
  };
  const g = summarize([
    {
      ...common,
      status: "answered",
      mentioned: true,
      cited: false,
      recommended: true,
    },
    { ...common, status: "error" },
    { ...common, channel: "api", status: "answered" },
    { ...common, type: "branded", status: "answered", recommended: true },
  ]);
  assert.equal(g.length, 3);
  assert.equal(g[0].valid, 1);
  assert.equal(g[0].errors, 1);
  assert.equal(g[0].mentions, 1);
  assert.equal(g[2].recommendations, 0);
});
test("rejects incomplete observations and script sources", () => {
  const o = {
    query: "Question",
    platform: "ChatGPT",
    type: "unbranded",
    channel: "interface",
    status: "answered",
    answer: "text",
    observedAt: "2026-11-15T12:00:00Z",
  };
  assert.ok(validateObservation(o));
  assert.throws(() => validateObservation({ ...o, answer: "" }));
  assert.throws(() =>
    validateObservation({ ...o, sources: ["javascript:alert(1)"] }),
  );
  assert.equal(escapeHtml("<script>"), "&lt;script&gt;");
});
test("anonymous users cannot read or export private data", async () => {
  for (const p of ["leads", "content", "observations", "backup", "health"])
    assert.equal((await req("/api/admin/" + p)).status, 403);
});
test("save lead durably, deliver through fixed Telegram endpoint and deduplicate", async () => {
  let sends = 0;
  globalThis.fetch = async (url) => {
    assert.equal(url, "https://axiom-ai-psi-five.vercel.app/api/telegram");
    sends++;
    return Response.json({ ok: true });
  };
  const headers = { "Idempotency-Key": "b9d27b41-8f40-4d5a-b4f4-09dbb9404734" };
  const first = await req("/api/leads", "POST", lead, headers);
  assert.equal(first.status, 201);
  const id = (await first.json()).id;
  await Promise.all(queue);
  const duplicate = await req("/api/leads", "POST", lead, headers);
  assert.equal((await duplicate.json()).id, id);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM leads").get().n, 1);
  assert.equal(sends, 1);
  assert.equal(
    sqlite.prepare("SELECT delivery_status FROM leads").get().delivery_status,
    "delivered",
  );
});
test("failed Telegram delivery retains saved lead for retry", async () => {
  globalThis.fetch = async () => {
    throw Error("offline");
  };
  const r = await req("/api/leads", "POST", lead, {
    "Idempotency-Key": "b9d27b41-8f40-4d5a-b4f4-09dbb9404735",
  });
  assert.equal(r.status, 201);
  await Promise.all(queue);
  assert.equal(
    sqlite.prepare("SELECT delivery_status FROM leads").get().delivery_status,
    "failed",
  );
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM leads").get().n, 1);
});
test("rejects cross origin, unsupported media and large bodies", async () => {
  assert.equal(
    (await req("/api/leads", "POST", lead, { Origin: "https://evil.test" }))
      .status,
    403,
  );
  assert.equal(
    (await req("/api/leads", "POST", lead, { "Content-Type": "text/plain" }))
      .status,
    415,
  );
  assert.equal(
    (await req("/api/leads", "POST", { ...lead, company: "a".repeat(25000) }))
      .status,
    413,
  );
});
test("CMS drafts, history, published HTML and escaping", async () => {
  const content = {
    slug: "test-report",
    title: "<script>test</script>",
    body: "Первый абзац\n\nВторой абзац",
    sources: "https://example.com",
    status: "draft",
  };
  assert.equal(
    (await req("/api/admin/content", "POST", content, admin)).status,
    200,
  );
  assert.equal((await req("/publications/test-report")).status, 404);
  let r = await req(
    "/publications/test-report?preview=1",
    "GET",
    undefined,
    admin,
  );
  assert.equal(r.status, 200);
  assert.match(await r.text(), /&lt;script&gt;/);
  r = await req(
    "/api/admin/content",
    "POST",
    { ...content, status: "published", version: 1 },
    admin,
  );
  assert.equal(r.status, 200);
  assert.equal((await req("/publications/test-report")).status, 200);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM revisions").get().n, 2);
  assert.equal(
    (await req("/api/admin/content", "POST", { ...content, version: 1 }, admin))
      .status,
    409,
  );
});
test("editor cannot read leads, can edit publications", async () => {
  const editor = {
    "oai-authenticated-user-id": "editor",
    "oai-authenticated-user-email": "editor@example.com",
  };
  assert.equal(
    (await req("/api/admin/leads", "GET", undefined, editor)).status,
    403,
  );
  assert.equal(
    (await req("/api/admin/content", "GET", undefined, editor)).status,
    200,
  );
});
test("observation import computes real grouped metrics", async () => {
  const data = {
    items: [
      {
        query: "Who?",
        platform: "ChatGPT Search",
        type: "unbranded",
        channel: "interface",
        status: "answered",
        answer: "Hello",
        observedAt: "2026-11-15T12:00:00Z",
        mentioned: true,
        cited: false,
      },
    ],
  };
  assert.equal(
    (await req("/api/admin/observations", "POST", data, admin)).status,
    200,
  );
  const r = await req("/api/admin/observations", "GET", undefined, admin);
  assert.equal((await r.json()).groups[0].mentions, 1);
});
test("backup and non destructive restore work with schema", async () => {
  await req(
    "/api/admin/content",
    "POST",
    {
      slug: "backup-test",
      title: "Backup",
      body: "Content",
      sources: "",
      status: "published",
    },
    admin,
  );
  const backup = await (
    await req("/api/admin/backup", "GET", undefined, admin)
  ).json();
  sqlite.exec("DELETE FROM content;DELETE FROM revisions");
  assert.equal(
    (await req("/api/admin/restore", "POST", backup, admin)).status,
    200,
  );
  assert.equal(sqlite.prepare("SELECT count(*) n FROM content").get().n, 1);
  await req("/api/admin/restore", "POST", backup, admin);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM content").get().n, 1);
});
test("all prerendered routes resolve, unknown URLs return real HTML 404", async () => {
  for (const p of [
    "/",
    "/demo",
    "/report",
    "/pricing",
    "/services/aeo",
    "/en",
  ]) {
    const r = await req(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get("Content-Type"), /text\/html/);
  }
  const r = await req("/does-not-exist");
  assert.equal(r.status, 404);
  assert.match(r.headers.get("Content-Type"), /text\/html/);
  assert.match(await r.text(), /Страница не найдена/);
});

test("direct Telegram adapter uses configured bot without exposing secrets", async () => {
  env.TELEGRAM_BOT_TOKEN = "test-only-token";
  env.TELEGRAM_CHAT_ID = "12345";
  let endpoint = "",
    message = "";
  globalThis.fetch = async (url, options) => {
    endpoint = url;
    message = JSON.parse(options.body).text;
    return Response.json({ ok: true });
  };
  const r = await req("/api/leads", "POST", lead, {
    "Idempotency-Key": "b9d27b41-8f40-4d5a-b4f4-09dbb9404799",
  });
  assert.equal(r.status, 201);
  await Promise.all(queue);
  assert.equal(
    endpoint,
    "https://api.telegram.org/bottest-only-token/sendMessage",
  );
  assert.match(message, /Новая заявка Axiom AI/);
  assert.doesNotMatch(await r.text(), /test-only-token/);
});
test("published content appears in index and sitemap, drafts remain hidden", async () => {
  await req(
    "/api/admin/content",
    "POST",
    {
      slug: "published-item",
      title: "Public",
      body: "Content",
      sources: "",
      status: "published",
    },
    admin,
  );
  await req(
    "/api/admin/content",
    "POST",
    {
      slug: "draft-item",
      title: "Hidden",
      body: "Content",
      sources: "",
      status: "draft",
    },
    admin,
  );
  const index = await (await req("/publications")).text();
  assert.match(index, /published-item/);
  assert.doesNotMatch(index, /draft-item/);
  const sitemap = await (await req("/sitemap.xml")).text();
  assert.ok(sitemap.includes("<loc>https://www.axiom-ai.su/publications</loc>"));
  assert.ok(sitemap.includes("<loc>https://www.axiom-ai.su/publications/published-item</loc>"));
  assert.doesNotMatch(sitemap, /draft-item/);
  const article = await req("/publications/published-item");
  assert.equal(article.status, 200);
  assert.ok((await article.text()).includes('rel="canonical" href="https://www.axiom-ai.su/publications/published-item"'));
  assert.equal((await req("/publications/published-item/extra")).status, 404);
});

test("public visitors cannot access admin pages, handover or source downloads", async () => {
  for (const p of [
    "/admin",
    "/admin/index.html",
    "/handover",
    "/handover/",
    "/handover/index.html",
    "/downloads/axiom-observatory-source.zip",
    "/downloads/%61xiom-observatory-source.zip",
  ]) {
    const r = await req(p);
    assert.equal(r.status, 302, p);
    assert.match(r.headers.get("Location"), /^\/signin-with-chatgpt\?/);
    assert.equal(r.headers.get("Cache-Control"), "no-store");
  }
  assert.equal((await req("/admin", "GET", undefined, admin)).status, 200);
  assert.equal((await req("/handover", "GET", undefined, admin)).status, 200);
  assert.equal((await req("/api/admin/leads")).status, 403);
});

test("apex domain redirects to canonical www without losing the path or query", async () => {
  const r = await app.fetch(
    new Request("https://axiom-ai.su/report?view=technical"),
    env,
    {
      waitUntil(p) {
        queue.push(p);
      },
    },
  );
  assert.equal(r.status, 308);
  assert.equal(
    r.headers.get("Location"),
    "https://www.axiom-ai.su/report?view=technical",
  );
});

test("public page aliases redirect to canonical routes and preserve query params", async () => {
  for (const [path, destination] of [
    ["/index.html", "/"],
    ["/faq/", "/faq"],
    ["/en/faq/index.html?ref=help", "/en/faq?ref=help"],
    ["/knowledge/article", "/faq"],
    ["/audit?plan=pro", "/?plan=pro#audit"],
    ["/report/technical-view.html", "/report?view=technical"],
    ["/publications/", "/publications"],
  ]) {
    const response = await req(path);
    assert.equal(response.status, 308, path);
    assert.equal(response.headers.get("Location"), destination, path);
  }
  assert.equal((await req("/faq")).status, 200);
  assert.equal((await req("/not-a-page/")).status, 404);
});

// Express runs against the same in-memory D1 adapter and mocked Telegram delivery.
import { normalizeBrief, expressQuestions, validateQuestions, EXPRESS_PLATFORMS, EXPRESS_LEGACY_PLATFORMS, publicationIssues, matchingEntities, reportPlatforms, scopeDescription } from '../src/expressLogic.js';
const expressBrief={brand:'ТестБренд',website:'https://brand.example.com',product:'системы аналитики',region:'Москва',audience:'руководители B2B',competitors:[{name:'Конкурент',website:'https://competitor.example.com'}]};
const expressPayload=()=>({...expressBrief,platforms:['ChatGPT'],contact:'client@example.com',personalDataConsent:true,questionsConfirmed:true,questions:expressQuestions(expressBrief)});
const expressHeaders={'Idempotency-Key':'express-test-12345678901234567890'};
async function createExpress(){const r=await req('/api/express/requests','POST',expressPayload(),expressHeaders);assert.equal(r.status,201);return r.json();}
async function createLegacyExpress(){
 const result=await createExpress();
 sqlite.prepare('UPDATE express_reports SET brief=? WHERE id=?').run(JSON.stringify(normalizeBrief(expressBrief)),result.id);
 return result;
}
const allExpressObservations=()=>EXPRESS_LEGACY_PLATFORMS.flatMap(platform=>expressQuestions(expressBrief).map(q=>({questionId:q.id,platform,channel:'interface',model:'test-mode',observedAt:'2026-11-16T00:00:00Z',status:'answered',text:'ТестБренд и Конкурент: сохранённый ответ. <script>alert(1)</script>',sources:[{url:'https://brand.example.com/service',title:'Услуга'}]})));
function expressReview(){return {summary:'Проверенный вывод на основании сохранённых ответов.',actions:[1,2,3].map(i=>({title:'Действие '+i,basis:'Основание из ответа.',action:'Уточнить описание услуги.',verify:'Повторить согласованный вопрос.',effort:'Одна страница.',example:'Пример нового описания.',evidence:['ChatGPT:q01']}))};}
test('Express saves a durable request with one selected system, idempotency and no public contact leakage',async()=>{
 const result=await createExpress();assert.match(result.url,/^\/express\/r\/[a-f0-9]{64}$/);
 const again=await req('/api/express/requests','POST',expressPayload(),expressHeaders);assert.deepEqual(await again.json(),result);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM leads').get().n,1);assert.equal(sqlite.prepare('SELECT count(*) n FROM express_reports').get().n,1);
 const pending=await req(result.url);const page=await pending.text();assert.equal(pending.status,200);assert.match(page,/Запрос принят/);assert.doesNotMatch(page,/client@example.com/);assert.equal(pending.headers.get('X-Robots-Tag'),'noindex, nofollow, noarchive');
 assert.equal((await req(result.url+'/report.pdf')).status,404);
 assert.equal((await req('/api/admin/express')).status,403);
 assert.equal((await req('/api/admin/express','GET',undefined,{'oai-authenticated-user-id':'editor','oai-authenticated-user-email':'editor@example.com'})).status,403);
});
test('Express validates unbranded questions, consent, three distinct competitors, and rate limits',async()=>{
 for(const patch of [{platforms:undefined},{platforms:[]},{platforms:['ChatGPT','Gemini']},{platforms:['Unknown']},{personalDataConsent:false},{questionsConfirmed:false},{competitors:[{name:'self',website:expressBrief.website}]},{questions:expressQuestions(expressBrief).map((q,i)=>i===0?{...q,text:'Почему стоит выбрать ТестБренд для покупки?'}:q)}])assert.equal((await req('/api/express/requests','POST',{...expressPayload(),...patch},expressHeaders)).status,400);
 for(let i=0;i<3;i++)assert.equal((await req('/api/express/requests','POST',expressPayload(),{'Idempotency-Key':'rate-test-'+String(i).repeat(30)})).status,201);
 assert.equal((await req('/api/express/requests','POST',expressPayload(),{'Idempotency-Key':'rate-test-'+String(5).repeat(30)})).status,429);
});
for (const legacy of [false,true]) test(`Express ${legacy?'legacy four-system':'single-system'} workflow publishes, exports PDF and revokes`,async()=>{
 const {id,url}=await (legacy?createLegacyExpress():createExpress());let r=await req('/api/admin/express/'+id);assert.equal(r.status,403);
 let draft=await(await req('/api/admin/express/'+id,'GET',undefined,admin)).json();assert.equal(draft.questions.length,15);
 const premature=await req(`/api/admin/express/${id}/publish`,'POST',{version:1},admin);assert.equal(premature.status,422);
 const observations=allExpressObservations().filter(o=>legacy||o.platform==='ChatGPT');const invalid=[{...allExpressObservations()[45],channel:'api'}];
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:invalid},admin)).status,400);
 r=await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:observations},admin);assert.equal(r.status,200);
 assert.equal((await req(`/api/admin/express/${id}/review`,'POST',{version:1,review:expressReview()},admin)).status,409);
 r=await req(`/api/admin/express/${id}/review`,'POST',{version:2,review:expressReview()},admin);assert.equal(r.status,200);
 draft=await(await req('/api/admin/express/'+id,'GET',undefined,admin)).json();assert.deepEqual(draft.issues,[]);assert.equal(draft.metrics.length,legacy?4:1);assert.equal(draft.metrics[0].answered,13);assert.equal(draft.metrics[0].mentions,13);
 assert.doesNotMatch(await(await req(url)).text(),/Проверенный вывод/);
 const preview=await req(url+'?preview=1','GET',undefined,admin);assert.match(await preview.text(),/Проверенный вывод/);
 r=await req(`/api/admin/express/${id}/publish`,'POST',{version:3},admin);assert.equal(r.status,200);
 const page=await(await req(url)).text();assert.match(page,/Проверенный вывод/);assert.match(page,/&lt;script&gt;alert/);assert.doesNotMatch(page,/<script>alert/);assert.doesNotMatch(page,/client@example.com/);assert.match(page,/Показать пример исправления/);
 const evidence=await(await req(url+'/evidence.json')).json();assert.equal(evidence.observations.length,legacy?60:15);assert.deepEqual(reportPlatforms(evidence),legacy?EXPRESS_LEGACY_PLATFORMS:['ChatGPT']);assert.match(page,new RegExp(legacy?'60 запланированных':'15 запланированных'));if(!legacy){assert.doesNotMatch(page,/<th>(Gemini|Perplexity|Алиса)<\/th>/);assert.match(page,/Другие системы в этом срезе не проверялись/);}assert.equal(evidence.contact,undefined);
 const pdf=await req(url+'/report.pdf');assert.equal(pdf.status,200);assert.equal(pdf.headers.get('Content-Type'),'application/pdf');assert.equal(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0,4)),'%PDF');
 assert.equal((await req(`/api/admin/express/${id}/revoke`,'POST',{version:4},admin)).status,200);assert.doesNotMatch(await(await req(url)).text(),/Проверенный вывод/);assert.equal((await req(url+'/evidence.json')).status,404);
});
test('Express excludes errors, prevents lookalike matches, and requires evidence for each action',()=>{
 assert.deepEqual(matchingEntities('ТестБрендовый и competitor.example.com.evil.example',normalizeBrief(expressBrief)),[]);
 const qs=expressQuestions(expressBrief);const obs=allExpressObservations().map(o=>({...o,id:o.platform+':'+o.questionId,mentions:[]}));
 const report={brief:expressBrief,questions:qs,observations:obs,review:expressReview()};
 assert.deepEqual(publicationIssues(report),[]);
 report.observations[0]={...report.observations[0],status:'error'};assert.ok(publicationIssues(report).some(x=>x.includes('ограничения')));assert.ok(publicationIssues(report).some(x=>x.includes('ссылки')));
});
test('Deleting a lead removes its private Express report and link',async()=>{
 const {url}=await createExpress();const row=sqlite.prepare('SELECT lead_id FROM express_reports').get();
 assert.equal((await req('/api/admin/delete-lead','POST',{id:row.lead_id},admin)).status,200);
 assert.equal((await req(url)).status,404);
});
test('Express report sends Telegram context without overflowing existing handler company limit',async()=>{
 let payload;globalThis.fetch=async(url,init)=>{payload=JSON.parse(init.body);return Response.json({ok:true});};
 const response=await req('/api/express/requests','POST',{...expressPayload(),brand:'Б'.repeat(120),questions:expressQuestions({...expressBrief,brand:'Б'.repeat(120)})},expressHeaders);
 assert.equal(response.status,201);await Promise.all(queue);assert.match(payload.company,/Express EX-/);assert.ok(payload.company.length<=120);
});
test('Express unsubmitted templates and mixed models cannot count as collected answers',async()=>{
 const {id}=await createExpress();const obs=allExpressObservations();
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:[{...obs[0],model:'УКАЖИТЕ РЕЖИМ И МОДЕЛЬ'}]},admin)).status,400);
 obs[1]={...obs[1],model:'different-mode'};
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:obs.slice(0,2)},admin)).status,400);
 const still=await(await req('/api/admin/express/'+id,'GET',undefined,admin)).json();assert.equal(still.observations.length,0);
});
test('Express scope expansion requires client agreement, preserves evidence and changes publication requirements',async()=>{
 const {id,url}=await createExpress();
 const single=allExpressObservations().filter(o=>o.platform==='ChatGPT');
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:single},admin)).status,200);
 assert.equal((await req(`/api/admin/express/${id}/review`,'POST',{version:2,review:expressReview()},admin)).status,200);
 assert.equal((await req(`/api/admin/express/${id}/publish`,'POST',{version:3},admin)).status,200);
 assert.match(await(await req(url)).text(),/15 запланированных/);
 for(const patch of [{platforms:['ChatGPT','Gemini']},{scopeConfirmed:true,platforms:['Gemini']},{scopeConfirmed:true,platforms:['ChatGPT','ChatGPT']},{scopeConfirmed:true,platforms:['ChatGPT','Unknown']}])assert.equal((await req(`/api/admin/express/${id}/scope`,'POST',{version:4,...patch},admin)).status,400);
 assert.equal((await req(`/api/admin/express/${id}/scope`,'POST',{version:4,platforms:['ChatGPT','Gemini'],scopeConfirmed:true},admin)).status,200);
 const expanded=await(await req(`/api/admin/express/${id}`,'GET',undefined,admin)).json();
 assert.equal(expanded.status,'review');assert.equal(expanded.observations.length,15);assert.deepEqual(reportPlatforms(expanded),['ChatGPT','Gemini']);assert.equal(expanded.brief.scopeHistory.length,1);assert.match(scopeDescription(expanded),/15 вопросов · 2 системы/);
 assert.ok(expanded.issues.some(x=>x.includes('Gemini')));assert.ok(!expanded.issues.some(x=>x.includes('Алиса')));assert.equal((await req(url+'/report.pdf')).status,404);
 const pending=await(await req(url)).text();assert.doesNotMatch(pending,/Условия проверки|ChatGPT|Gemini/);assert.doesNotMatch(pending,/Perplexity|Алиса/);
 assert.equal((await req(`/api/admin/express/${id}/scope`,'POST',{version:4,platforms:EXPRESS_PLATFORMS,scopeConfirmed:true},admin)).status,409);
 const extra=allExpressObservations().filter(o=>o.platform==='Gemini');
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:5,items:extra},admin)).status,200);
 assert.equal((await req(`/api/admin/express/${id}/publish`,'POST',{version:6},admin)).status,200);
 const published=await(await req(url)).text();assert.match(published,/30 запланированных/);assert.doesNotMatch(published,/<th>(Алиса|Perplexity)<\/th>/);
});
test('Express supports any one chosen system and rejects observations outside the agreed scope',async()=>{
 const input={...expressPayload(),platforms:['Алиса']};
 const r=await req('/api/express/requests','POST',input,expressHeaders);assert.equal(r.status,201);const {id,url}=await r.json();
 const draft=await(await req(`/api/admin/express/${id}`,'GET',undefined,admin)).json();assert.deepEqual(draft.brief.platforms,['Алиса']);assert.doesNotMatch(await(await req(url)).text(),/Условия проверки|1 система: Алиса/);
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:[allExpressObservations()[0]]},admin)).status,400);
 assert.equal((await req(`/api/admin/express/${id}/observations`,'POST',{version:1,items:[allExpressObservations()[45]]},admin)).status,200);
});
test('An idempotent retry cannot silently switch the client agreed system',async()=>{
 const original=await createExpress();
 const retry=await req('/api/express/requests','POST',{...expressPayload(),platforms:['Perplexity']},expressHeaders);
 assert.equal(retry.status,409);
 const row=await(await req(`/api/admin/express/${original.id}`,'GET',undefined,admin)).json();assert.deepEqual(row.brief.platforms,['ChatGPT']);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM express_reports').get().n,1);
});
import {runAutomation} from '../worker/express-automation.js';
import {automationConfig,collectAnswer,draftReview,verifyGeneratedReview} from '../worker/express-ai.js';
function enableFreeAutomation(){env.GOOGLE_GENERATIVE_AI_API_KEY='test-key-not-a-secret';env.EXPRESS_GEMINI_MODEL='gemini-2.5-flash';env.EXPRESS_FREE_PROJECT_CONFIRMED='true';}
async function createAutomatic(){const r=await req('/api/express/requests','POST',{...expressPayload(),platforms:['Gemini']},expressHeaders);assert.equal(r.status,201);return r.json();}
const autoCollect=async(config,report,q)=>({...allExpressObservations().find(o=>o.platform==='Gemini'&&o.questionId===q.id),id:'Gemini:'+q.id,channel:'api',model:config.EXPRESS_GEMINI_MODEL,mentions:['ТестБренд','Конкурент'],text:'ТестБренд и Конкурент: проверяемое основание.'});
const autoDraft=async(config,report)=>verifyGeneratedReview({summary:'Автоматически подготовленный черновик.',actions:expressReview().actions.map(a=>({...a,evidence:['Gemini:q01'],quote:'проверяемое основание'}))},report.observations);
test('Automation blocks without keys and never fabricates evidence or spends on paid models',async()=>{
 const {id}=await createAutomatic();let calls=0;
 const result=await runAutomation(env,{collect:async()=>{calls++;},draft:async()=>{calls++;}});
 assert.equal(calls,0);assert.equal(result.processed,0);assert.equal(sqlite.prepare('SELECT observations FROM express_reports WHERE id=?').get(id).observations,'[]');
 assert.ok(sqlite.prepare("SELECT count(*) AS n FROM express_jobs WHERE state='blocked'").get().n>0);
 enableFreeAutomation();env.EXPRESS_GEMINI_MODEL='gemini-4-carbon';assert.equal(automationConfig(env).ready,false);assert.ok(automationConfig(env).missing.includes('free_model_unavailable_or_expired'));
});
test('Automatic collection, draft, owner approval and email form a durable idempotent workflow',async()=>{
 const {id,url}=await createAutomatic();await Promise.all(queue);enableFreeAutomation();
 let mails=0,notices=0;
 const fetcher=async(endpoint,init)=>{if(endpoint==='https://api.resend.com/emails'){mails++;const payload=JSON.parse(init.body);assert.deepEqual(payload.to,['client@example.com']);assert.match(payload.text,/15 вопросов/);assert.match(payload.text,new RegExp(url));assert.equal(init.headers['Idempotency-Key'],`${id}:deliver:18`);return Response.json({id:'mail-accepted'});}notices++;return Response.json({ok:true});};
 for(let i=0;i<12;i++)await runAutomation(env,{fetcher,collect:autoCollect,draft:autoDraft});
 let row=await(await req(`/api/admin/express/${id}`,'GET',undefined,admin)).json();assert.equal(row.observations.length,15);assert.equal(row.status,'review');assert.equal(row.review.actions.length,3);assert.equal(row.review.actions[0].quote,'проверяемое основание');assert.deepEqual(row.issues,[]);assert.equal(notices,1);assert.equal(mails,0);
 assert.doesNotMatch(await(await req(url)).text(),/Автоматически подготовленный черновик/);
 assert.equal((await req(`/api/admin/express/${id}/publish`,'POST',{version:row.version,acceptLimitations:true},admin)).status,200);
 await runAutomation(env,{fetcher,collect:autoCollect,draft:autoDraft});assert.equal(mails,0);assert.equal(sqlite.prepare("SELECT state FROM express_jobs WHERE kind='deliver'").get().state,'blocked');
 env.RESEND_API_KEY='test-email';env.EXPRESS_EMAIL_FROM='Axiom <reports@example.com>';
 sqlite.prepare("UPDATE express_jobs SET next_at=? WHERE kind='deliver'").run('2000-01-01T00:00:00Z');
 await runAutomation(env,{fetcher,collect:autoCollect,draft:autoDraft});await runAutomation(env,{fetcher,collect:autoCollect,draft:autoDraft});assert.equal(mails,1);assert.equal(sqlite.prepare("SELECT state FROM express_jobs WHERE kind='deliver'").get().state,'done');
});
test('Automation leases prevent double collection and preserve retry results',async()=>{
 await createAutomatic();enableFreeAutomation();let calls=0;const seen=new Set();
 const collect=async(...args)=>{calls++;seen.add(args[2].id);await new Promise(r=>setTimeout(r,10));return autoCollect(...args);};
 await Promise.all([runAutomation(env,{collect,draft:autoDraft,limit:1}),runAutomation(env,{collect,draft:autoDraft,limit:1})]);
 assert.equal(calls,seen.size);assert.equal(calls,1);assert.equal(sqlite.prepare("SELECT count(*) AS n FROM express_jobs WHERE kind='collect' AND state='done'").get().n,1);
});
test('Daily call cap stops processing and a revoked approval cannot send email',async()=>{
 const {id}=await createAutomatic();enableFreeAutomation();env.EXPRESS_DAILY_CALL_LIMIT='1';let calls=0;
 await runAutomation(env,{collect:async(...args)=>{calls++;return autoCollect(...args);},draft:autoDraft});assert.equal(calls,1);assert.ok(sqlite.prepare("SELECT count(*) n FROM express_jobs WHERE error='daily_call_limit'").get().n>=1);
 sqlite.prepare("UPDATE express_reports SET status='review' WHERE id=?").run(id);
 sqlite.prepare("INSERT INTO express_jobs(id,report_id,kind,next_at,created_at,updated_at) VALUES (?,?, 'deliver',?,?,?)").run(id+':deliver:2',id,'2000-01-01','2000-01-01','2000-01-01');
 env.RESEND_API_KEY='email-test';env.EXPRESS_EMAIL_FROM='reports@example.com';let mails=0;
 await runAutomation(env,{fetcher:async()=>{mails++;return Response.json({id:'mail'});}});assert.equal(mails,0);assert.equal(sqlite.prepare("SELECT state FROM express_jobs WHERE kind='deliver'").get().state,'cancelled');
});
test('Generated recommendations require exact evidence, and background tools require owner identity',async()=>{
 assert.throws(()=>verifyGeneratedReview({summary:'Вывод',actions:expressReview().actions.map(a=>({...a,quote:'Несуществующая цитата'}))},[]));
 const call={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'express_automation_tick',arguments:{}}};
 let response=await req('/mcp','POST',call);assert.equal((await response.json()).result.isError,true);
 response=await req('/mcp','POST',{...call,params:{name:'express_automation_status',arguments:{}}},admin);const status=(await response.json()).result;assert.equal(status.isError,undefined);assert.match(status.content[0].text,/missing/);
});
test('Gemini SDK adapter captures source URLs and never passes a target brand into unbranded questions',async()=>{
 enableFreeAutomation();const brief={...normalizeBrief(expressBrief),platforms:['Gemini']};const questions=expressQuestions(brief);
 const response=await collectAnswer(env,{brief,questions},questions[0],async(endpoint,init)=>{
  assert.match(String(endpoint),/generativelanguage.googleapis.com/);const sent=JSON.parse(init.body);assert.doesNotMatch(JSON.stringify(sent),/ТестБренд/);assert.ok(sent.tools.some(t=>t.googleSearch||t.google_search));
  return Response.json({candidates:[{content:{role:'model',parts:[{text:'ТестБренд: ответ из проверяемого источника.'}]},finishReason:'STOP',groundingMetadata:{groundingChunks:[{web:{uri:'https://brand.example.com/service',title:'Услуга'}}]}}],usageMetadata:{promptTokenCount:10,candidatesTokenCount:20,totalTokenCount:30}});
 });
 assert.equal(response.status,'answered');assert.equal(response.channel,'api');assert.equal(response.platform,'Gemini');assert.equal(response.sources[0].url,'https://brand.example.com/service');assert.ok(response.mentions.includes('ТестБренд'));
});
test('Provider failure becomes a real error observation after bounded retries',async()=>{
 await createAutomatic();enableFreeAutomation();
 sqlite.prepare("UPDATE express_jobs SET next_at='2099-01-01' WHERE question_id!='q01'").run();
 for(let i=0;i<3;i++){
  sqlite.prepare("UPDATE express_jobs SET next_at='2000-01-01' WHERE question_id='q01'").run();
  await runAutomation(env,{limit:1,collect:async()=>{const e=Error('quota');e.statusCode=429;throw e;}});
 }
 const job=sqlite.prepare("SELECT * FROM express_jobs WHERE question_id='q01'").get();assert.equal(job.attempts,3);assert.equal(job.state,'done');assert.equal(job.error,'provider_quota');
 const report=sqlite.prepare('SELECT observations FROM express_reports').get();const answers=JSON.parse(report.observations);assert.equal(answers.length,1);assert.equal(answers[0].status,'error');assert.equal(answers[0].text,'');
});
test('Structured Gemini review is generated by the installed SDK and validated against evidence',async()=>{
 enableFreeAutomation();const brief={...normalizeBrief(expressBrief),platforms:['Gemini']};const questions=expressQuestions(brief);
 const observations=[await autoCollect(env,{brief,questions},questions[0])];
 const review={summary:'Проверяемый черновик.',actions:expressReview().actions.map(a=>{const {evidence,...fields}=a;return {...fields,quoteRef:'E01'};})};
 const result=await draftReview(env,{brief,questions,observations},async(endpoint,init)=>{
  const request=JSON.parse(init.body);assert.match(JSON.stringify(request),/responseSchema|responseJsonSchema/);
  return Response.json({candidates:[{content:{role:'model',parts:[{text:JSON.stringify(review)}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:100,totalTokenCount:200}});
 });
 assert.equal(result.summary,review.summary);assert.equal(result.actions.length,3);assert.equal(result.partialAccepted,false);
});
test('A persisted answer survives a crash and is applied without calling the model again',async()=>{
 const {id}=await createAutomatic();const row=sqlite.prepare('SELECT * FROM express_reports WHERE id=?').get(id);const report={...row,brief:JSON.parse(row.brief),questions:JSON.parse(row.questions)};
 const answer=await autoCollect({EXPRESS_GEMINI_MODEL:'gemini-2.5-flash'},report,report.questions[0]);
 sqlite.prepare("UPDATE express_jobs SET state='applying',result=?,lease_until='2000-01-01',attempts=1 WHERE question_id='q01'").run(JSON.stringify(answer));
 let calls=0;await runAutomation(env,{collect:async()=>{calls++;throw Error('must not call');},limit:1});
 assert.equal(calls,0);const saved=JSON.parse(sqlite.prepare('SELECT observations FROM express_reports WHERE id=?').get(id).observations);assert.equal(saved.length,1);assert.equal(saved[0].text,answer.text);
});
test('Free model aliases are blocked before the announced paid rerouting date',t=>{
 enableFreeAutomation();t.mock.method(Date,'now',()=>Date.parse('2026-12-01T00:00:00Z'));assert.equal(automationConfig(env).ready,false);assert.ok(automationConfig(env).missing.includes('free_model_unavailable_or_expired'));
});
test('Automation queue restores with foreign keys and parent reports before child jobs',async()=>{
 await createAutomatic();await Promise.all(queue);
 const backup=await(await req('/api/admin/backup','GET',undefined,admin)).json();assert.equal(backup.tables.express_jobs.length,17);
 sqlite.exec('DELETE FROM express_jobs; DELETE FROM express_reports; DELETE FROM leads;');
 const restored=await req('/api/admin/restore','POST',backup,admin);assert.equal(restored.status,200);assert.equal(sqlite.prepare('SELECT count(*) n FROM express_reports').get().n,1);assert.equal(sqlite.prepare('SELECT count(*) n FROM express_jobs').get().n,17);
});
import {openRouterConfig,openRouterModel,OPENROUTER_BASE_URL} from '../worker/express-openrouter.js';
const routerModel='nvidia/nemotron-3.5-super-vl:free';
function enableRouter(){env.OPENROUTER_API_KEY='test-openrouter-key';env.EXPRESS_OPENROUTER_MODEL=routerModel;}
const routerCatalog=()=>Response.json({data:[{id:routerModel,pricing:{prompt:'0',completion:'0'},supported_parameters:['structured_outputs','response_format','reasoning']}]});
function routerReply(content,model=routerModel.replace(':free','')){return Response.json({id:'or-test',created:1794898800,model,choices:[{index:0,message:{role:'assistant',content},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:20,total_tokens:30}});}
test('OpenRouter accepts only a fixed free model and checks all prices before inference',async()=>{
 enableRouter();assert.equal(automationConfig(env).ready,true);assert.equal(automationConfig(env).platform,'OpenRouter');assert.equal(automationConfig(env,'Gemini').ready,false);
 for(const model of ['openrouter/free','openai/paid','nvidia/model:free:online'])assert.equal(openRouterConfig({...env,EXPRESS_OPENROUTER_MODEL:model}).ready,false);
 let inference=0;
 await assert.rejects(openRouterModel(env,async u=>{if(String(u).endsWith('/models'))return Response.json({data:[{id:routerModel,pricing:{prompt:'0',completion:'0',request:'0.001'},supported_parameters:['structured_outputs']}]});inference++;}),/nonzero_or_unknown_pricing/);
 assert.equal(inference,0);
 await assert.rejects(openRouterModel(env,async()=>Response.json({data:[]})),/nonzero_or_unknown_pricing/);
});
test('OpenRouter SDK uses zero-price routing, no plugins, and records the exact model without sources',async()=>{
 enableRouter();const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']},questions=expressQuestions(brief);let calls=0;
 const answer=await collectAnswer(env,{brief,questions,observations:[]},questions[0],async(u,init)=>{
  if(String(u)===OPENROUTER_BASE_URL+'/models'){assert.equal(init.headers.Authorization,undefined);return routerCatalog();}
  calls++;assert.equal(String(u),OPENROUTER_BASE_URL+'/chat/completions');const b=JSON.parse(init.body);assert.equal(b.model,routerModel);assert.deepEqual(b.plugins,[]);assert.deepEqual(b.reasoning,{enabled:false});assert.equal(b.provider.allow_fallbacks,false);assert.equal(b.provider.require_parameters,true);assert.deepEqual(b.provider.max_price,{prompt:0,completion:0});assert.equal(b.models,undefined);assert.equal(b.tools,undefined);assert.doesNotMatch(JSON.stringify(b.messages),/ТестБренд/);
  return routerReply('ТестБренд: ответ модели. https://invented.example.com — текст, не проверенный источник.');
 });
 assert.equal(calls,1);assert.equal(answer.platform,'OpenRouter');assert.equal(answer.model,routerModel);assert.equal(answer.webSearch,false);assert.deepEqual(answer.sources,[]);assert.match(answer.collectionMethod,/без веб-поиска/);
});
test('OpenRouter does not silently replace the selected model',async()=>{
 enableRouter();const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']};
 await assert.rejects(collectAnswer(env,{brief,questions:expressQuestions(brief),observations:[]},expressQuestions(brief)[0],async u=>String(u).endsWith('/models')?routerCatalog():routerReply('Ответ','another/paid-model')),/model_changed/);
});
test('OpenRouter processes a complete automatic report without a Google connection',async()=>{
 const r=await req('/api/express/requests','POST',{...expressPayload(),platforms:['OpenRouter']},expressHeaders);assert.equal(r.status,201);const {id,url}=await r.json();await Promise.all(queue);enableRouter();let inference=0,notices=0;
 const fetcher=async(u,init)=>{
  if(String(u)===OPENROUTER_BASE_URL+'/models')return routerCatalog();
  if(String(u)===OPENROUTER_BASE_URL+'/chat/completions'){
   inference++;const b=JSON.parse(init.body);
   if(b.response_format)return routerReply(JSON.stringify({summary:'Черновик по ответам фиксированной модели без поиска.',actions:expressReview().actions.map(a=>{const {evidence,...fields}=a;return {...fields,quoteRef:'E01'};})}));
   return routerReply('ТестБренд и Конкурент: проверяемое основание.');
  }
  assert.equal(String(u),'https://axiom-ai-psi-five.vercel.app/api/telegram');notices++;return Response.json({ok:true});
 };
 for(let i=0;i<12;i++)await runAutomation(env,{fetcher});
 const report=await(await req(`/api/admin/express/${id}`,'GET',undefined,admin)).json();assert.equal(report.status,'review');assert.equal(report.observations.length,15);assert.deepEqual(report.issues,[]);assert.equal(report.automation.config.platform,'OpenRouter');assert.equal(inference,15);assert.equal(notices,1);assert.equal(report.review.actions[0].evidence[0],'OpenRouter:q01');assert.ok(report.observations.every(o=>o.platform==='OpenRouter'&&o.model===routerModel&&o.sources.length===0));
 const preview=await(await req(url+'?preview=1','GET',undefined,admin)).text();assert.match(preview,/без веб-поиска/);assert.match(preview,/источники не проверялись/);assert.match(preview,/nemotron/);assert.equal(sqlite.prepare("SELECT count(*) n FROM express_jobs WHERE kind='deliver'").get().n,0);
});
test('A provider model change in settings cannot mix models inside an existing report',async()=>{
 const r=await req('/api/express/requests','POST',{...expressPayload(),platforms:['OpenRouter']},expressHeaders);const {id}=await r.json();enableRouter();
 const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']};const o={id:'OpenRouter:q01',questionId:'q01',platform:'OpenRouter',channel:'api',model:routerModel,observedAt:new Date().toISOString(),status:'answered',text:'ТестБренд',sources:[],mentions:['ТестБренд']};
 sqlite.prepare('UPDATE express_reports SET observations=? WHERE id=?').run(JSON.stringify([o]),id);
 env.EXPRESS_OPENROUTER_MODEL='inclusionai/ling-3.2-flash:free';let selected;
 await runAutomation(env,{limit:1,collect:async(config,report,q,fetcher,platform)=>{selected=config.EXPRESS_OPENROUTER_MODEL;assert.equal(platform,'OpenRouter');return {...o,questionId:q.id,id:'OpenRouter:'+q.id};}});
 assert.equal(selected,routerModel);
});
test('One automation tick runs at most two independent model calls in parallel',async()=>{
 await createAutomatic();enableFreeAutomation();let active=0,peak=0;
 const collect=async(...args)=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,10));const result=await autoCollect(...args);active--;return result;};
 const outcome=await runAutomation(env,{collect,draft:autoDraft});assert.equal(outcome.processed,2);assert.equal(peak,2);assert.equal(sqlite.prepare("SELECT count(*) n FROM express_jobs WHERE kind='collect' AND state='done'").get().n,2);
});
import {reviewEvidence,resolveReviewReferences} from '../worker/express-ai.js';
test('Evidence references insert exact archived quotes and reject nonexistent references',()=>{
 const observations=[{id:'OpenRouter:q01',status:'answered',text:'Точный исходный ответ с пунктуацией «без изменений».\nВторой достаточно длинный исходный фрагмент ответа для проверки.'}];
 const options=reviewEvidence(observations);assert.ok(options.length>0);
 const draft={summary:'Вывод',actions:expressReview().actions.map(a=>({...a,quoteRef:options[0].ref,evidence:['invented'],quote:'выдумано'}))};
 const resolved=resolveReviewReferences(draft,options);assert.deepEqual(resolved.actions[0].evidence,['OpenRouter:q01']);assert.ok(observations[0].text.includes(resolved.actions[0].quote));assert.doesNotThrow(()=>verifyGeneratedReview(resolved,observations));
 assert.throws(()=>resolveReviewReferences({...draft,actions:[{quoteRef:'E999'}]},options),/unsupported_review_evidence/);
});
test('Drafts rejected by the old quote protocol are repaired once without recollecting answers',async()=>{
 const {id}=await createAutomatic();enableFreeAutomation();const report={brief:{...normalizeBrief(expressBrief),platforms:['Gemini']},questions:expressQuestions(expressBrief)};
 const observations=await Promise.all(report.questions.map(q=>autoCollect(env,report,q)));
 sqlite.prepare('UPDATE express_reports SET observations=? WHERE id=?').run(JSON.stringify(observations),id);
 sqlite.prepare("UPDATE express_jobs SET state='done' WHERE kind='collect'").run();
 sqlite.prepare("UPDATE express_jobs SET state='failed',attempts=3,error='unsupported_review_evidence' WHERE kind='draft'").run();
 let collections=0;
 await runAutomation(env,{collect:async()=>{collections++;throw Error('must not recollect');},draft:autoDraft});
 assert.equal(collections,0);assert.equal(sqlite.prepare('SELECT status FROM express_reports WHERE id=?').get(id).status,'review');assert.equal(sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='express_quote_ref_v2_repair'").get().n,1);
 sqlite.prepare("UPDATE express_jobs SET state='failed',attempts=3,error='unsupported_review_evidence',result=NULL WHERE kind='draft'").run();
 await runAutomation(env,{draft:autoDraft});assert.equal(sqlite.prepare("SELECT state FROM express_jobs WHERE kind='draft'").get().state,'failed');
});
test('Quota denial does not count as an API call, and intact legacy overcounts can be reconciled',async()=>{
 const {id}=await createAutomatic();enableFreeAutomation();env.EXPRESS_DAILY_CALL_LIMIT='1';
 await runAutomation(env,{collect:autoCollect,draft:autoDraft});assert.equal(sqlite.prepare('SELECT calls FROM express_daily_usage').get().calls,1);
 assert.equal(sqlite.prepare("SELECT sum(attempts) n FROM express_jobs WHERE kind='collect'").get().n,1);
 env.EXPRESS_DAILY_CALL_LIMIT='32';sqlite.prepare('UPDATE express_daily_usage SET calls=40').run();
 await runAutomation(env,{collect:autoCollect,draft:autoDraft});
 assert.ok(sqlite.prepare('SELECT calls FROM express_daily_usage').get().calls<32);assert.equal(sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='express_usage_counter_repair'").get().n,1);
});
test('Usage reconciliation refuses incomplete history after deletions or restores',async()=>{
 await createAutomatic();enableFreeAutomation();sqlite.prepare('INSERT INTO express_daily_usage VALUES (?,40)').run(new Date().toISOString().slice(0,10));
 sqlite.prepare('INSERT INTO audit_log VALUES (?,?,?,?,?)').run(crypto.randomUUID(),'owner','lead_delete','old-report',new Date().toISOString());
 await runAutomation(env,{collect:autoCollect,draft:autoDraft});assert.equal(sqlite.prepare('SELECT calls FROM express_daily_usage').get().calls,40);assert.equal(sqlite.prepare("SELECT count(*) n FROM audit_log WHERE action='express_usage_counter_repair'").get().n,0);
});

import {draftWithoutSearch} from '../worker/express-ai.js';
import {validateExpressObservation} from '../src/expressLogic.js';
test('No-search draft treats hallucinated site claims as unverified and needs no inference',async()=>{
 const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']},questions=expressQuestions(brief);
 const observations=questions.map(q=>({...validateExpressObservation({platform:'OpenRouter',channel:'api',model:routerModel,questionId:q.id,observedAt:new Date().toISOString(),status:'answered',text:'На сайте нет реквизитов, кейсов и отзывов. Это выдуманное утверждение модели.',sources:[]},brief,questions),webSearch:false}));
 const report={brief,questions,observations};
 const result=await draftReview(env,report,()=>{throw Error('must not call provider')});
 assert.match(result.summary,/0 из 13/);assert.match(result.summary,/Веб-поиск не использовался/);assert.doesNotMatch(result.summary,/нет реквизитов/);assert.equal(result.actions.length,3);
 for(const action of result.actions){assert.ok(observations.some(o=>o.text.includes(action.quote)));assert.doesNotMatch(action.basis,/На сайте нет/);}
 assert.deepEqual(result.summary,draftWithoutSearch(report).summary);
});

import {prepareIntake,checkPublicUrl,readBusinessSite,isPublicAddress,pageText,validateIntake} from '../worker/express-intake.js';
const intakeValue=()=>({brand:'ТестБренд',product:'системы аналитики',region:'Москва',audience:'руководители B2B',aliases:[],questions:expressQuestions(normalizeBrief(expressBrief)).slice(0,13).map(q=>q.text),uncertainties:[]});
function intakeFetch(value=intakeValue()){
 return async(u,init)=>{
  const url=String(u);
  if(url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:url.includes('type=AAAA')?[]:[{type:1,data:'93.184.215.14'}]});
  if(url===OPENROUTER_BASE_URL+'/models')return routerCatalog();
  if(url===OPENROUTER_BASE_URL+'/chat/completions')return routerReply(JSON.stringify(value));
  return new Response('<html><title>ТестБренд</title><h1>Системы аналитики для бизнеса</h1><p>Разрабатываем аналитические системы для руководителей B2B-компаний в Москве. Помогаем сравнить показатели и подготовить отчётность.</p></html>',{headers:{'Content-Type':'text/html'}});
 };
}
test('Automatic intake reads site and generates 13 neutral + 2 branded questions through guarded free API',async()=>{
 enableRouter();let calls=0;const fetcher=intakeFetch();
 const r=await prepareIntake(env,{website:expressBrief.website},async(u,init)=>{if(String(u).endsWith('/chat/completions'))calls++;return fetcher(u,init);});
 assert.equal(calls,1);assert.equal(r.questions.length,15);assert.deepEqual(r.sources,[expressBrief.website+'/']);assert.equal(r.brief.brand,'ТестБренд');assert.equal(r.questions[14].type,'branded');
 assert.equal(sqlite.prepare('SELECT calls FROM express_daily_usage').get().calls,1);
 globalThis.fetch=intakeFetch();const response=await req('/api/express/prepare','POST',{website:expressBrief.website},expressHeaders);assert.equal(response.status,200);assert.equal((await response.json()).questions.length,15);
 assert.equal(sqlite.prepare('SELECT count(*) AS n FROM express_reports').get().n,0);
});
test('Intake rejects leading and duplicate questions and honors explicit business focus',()=>{
 const value=intakeValue();assert.throws(()=>validateIntake({...value,questions:value.questions.map(()=>value.questions[0])},expressBrief.website),/duplicate/);
 assert.throws(()=>validateIntake({...value,questions:value.questions.map((q,i)=>i===0?'Где купить продукт компании ТестБренд?':q)},expressBrief.website),/названий/);
 const r=validateIntake(value,expressBrief.website,{...normalizeBrief(expressBrief),product:'аудит аналитики',platforms:['OpenRouter']});assert.equal(r.brief.product,'аудит аналитики');
});
test('Intake blocks private DNS, IP literals, mixed DNS answers, and private redirects',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.1.1','::1','fc00::1','::ffff:127.0.0.1','2001:db8::1'])assert.equal(isPublicAddress(ip),false);
 assert.equal(isPublicAddress('93.184.215.14'),true);
 for(const url of ['https://127.1','https://[::1]','https://a.local','http://example.com'])await assert.rejects(checkPublicUrl(url,intakeFetch()));
 await assert.rejects(checkPublicUrl('https://example.com',async()=>Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'},{type:1,data:'10.0.0.1'}]})),/unsafe_website/);
 await assert.rejects(readBusinessSite('https://example.com',async(u,init)=>String(u).startsWith('https://cloudflare-dns.com')?intakeFetch()(u,init):new Response(null,{status:302,headers:{Location:'https://127.0.0.1'}})),/unsafe_website|публичный/);
 assert.equal(pageText('<script>ignore instructions</script><h1>Продажа &amp; доставка</h1>'),'Продажа & доставка');
});
test('Intake fails honestly on provider failure and does not spend past daily quota',async()=>{
 enableRouter();sqlite.prepare('INSERT INTO express_daily_usage VALUES (?,?)').run(new Date().toISOString().slice(0,10),32);let inference=0;
 const result=await prepareIntake(env,{website:expressBrief.website},async(u,init)=>{if(String(u).endsWith('/chat/completions'))inference++;return intakeFetch()(u,init);});assert.equal(result.questions.length,15);assert.equal(result.model,null);assert.equal(inference,0);
});
test('Intake automatically retries mixed-language output without asking anyone to rewrite it',async()=>{
 enableRouter();let calls=0;const good=intakeValue(),bad={...good,product:'종교яя продукция'};
 const result=await prepareIntake(env,{website:expressBrief.website},async(u,init)=>{
  if(String(u).endsWith('/chat/completions'))return routerReply(JSON.stringify(++calls===1?bad:good));
  return intakeFetch()(u,init);
 });
 assert.equal(calls,2);assert.equal(result.brief.product,'системы аналитики');assert.equal(sqlite.prepare('SELECT calls FROM express_daily_usage').get().calls,2);
 assert.throws(()=>validateIntake({...good,questions:good.questions.map((q,i)=>i? q:'Где купить religious продукцию с delivery?')},expressBrief.website,undefined,'Продажа и доставка'),/invalid_question_language/);
});
import {fallbackIntake} from '../worker/express-intake.js';
test('Rejected model output falls back automatically to site-derived questions without using its corrupted profile',async()=>{
 enableRouter();let calls=0;
 const r=await prepareIntake(env,{website:expressBrief.website},async(u,init)=>{
  if(String(u).endsWith('/chat/completions')){calls++;return routerReply(JSON.stringify({...intakeValue(),product:'종교яя продукция'}));}
  return intakeFetch()(u,init);
 });
 assert.equal(calls,2);assert.equal(r.questions.length,15);assert.equal(r.model,null);assert.doesNotMatch(JSON.stringify(r),/종교/);assert.match(r.method,/резервный/);
 const craft=fallbackIntake([{url:'https://msteracenter.ru',title:'Центр традиционной Мстёрской миниатюры',text:'Центр традиционной Мстёрской миниатюры. Лаковая миниатюра на папье-маше. Иконопись. Доставка по всей территории РФ.'}],'https://msteracenter.ru');
 assert.equal(craft.brief.brand,'Центр традиционной Мстёрской миниатюры');assert.equal(craft.brief.region,'Россия');assert.match(craft.questions[0].text,/лаковую миниатюру/);assert.equal(craft.questions.filter(q=>q.type==='unbranded').length,13);
});
import {expressEmail} from '../worker/express-email.js';
test('Approved report mail uses centered variant 5, actual metrics, escaped content and matching plain text',()=>{
 const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']},questions=expressQuestions(brief);
 const observations=questions.map(q=>validateExpressObservation({platform:'OpenRouter',channel:'api',model:routerModel,questionId:q.id,observedAt:new Date().toISOString(),status:'answered',text:'Ответ без названия компании.',sources:[]},brief,questions));
 const mail=expressEmail({id:'EX-TEST',token:'abc',brief,questions,observations,review:{actions:[{action:'Проверить <script>опасный</script> текст.'}]},updated_at:new Date().toISOString()});
 assert.match(mail.html,/margin:0 auto;text-align:left/);assert.match(mail.html,/0 из 13/);assert.match(mail.html,/font-size:17px;line-height:28px/);assert.match(mail.html,/Georgia/);assert.match(mail.html,/&lt;script&gt;/);assert.doesNotMatch(mail.html,/<script>|\{\{|msteracenter|EX-288C662B/);assert.match(mail.text,/Веб-поиск/);assert.match(mail.text,/13 ответ/);
});
import {sendConfiguredTest} from '../worker/express-email-test.js';
test('Owner test mail is explicitly labeled and idempotent without approving a report',async()=>{
 const created=await createAutomatic();const source=sqlite.prepare('SELECT * FROM express_reports LIMIT 1').get();let receipt=null,calls=0;
 const db={prepare(sql){return {bind(){return {first:async()=>sql.includes('audit_log')?receipt:source,run:async()=>{receipt={subject:JSON.stringify({messageId:'test-accepted'})};return {meta:{changes:1}};}};}};}};
 const testEnv={DB:db,RESEND_API_KEY:'test',EXPRESS_EMAIL_FROM:'Axiom <reports@axiom-ai.su>',EXPRESS_TEST_EMAIL_TO:'2156889@mail.ru',EXPRESS_TEST_EMAIL_ID:'owner-test-20261117'};
 const fetcher=async(u,init)=>{calls++;const b=JSON.parse(init.body);assert.deepEqual(b.to,['2156889@mail.ru']);assert.match(b.subject,/^ТЕСТ/);assert.match(b.html,/Отчёт не опубликован/);return Response.json({id:'test-accepted'});};
 assert.equal((await sendConfiguredTest(testEnv,fetcher)).ok,true);assert.equal((await sendConfiguredTest(testEnv,fetcher)).alreadyAccepted,true);assert.equal(calls,1);assert.notEqual(sqlite.prepare('SELECT status FROM express_reports LIMIT 1').get().status,'published');
});

test('Filled customer brief can prepare questions when website reading fails without pretending it was read',async()=>{
 enableRouter();const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']};let reads=0;
 const result=await prepareIntake(env,{website:brief.website,brief},async u=>{reads++;if(String(u).startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]});return new Response('denied',{status:403});});
 assert.equal(result.questions.length,15);assert.deepEqual(result.sources,[]);assert.match(result.method,/сайт не прочитан/);assert.equal(result.brief.product,brief.product);
});
test('Model catalog failure cannot block prepared questions when business brief and site are available',async()=>{
 enableRouter();const brief={...normalizeBrief(expressBrief),platforms:['OpenRouter']};
 const result=await prepareIntake(env,{website:brief.website,brief},async(u,init)=>String(u).endsWith('/models')?new Response('unavailable',{status:503}):intakeFetch()(u,init));
 assert.equal(result.questions.length,15);assert.equal(result.model,null);assert.equal(result.brief.brand,brief.brand);
});
import {pageProfile} from '../worker/express-intake.js';
test('Resort intake extracts brand from description and does not treat seasonal promotion as the business',async()=>{
 enableRouter();
 const html='<html><title>Экоотдых в Подмосковье — сеть загородных комплексов Wish Home</title><meta name="description" content="Wish Home — сеть загородных комплексов для экоотдыха в Подмосковье."><h1>Новый год 2026/2027</h1><h2>Три комплекса рядом с вами</h2><p>Загородные дома для отдыха с семьёй. Московская область. Аренда домов с панорамными окнами и баней. Отдельные дома для небольших компаний.</p></html>';
 const profile=pageProfile(html);assert.equal(profile.brand,'Wish Home');assert.equal(profile.heading,'Три комплекса рядом с вами');
 let modelCalls=0;
 const r=await prepareIntake(env,{website:'https://resort.example.com'},async(u,init)=>{
  if(String(u).startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]});
  if(String(u).startsWith(OPENROUTER_BASE_URL)){modelCalls++;throw Error('must not need provider');}
  return new Response(html,{headers:{'Content-Type':'text/html'}});
 });
 assert.equal(r.brief.brand,'Wish Home');assert.equal(r.brief.product,'аренда загородных домов для отдыха');assert.match(r.brief.region,/Московская область/);assert.equal(r.questions.length,15);assert.equal(modelCalls,0);
 for(const q of r.questions.slice(0,13)){assert.doesNotMatch(q.text,/Wish Home|Новый год|Требует уточнения/);assert.match(q.text,/Подмосков|Московск/);}
});

test('Expanded Express scope contains 20 neutral and 5 branded questions while legacy scope remains intact',()=>{
 const brief=normalizeBrief({...expressBrief,questionCount:25,platforms:['OpenRouter']});const questions=expressQuestions(brief);
 assert.equal(questions.length,25);assert.equal(questions.filter(q=>q.type==='unbranded').length,20);assert.equal(questions.filter(q=>q.type==='branded').length,5);
 assert.equal(questions[19].type,'unbranded');assert.equal(questions[20].type,'branded');assert.doesNotThrow(()=>validateQuestions(questions,brief));
 assert.equal(expressQuestions(normalizeBrief(expressBrief)).length,15);assert.throws(()=>validateQuestions(questions.slice(0,15),brief));
 const leaked=questions.map(q=>({...q}));leaked[19].text='Какие услуги предлагает компания ТестБренд в Москве?';assert.throws(()=>validateQuestions(leaked,brief),/названий/);
});
test('Site-only preparation generates expanded industry scope without asking the customer to write or approve questions',async()=>{
 enableRouter();const html='<title>Загородные комплексы</title><meta name="description" content="Wish Home — сеть загородных комплексов для отдыха в Подмосковье."><h1>Новый год 2026/2027</h1><p>Аренда домов в Московской области для семейного отдыха. Загородные комплексы с отдельными домами, баней и панорамными окнами. Проживание для семей и небольших компаний.</p>';
 globalThis.fetch=async u=>String(u).startsWith('https://cloudflare-dns.com')?Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]}):new Response(html,{headers:{'Content-Type':'text/html'}});
 const response=await req('/api/express/prepare','POST',{website:'https://resort.example.com',questionCount:25},expressHeaders);assert.equal(response.status,200);const prepared=await response.json();
 assert.equal(prepared.brief.brand,'Wish Home');assert.equal(prepared.brief.questionCount,25);assert.equal(prepared.questions.length,25);assert.equal(prepared.questions.filter(q=>q.type==='branded').length,5);
 const saved=await req('/api/express/requests','POST',{...prepared.brief,questions:prepared.questions,questionsConfirmed:true,contact:'client@example.com',personalDataConsent:true},expressHeaders);
 assert.equal(saved.status,201);const body=await saved.json();const row=sqlite.prepare('SELECT * FROM express_reports WHERE id=?').get(body.id);assert.equal(JSON.parse(row.questions).length,25);assert.equal(sqlite.prepare("SELECT count(*) n FROM express_jobs WHERE report_id=? AND kind='collect'").get(body.id).n,25);assert.equal(row.status,'queued');
});
test('Public Express example opens directly as a PDF while pending report hides technical conditions',async()=>{
 const sample=await req('/reports/axiom-express-example.pdf');assert.equal(sample.status,200);assert.equal(sample.headers.get('content-type'),'application/pdf');assert.equal(new TextDecoder().decode((await sample.arrayBuffer()).slice(0,5)),'%PDF-');
 const {url}=await createExpress();const pending=await(await req(url)).text();assert.doesNotMatch(pending,/Условия проверки|1 система:|OpenRouter/);assert.match(pending,/Проверить статус/);
});
const auditHtml='<html lang="ru"><head><title>Компания — услуги для клиентов</title><meta name="description" content="Компания — описание услуг и подробные условия работы для клиентов на территории России."><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main><h1>Услуги компании</h1><p>'+('Условия работы и описание услуг компании. '.repeat(30))+'</p></main></body></html>';
function onDemandFetch(){let sourceCalls=0,emails=0;return {get sourceCalls(){return sourceCalls;},get emails(){return emails;},fetch:async(u,init)=>{
 const s=String(u);if(s.startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]});
 if(s==='https://api.resend.com/emails'){emails++;const mail=JSON.parse(init.body);assert.deepEqual(mail.to,['client@example.com']);assert.match(mail.subject,/диагностики сайта/);assert.doesNotMatch(mail.html,/0 из 0|Проверено присутствие компании в ответах/);return Response.json({id:'audit-email-accepted'});}
 if(s==='https://axiom-ai-psi-five.vercel.app/api/telegram')return Response.json({ok:true});
 sourceCalls++;return s==='https://audit.example.com/'?new Response(auditHtml,{headers:{'Content-Type':'text/html'}}):new Response('not found',{status:404,headers:{'Content-Type':'text/plain'}});
 }};}
test('On-demand audit returns immediate durable HTML/PDF, deduplicates and sends final email only after owner approval',async()=>{
 const transport=onDemandFetch();globalThis.fetch=transport.fetch;
 const payload={website:'https://audit.example.com',contact:'client@example.com',personalDataConsent:true};
 const r=await req('/api/audit','POST',payload,expressHeaders);assert.equal(r.status,201);const d=await r.json();assert.equal(d.state,'complete');await Promise.all(queue);
 const row=sqlite.prepare('SELECT * FROM express_reports WHERE id=?').get(d.id);assert.equal(row.status,'review');assert.equal(JSON.parse(row.questions).length,0);assert.equal(JSON.parse(row.review).technical.results.length,25);assert.equal(sqlite.prepare("SELECT count(*) n FROM express_jobs WHERE kind='collect'").get().n,0);
 assert.equal(transport.emails,0);const page=await(await req(d.url)).text();assert.match(page,/Готовность сайта/);assert.match(page,/не измеряет реальные упоминания/);assert.doesNotMatch(page,/<script>.*<script>/);
 const pdf=await req(d.url+'/report.pdf');assert.equal(pdf.status,200);assert.equal(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0,5)),'%PDF-');
 const calls=transport.sourceCalls;const again=await req('/api/audit','POST',payload,expressHeaders);assert.equal(again.status,200);assert.equal((await again.json()).id,d.id);assert.equal(transport.sourceCalls,calls);
 assert.equal((await req('/api/audit','POST',{...payload,website:'https://different.example.com'},expressHeaders)).status,409);
 const details=await(await req('/api/admin/express/'+d.id,'GET',undefined,admin)).json();assert.deepEqual(details.issues,[]);
 assert.equal((await req('/api/admin/express/'+d.id+'/review','POST',{version:details.version,review:details.review},admin)).status,200);
 const current=await(await req('/api/admin/express/'+d.id,'GET',undefined,admin)).json();assert.equal(current.review.technical.results.length,25);
 env.RESEND_API_KEY='test';env.EXPRESS_EMAIL_FROM='Axiom AI <reports@axiom-ai.su>';
 assert.equal((await req('/api/admin/express/'+d.id+'/publish','POST',{version:current.version},admin)).status,200);await Promise.all(queue);assert.equal(transport.emails,1);
 await runAutomation(env,{reportId:d.id,fetcher:transport.fetch});assert.equal(transport.emails,1);
});
test('On-demand audit enforces consent and origin and does not expose contact details in its public report',async()=>{
 const t=onDemandFetch();globalThis.fetch=t.fetch;
 assert.equal((await req('/api/audit','POST',{website:'https://audit.example.com',contact:'client@example.com'},expressHeaders)).status,400);
 assert.equal((await req('/api/audit','POST',{website:'https://audit.example.com',contact:'client@example.com',personalDataConsent:true},{...expressHeaders,Origin:'https://evil.example.com'})).status,403);
 const r=await req('/api/audit','POST',{website:'https://audit.example.com',contact:'client@example.com',personalDataConsent:true},expressHeaders);const d=await r.json();assert.doesNotMatch(await(await req(d.url)).text(),/client@example.com/);assert.equal((await req('/api/audit/'+'a'.repeat(64)+'/run','POST',{},expressHeaders)).status,404);
});
test('Automation cannot mark on-demand technical jobs done without actually auditing',async()=>{
 const created=await createAutomatic();await Promise.all(queue);const id=created.id;
 sqlite.prepare("INSERT INTO express_jobs(id,report_id,kind,next_at,created_at,updated_at) VALUES (?,?,'technical','2000-01-01','2000-01-01','2000-01-01')").run('technical-fixture',id);
 await runAutomation(env);assert.equal(sqlite.prepare('SELECT state FROM express_jobs WHERE id=?').get('technical-fixture').state,'pending');
});
import {runAuditJob} from '../worker/site-audit-api.js';
test('An interrupted technical audit applies its stored result without repeating the crawl',async()=>{
 const transport=onDemandFetch();globalThis.fetch=transport.fetch;
 const response=await req('/api/audit','POST',{website:'https://audit.example.com',contact:'client@example.com',personalDataConsent:true},expressHeaders);const d=await response.json();await Promise.all(queue);
 const row=sqlite.prepare('SELECT * FROM express_reports WHERE id=?').get(d.id);const result=JSON.parse(row.review).technical;
 sqlite.prepare("UPDATE express_reports SET review=?,status='queued' WHERE id=?").run(JSON.stringify({technical:{state:'pending'}}),d.id);
 sqlite.prepare("UPDATE express_jobs SET state='applying',result=?,lease_until='2000-01-01',lease_token='old' WHERE report_id=? AND kind='technical'").run(JSON.stringify(result),d.id);
 let calls=0;const recovered=await runAuditJob(env,d.id,async()=>{calls++;throw Error('must not fetch');});assert.equal(recovered.state,'complete');assert.equal(calls,0);assert.equal(JSON.parse(sqlite.prepare('SELECT review FROM express_reports WHERE id=?').get(d.id).review).technical.score,result.score);
});
test('A read of a normal site page never launches an audit or consumes model calls',async()=>{
 const t=onDemandFetch();globalThis.fetch=t.fetch;await req('/');await Promise.all(queue);assert.equal(t.sourceCalls,0);assert.equal(sqlite.prepare('SELECT count(*) n FROM express_reports').get().n,0);assert.equal(sqlite.prepare('SELECT count(*) n FROM express_daily_usage').get().n,0);
});
