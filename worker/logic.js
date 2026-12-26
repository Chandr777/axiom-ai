export function validateLead(b) {
  if (!b || typeof b !== "object" || Array.isArray(b))
    throw Error("Некорректная заявка.");
  if (b.personalDataConsent !== true)
    throw Error("Подтвердите согласие на обработку данных.");
  const company = typeof b.company === "string" ? b.company.trim() : "";
  const contact = typeof b.contact === "string" ? b.contact.trim() : "";
  const value = typeof b.website === "string" ? b.website.trim() : "";
  if (
    !company ||
    company.length > 120 ||
    contact.length > 254 ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(contact) ||
    value.length > 300
  )
    throw Error("Проверьте название компании, домен и email.");
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    throw Error("Укажите корректный домен сайта.");
  }
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    !u.hostname.includes(".") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) ||
    u.hostname.includes(":") ||
    /\.(local|internal|localhost|test|invalid)$/.test(u.hostname)
  )
    throw Error("Укажите публичный домен сайта, например example.ru.");
  return { company, contact, website: u.origin };
}
export function summarize(items) {
  const groups = {};
  for (const o of items) {
    const key = [
      o.platform,
      o.channel,
      o.type,
      o.region || "unknown",
      o.language || "ru",
      o.querySet || "unspecified",
    ].join(" / ");
    const g = (groups[key] ||= {
      key,
      type: o.type,
      valid: 0,
      mentions: 0,
      citations: 0,
      recommendations: 0,
      errors: 0,
    });
    if (o.status !== "answered") {
      g.errors++;
      continue;
    }
    g.valid++;
    g.mentions += o.mentioned === true ? 1 : 0;
    g.citations += o.cited === true ? 1 : 0;
    g.recommendations +=
      o.recommended === true && o.type === "unbranded" ? 1 : 0;
  }
  return Object.values(groups);
}
export function validateObservation(o) {
  if (
    !o ||
    typeof o !== "object" ||
    typeof o.query !== "string" ||
    !o.query.trim() ||
    o.query.length > 2000 ||
    typeof o.platform !== "string" ||
    o.platform.length > 100 ||
    !["answered", "error"].includes(o.status) ||
    !["branded", "unbranded"].includes(o.type) ||
    !["interface", "api"].includes(o.channel) ||
    !Number.isFinite(Date.parse(o.observedAt))
  )
    throw Error(
      "Проверьте обязательные поля наблюдения и канал interface/api.",
    );
  if (
    o.status === "answered" &&
    (typeof o.answer !== "string" || !o.answer.trim())
  )
    throw Error("Выполненное наблюдение должно содержать полный ответ.");
  if ((o.answer || "").length > 100000) throw Error("Ответ слишком большой.");
  if (
    o.sources &&
    (!Array.isArray(o.sources) ||
      o.sources.length > 100 ||
      o.sources.some((s) => {
        try {
          return new URL(s).protocol !== "https:";
        } catch {
          return true;
        }
      }))
  )
    throw Error("Источники должны быть массивом HTTPS-адресов.");
  return {
    ...o,
    query: o.query.trim(),
    platform: o.platform.trim(),
    sources: o.sources || [],
    mentioned: o.mentioned === true,
    cited: o.cited === true,
    recommended: o.recommended === true,
  };
}
export function escapeHtml(v) {
  return String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
