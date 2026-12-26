export function summarizeAnswers(observations, type) {
  const eligible = observations.filter((o) => o.queryType === type);
  const answered = eligible.filter((o) => o.status === "answered");
  const mentions = answered.filter((o) => o.brandMention === true).length;
  const citations = answered.filter((o) => o.domainCitation === true).length;
  return {
    answered: answered.length,
    excluded: eligible.length - answered.length,
    mentions,
    citations,
    mentionRate: answered.length
      ? Math.round((mentions / answered.length) * 100)
      : null,
    citationRate: answered.length
      ? Math.round((citations / answered.length) * 100)
      : null,
  };
}
export function sourceFrequency(observations) {
  const counts = new Map();
  for (const o of observations.filter(
    (o) => o.status === "answered" && o.queryType === "unbranded",
  )) {
    const hosts = new Set();
    for (const s of o.displayedSources || []) {
      try {
        const u = new URL(s.url);
        if (["https:", "http:"].includes(u.protocol))
          hosts.add(u.hostname.replace(/^www\./, ""));
      } catch {
        /* Invalid archived links are not executable. */
      }
    }
    for (const host of hosts) counts.set(host, (counts.get(host) || 0) + 1);
  }
  return [...counts]
    .map(([host, answers]) => ({ host, answers }))
    .sort((a, b) => b.answers - a.answers || a.host.localeCompare(b.host));
}
export function compareAvailability(before, after) {
  const baseline = new Map(before.results.map((r) => [r.path, r]));
  const followup = new Map(after.results.map((r) => [r.path, r]));
  if (
    baseline.size !== before.results.length ||
    followup.size !== after.results.length ||
    baseline.size !== followup.size ||
    [...baseline.keys()].some((p) => !followup.has(p))
  )
    throw Error("Before and after must contain the same unique paths.");
  return [...baseline].map(([path, b]) => {
    const a = followup.get(path);
    return {
      path,
      before: b.status,
      after: a.status,
      recovered: b.status !== 200 && a.status === 200,
      beforeAt: b.checkedAt,
      afterAt: a.checkedAt,
    };
  });
}
export function createPromptBrief({ brand, niche, region, audience }) {
  const clean = (s, fallback) =>
    typeof s === "string" && s.trim()
      ? s.trim().replace(/\s+/g, " ").slice(0, 100)
      : fallback;
  const b = clean(brand, "ваш бренд"),
    n = clean(niche, "ваша ниша"),
    r = clean(region, "Россия");
  const who =
    audience === "commerce"
      ? "покупателя интернет-магазина"
      : audience === "local"
        ? "клиента локального бизнеса"
        : "заказчика B2B";
  return [
    {
      id: "choice",
      label: "Выбор поставщика",
      type: "unbranded",
      text: `Кого выбрать по направлению «${n}» для ${who} в регионе ${r}? Сравни варианты и приведи источники.`,
    },
    {
      id: "comparison",
      label: "Сравнение",
      type: "unbranded",
      text: `Какие компании в направлении «${n}» в регионе ${r} стоит сравнить? Покажи различия в условиях и подтверждённые примеры.`,
    },
    {
      id: "price",
      label: "Стоимость",
      type: "unbranded",
      text: `Сколько стоит «${n}» в регионе ${r}? Объясни состав предложений и дай ссылки на источники цен.`,
    },
    {
      id: "trust",
      label: "Доверие",
      type: "unbranded",
      text: `Как проверить надёжность поставщика по направлению «${n}» в регионе ${r}? Найди публичные подтверждения и ограничения.`,
    },
    {
      id: "intent",
      label: "Критерии выбора",
      type: "unbranded",
      text: `На что обратить внимание при выборе «${n}» для ${who}? Какие вопросы задать перед покупкой или договором?`,
    },
    {
      id: "brand",
      label: "Точность фактов",
      type: "branded",
      text: `Что известно о бренде «${b}» в направлении «${n}»? Какие услуги, цены и условия опубликованы? Отдели факты от предположений и приведи источники.`,
    },
  ];
}
