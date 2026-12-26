import { readFile, writeFile } from "node:fs/promises";
import {
  summarizeAnswers,
  sourceFrequency,
  compareAvailability,
} from "../src/reportAnalytics.js";
const read = async (name) =>
  JSON.parse(await readFile("public/research/" + name, "utf8"));
const study = JSON.parse(await readFile("private/geo-ai-pilot-v1-chatgpt.json", "utf8"));
const labels = JSON.parse(await readFile("private/source-labels.json", "utf8"));
function alias(host) {
  if (!Object.hasOwn(labels, host)) throw Error("Unclassified research source");
  return labels[host];
}
// Editorial summaries only. Never copy free-form answers, titles or URLs into public data.
const summaries = {
  "Q1-1": "Модель предложила искать команды, которые занимаются видимостью в ответах нейросетей. В списке были Агентство А и Агентство Б.",
  "Q1-2": "Модель выделила семь агентств для продвижения в ответах ИИ. Среди источников повторились сайты из первого замера.",
  "Q2-1": "При выборе аудитора для B2B модель предложила проверить, умеет ли команда измерять рекомендации компании в ответах на вопросы потенциальных покупателей.",
  "Q2-2": "Модель выделила три результата аудита — замер видимости, объяснение причин отсутствия бренда и техническое задание на исправления.",
  "Q3-1": "В подборке материалов о стоимости продвижения обсуждались различия в ценах, состав работ и экономика проектов.",
  "Q3-2": "Модель назвала ориентировочный диапазон от 45 000 до 300 000 ₽ в месяц. Это оценка из ответа за ноябрь 2026 года, а не подтверждённая рыночная статистика.",
  "Q4-1": "В ответе о мониторинге упоминались два типа поставщиков. Для сравнения модель рассматривала, как они отслеживают присутствие брендов в разных нейросетях.",
  "Q4-2": "Модель описала инструменты, которые отслеживают упоминания бренда в нескольких системах и помогают сравнить ответы на одинаковые вопросы.",
  "Q5-1": "Для B2B модель предложила запросить подтверждённые результаты продвижения в ответах ИИ. Одного упоминания GEO в перечне услуг для выбора подрядчика недостаточно.",
  "Q5-2": "В числе критериев выбора модель указала опыт работы со сложными B2B-продуктами и подтверждённые результаты в ChatGPT и Алисе.",
  "Q6-1": "Название Axiom AI и домен уже были в вопросе. Модель упомянула бренд, но не смогла уверенно подтвердить принадлежность сайта и опубликованные тарифы.",
  "Q6-2": "Модель обнаружила похожие названия и отдельно отметила, что совпадение имён не подтверждает связь между компаниями."
};
const observations = study.observations.map(o => {
  const id = o.queryId + "-" + o.repeat;
  const snippet = summaries[id];
  if (!snippet) throw Error("Missing public summary: " + id);
  const sources = o.displayedSources.map(s => ({
    host: alias(new URL(s.url).hostname.replace(/^www\./, ""))
  }));
  return {id, queryId:o.queryId, query:o.query, type:o.queryType, repeat:o.repeat,
    status:o.status, mentions:o.brandMention, cited:o.domainCitation,
    observedAt:o.startedAt, snippet, sources};
});
const archive = {
  studyId: study.studyId, summary: study.summary,
  note: "Редакционные пересказы. Имена и адреса сторонних источников заменены условными обозначениями.",
  observations: observations.map(o => {
    const names = [...new Set(o.sources.map(s => s.host))];
    return {...o, summary: o.snippet + "\n\nВ ответе показано ссылок: " + o.sources.length +
      ". Уникальных доменов: " + names.length + ".\n\nИсточники: " + names.join(", ") + "."};
  })
};
await writeFile("public/research/geo-ai-pilot-v1-public.json", JSON.stringify(archive,null,2)+"\n");
const before = await read("axiom-technical-baseline-2026-11-15.json");
const after = await read("axiom-technical-followup-2026-11-15.json");
const result = {
  studyId: study.studyId,
  period: study.summary.periodMoscow,
  planned: study.summary.planned,
  total: study.observations.filter((o) => o.status === "answered").length,
  unbranded: summarizeAnswers(study.observations, "unbranded"),
  branded: summarizeAnswers(study.observations, "branded"),
  sources: sourceFrequency(study.observations).map(({host, answers}) => ({host: alias(host), answers})),
  observations,
  technical: compareAvailability(before, after),
};
await writeFile(
  "src/content/report-evidence.json",
  JSON.stringify(result, null, 2) + "\n",
);
const {branded, unbranded, technical} = result;
await writeFile("src/content/report-summary.json", JSON.stringify({
  branded, unbranded, technical: technical.map(({path, recovered}) => ({path, recovered}))
}, null, 2) + "\n");
console.log(
  `Report evidence: ${result.total} answers, ${result.technical.length} matching URLs.`,
);
