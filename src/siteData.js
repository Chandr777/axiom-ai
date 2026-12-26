import { offers } from './observatoryData.js'
import { articles } from './content/articles.js'
import { serviceCatalog, servicePath, serviceContentSources } from './content/serviceCatalog.js'

export const baseUrl = 'https://www.axiom-ai.su'
export const brandDescription = 'Axiom AI (axiom-ai.su), GEO-агентство'
export const organizationId = `${baseUrl}/#organization`

const routes = [
  ['/', 'Главная', 'GEO-продвижение и AEO — Axiom AI (axiom-ai.su)', 'Технический аудит, контент и измерение видимости бренда в ChatGPT, Claude и Perplexity. Услуги GEO-агентства Axiom AI (axiom-ai.su).', 'Home', 'Axiom AI (axiom-ai.su) — GEO and AEO agency', 'Technical audits, answer-focused content and transparent AI visibility measurement.', 'src/App.jsx'],
  ['/services', 'Услуги', 'Услуги GEO-продвижения и AEO — Axiom AI (axiom-ai.su)', 'GEO-аудит, согласованное описание компании, контент для ответов и мониторинг AI-видимости: состав работ и примеры передаваемых материалов.', 'Services', 'GEO and AEO services — Axiom AI (axiom-ai.su)', 'Technical accessibility, entity consistency, answer-focused content and AI visibility monitoring.', 'src/Services.jsx'],
  ['/methodology', 'Методология', 'Методология GEO/AEO — Axiom AI (axiom-ai.su)', 'Диагностика, внедрение и повторяемое измерение упоминаний, цитирований и точности фактов.', 'Methodology', 'GEO and AEO methodology — Axiom AI (axiom-ai.su)', 'A repeatable audit, implementation and measurement process with explicit limitations.', 'src/Methodology.jsx'],
  ['/cases', 'Кейсы', 'Проверяемые кейсы GEO — Axiom AI (axiom-ai.su)', 'Внутренний технический кейс axiom-ai.su с исходными HTTP-проверками и ограничениями выводов.', 'Case studies', 'Evidence-based GEO case studies — Axiom AI (axiom-ai.su)', 'An internal technical audit of axiom-ai.su with downloadable observations and clear limitations.', 'src/Cases.jsx'],
  ['/pricing', 'Цены', 'Цены на GEO и AEO в рублях — Axiom AI (axiom-ai.su)', 'Express — 0 ₽, Strategy — 80 000 ₽ за проект, Growth — 160 000 ₽ в месяц. Состав и условия услуг.', 'Pricing', 'GEO and AEO pricing in RUB — Axiom AI (axiom-ai.su)', 'Express: RUB 0. Strategy: RUB 80,000 per project. Growth: RUB 160,000 per month.', 'src/Pricing.jsx'],
  ['/faq', 'Вопросы и ответы', 'Вопросы о GEO и AEO — Axiom AI (axiom-ai.su)', 'Ответы о краулерах, llms.txt, Schema.org, индексации и измерении видимости в ответах ИИ.', 'FAQ', 'GEO and AEO FAQ — Axiom AI (axiom-ai.su)', 'Answers about search crawlers, llms.txt, structured data and AI visibility measurement.', 'src/FAQ.jsx'],
  ['/glossary', 'Глоссарий', 'Глоссарий GEO и AEO — Axiom AI (axiom-ai.su)', 'Определения GEO, AEO, LLM, RAG, JSON-LD, Mention Rate, Citation Rate и Share of Voice.', 'Glossary', 'GEO and AEO glossary — Axiom AI (axiom-ai.su)', 'Definitions of GEO, AEO, LLM, RAG, JSON-LD, Mention Rate, Citation Rate and Share of Voice.', 'src/Glossary.jsx'],
  ['/about', 'О компании', 'О GEO-агентстве Axiom AI (axiom-ai.su)', 'Специализация, принципы работы и проверяемые материалы GEO-агентства Axiom AI (axiom-ai.su).', 'About', 'About the GEO agency Axiom AI (axiom-ai.su)', 'Our services, evidence standards, publishing principles and official contact details.', 'src/Company.jsx'],
  ['/contacts', 'Контакты', 'Контакты Axiom AI (axiom-ai.su), GEO-агентства', 'Связь с GEO-агентством Axiom AI (axiom-ai.su): info@axiom-ai.su и форма заявки на аудит.', 'Contact', 'Contact Axiom AI (axiom-ai.su), GEO agency', 'Contact info@axiom-ai.su to discuss an audit, service scope or a published research finding.', 'src/Company.jsx'],
  ['/blog', 'Исследования и статьи', 'Исследования GEO и AEO — Axiom AI (axiom-ai.su)', 'Практические статьи о доступности сайта для AI-поиска и воспроизводимом измерении цитирований.', 'Research and articles', 'GEO and AEO research — Axiom AI (axiom-ai.su)', 'Practical articles on crawl accessibility and reproducible AI citation measurement.', 'src/Blog.jsx'],
  ['/cases/axiom-technical-audit', 'Технический аудит axiom-ai.su', 'Кейс: технический аудит axiom-ai.su — Axiom AI', 'До и после: из 17 адресов HTTP 200 получили сначала 11, после исправлений — все 17. Обе выборки, методика и ограничения.', 'Technical audit of axiom-ai.su', 'Case study: technical audit of axiom-ai.su — Axiom AI', 'A repeatable 17-URL audit: HTTP 200 responses increased from 11 to 17. Downloadable before/after HTTP observations and limitations.', 'src/ResearchCase.jsx'],
]

export const pages = routes.flatMap(([path, label, title, description, enLabel, enTitle, enDescription, source]) => [
  { path, label, title, description, lang: 'ru', alternate: path === '/' ? '/en' : `/en${path}`, sources: source === 'src/ResearchCase.jsx' ? [source, 'src/content/technical-followup.json'] : [source] },
  { path: path === '/' ? '/en' : `/en${path}`, label: enLabel, title: enTitle, description: enDescription, lang: 'en', alternate: path, sources: ['src/EnglishPage.jsx'] },
])

for (const service of serviceCatalog) {
  for (const lang of ['ru', 'en']) pages.push({ path: servicePath(service.slug, lang), label: service[lang].label, title: service[lang].title, description: service[lang].description, lang, alternate: servicePath(service.slug, lang === 'ru' ? 'en' : 'ru'), serviceId: service.slug, sources: ['src/ServiceDetail.jsx', `src/content/services/${service.slug}.js`, `public${service.artifact}`] })
}
for (const page of pages) {
  if (['/', '/services', '/en/services'].includes(page.path)) page.sources.push('src/ServiceCards.jsx', ...serviceContentSources)
}

for (const article of articles) pages.push({ path: `/blog/${article.slug}`, label: article.title, title: article.seoTitle || `${article.title} — Axiom AI`, description: article.description, lang: 'ru', sources: ['src/content/articles.js', 'src/Blog.jsx'] })

pages.push({ path: '/research/ai-visibility-pilot', label: 'Исследование AI-видимости', title: 'Исследование AI-видимости: первичный срез — Axiom AI', description: 'Протокол и первичный срез ChatGPT Search: фиксированные вопросы, повторы, обезличенные пересказы и источники. Ограничения доступа к Яндексу с Алисой и Perplexity.', lang: 'ru', sources: ['src/VisibilityStudy.jsx', 'src/content/geo-ai-pilot-v1.json', 'src/content/visibility-results.json'] })
pages.push({ path: '/research', label: 'Исследования', title: 'Исследования GEO и видимости в ИИ — Axiom AI', description: 'Исследования Axiom AI: индексация 40 из 41 URL в Google, проверка технической доступности, протокол AI-видимости и открытые данные.', lang: 'ru', sources: ['src/ResearchHub.jsx', 'src/content/visibility-results.json', 'src/content/technical-followup.json', 'public/research/indexing-observations-2026-12-20.json'] })

for (const [path, label, title, source] of [
  ['/privacy', 'Конфиденциальность', 'Политика обработки персональных данных', 'src/Privacy.jsx'],
  ['/consent', 'Согласие на обработку', 'Согласие на обработку персональных данных', 'src/Consent.jsx'],
  ['/terms', 'Правила сайта', 'Правила использования сайта', 'src/SiteTerms.jsx'],
]) pages.push({ path, label, title: `${title} — Axiom AI`, description: `${title} на сайте GEO-агентства Axiom AI (axiom-ai.su).`, lang: 'ru', sources: [source] })

for (const page of pages) {
  if (page.sources.some(source => ['src/Company.jsx', 'src/Privacy.jsx', 'src/Consent.jsx', 'src/SiteTerms.jsx', 'src/EnglishPage.jsx'].includes(source))) page.sources.push('src/companyIdentity.js')
}

export function getPage(path) { return pages.find(page => page.path === path) }

export function languageAlternates(page) {
  if (!page?.alternate) return []
  const ru = page.lang === 'ru' ? page.path : page.alternate
  const en = page.lang === 'en' ? page.path : page.alternate
  return [{ lang: 'ru', path: ru }, { lang: 'en', path: en }, { lang: 'x-default', path: ru }]
}

export function breadcrumbItems(page) {
  if (!page || ['/', '/en'].includes(page.path)) return []
  const en = page.lang === 'en'
  const items = [{ name: en ? 'Home' : 'Главная', path: en ? '/en' : '/' }]
  const parent = page.path.slice(0, page.path.lastIndexOf('/'))
  if (parent && !['/en'].includes(parent)) {
    const entry = getPage(parent)
    if (entry) items.push({ name: entry.label, path: entry.path })
  }
  return [...items, { name: page.label, path: page.path }]
}

export const plans = offers.map(p=>({
 id:p.id,name:p.name,
 min:p.min,max:p.max,ru:p.period,en:p.id==='free'?'One-time report':p.id==='pro'?'One-time project':'Per month / minimum six-month contract'
}))

pages.push(...[{path:'/demo',label:'Демонстрация',title:'Интерактивный пример AI-видимости — Axiom AI',description:'Образец отчёта с иллюстративными данными. Ответы, источники и план действий.'},{path:'/report',label:'Реальные отчёты',title:'Реальные GEO-отчёты и интерактивные примеры — Axiom AI',description:'Отчёты Axiom AI: AI-ответы с источниками и технический аудит до и после. Сравните результаты, скачайте PDF и подготовьте вопросы для аудита.'}].map(p=>({...p,lang:'ru',sources:['src/Observatory.jsx']})))

pages.push({path:'/admin',label:'Рабочее пространство',title:'Рабочее пространство — Axiom AI',description:'Управление заявками, публикациями и наблюдениями.',lang:'ru',private:true,sources:['src/Admin.jsx']})

for (const page of pages) { if (page.path === '/' || page.path === '/report') page.sources.push('src/ReportWidgets.jsx','src/reportAnalytics.js',...(page.path === '/' ? ['src/content/report-summary.json'] : ['src/Reports.jsx','src/content/report-evidence.json'])); }

for (const page of pages) { if (page.path === '/' || page.path === '/report') page.sources.push('src/InteractiveMotion.jsx','src/interactionLogic.js'); }

pages.push({path:"/express",label:"Express",title:"Бесплатный персональный отчёт Express — Axiom AI",description:"Бесплатная диагностика сайта Express. Отчёт по 25 техническим проверкам и три приоритетных действия. Итоговое письмо после проверки аналитиком.",lang:"ru",sources:["src/Express.jsx","src/expressLogic.js"]});
