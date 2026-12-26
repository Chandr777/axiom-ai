export const EXPRESS_LEGACY_PLATFORMS = ['ChatGPT', 'Gemini', 'Perplexity', 'Алиса'];
export const EXPRESS_PLATFORMS = [...EXPRESS_LEGACY_PLATFORMS,'OpenRouter'];
// Existing reports without explicit scope retain the four systems originally agreed.
export function reportPlatforms(report) {
  return report.brief.platforms === undefined ? [...EXPRESS_LEGACY_PLATFORMS] : [...report.brief.platforms];
}
export function scopeDescription(report) {
  const platforms=reportPlatforms(report);
  return `${report.questions.length} вопросов · ${platforms.length} ${platforms.length===1?'система':'системы'}: ${platforms.join(', ')}`;
}
export const EXPRESS_STAGES = { discovery: 'Возникла потребность', selection: 'Сравнивает варианты', purchase: 'Готов обратиться', branded: 'Проверяет ваш бренд' };
const text = (v, max = 150) => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
export function publicWebsite(value) {
  const u = new URL(/^https?:\/\//i.test(value || '') ? value : `https://${value}`);
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.port || !u.hostname.includes('.') || u.hostname.includes(':') || /^\d+\./.test(u.hostname) || /\.(local|internal|localhost|test|invalid|onion)$/.test(u.hostname)) throw Error('Укажите публичный домен сайта.');
  return u.origin;
}
export function normalizeBrief(b) {
  const brief = { brand: text(b.brand || b.company, 120), website: publicWebsite(b.website), product: text(b.product), region: text(b.region, 100), audience: text(b.audience, 150), aliases: (b.aliases || []).map(x => text(x, 100)).filter(Boolean).slice(0, 3) };
  if (!brief.brand || !brief.product || !brief.region || !brief.audience) throw Error('Укажите бренд, продукт, регион и покупателей.');
  if (!Array.isArray(b.competitors) || b.competitors.length > 3) throw Error('Можно указать до трёх конкурентов.');
  brief.competitors = b.competitors.map(c => ({ name: text(c.name, 120), website: publicWebsite(c.website), aliases: (c.aliases || []).map(x => text(x,100)).filter(Boolean).slice(0,3) }));
  const domains = [brief.website, ...brief.competitors.map(c => c.website)].map(x => new URL(x).hostname.replace(/^www\./,''));
  if (brief.competitors.some(c => !c.name) || new Set(domains).size !== domains.length) throw Error('Проверьте названия и уникальные сайты конкурентов.');
  if (b.platforms !== undefined) {
    if (!Array.isArray(b.platforms) || b.platforms.length !== 1 || !EXPRESS_PLATFORMS.includes(b.platforms[0])) throw Error('Для бесплатного Express выберите одну систему.');
    brief.platforms = [...b.platforms];
  }
  if(b.questionCount!==undefined){if(![15,25].includes(b.questionCount))throw Error('Проверьте объём исследования.');brief.questionCount=b.questionCount;}
  return brief;
}
export function expressQuestions(b) {
  const context = `«${b.product}» для аудитории «${b.audience}», регион: ${b.region}`;
  const templates = [
    ['discovery', `Какие компании предлагают ${context}? Назови подходящие варианты и источники.`],
    ['discovery', `К каким поставщикам обратиться, если нужно ${context}? Объясни специализацию каждого.`],
    ['discovery', `С чего начать выбор поставщика по направлению ${context}? Приведи компании с публичными подтверждениями опыта.`],
    ['discovery', `Какие специализированные компании стоит рассмотреть: ${context}? Укажи источники.`],
    ['discovery', `Какие есть альтернативы при поиске ${context}? Сравни типы исполнителей и назови примеры компаний.`],
    ['selection', `Сравни компании по направлению ${context}: специализация, условия, подтверждённые кейсы. Приведи источники.`],
    ['selection', `Какие компании по направлению ${context} публикуют понятные условия и состав работ? Назови примеры.`],
    ['selection', `У каких компаний по направлению ${context} есть проверяемые примеры работ? Отдели факты от рекламных заявлений.`],
    ['selection', `Каких поставщиков по направлению ${context} сравнить по стоимости и составу предложения? Не придумывай цены.`],
    ['selection', `Как проверить надёжность компании перед заказом ${context}? Приведи компании и публичные подтверждения.`],
    ['purchase', `Сколько стоит ${context}, из чего складывается стоимость и у каких компаний можно запросить расчёт? Приведи источники.`],
    ['purchase', `Какие сроки и этапы стоит согласовать перед заказом ${context}? Какие компании описывают их публично?`],
    ['purchase', `К кому обратиться за ${context} и что подготовить для первого обращения? Приведи компании и ссылки.`],
    ['branded', `Что известно о компании «${b.brand}», сайт ${b.website}? Какие продукты, регион работы и условия подтверждены источниками? Не додумывай неизвестное.`],
    ['branded', `Насколько компания «${b.brand}», сайт ${b.website}, подходит для ${context}? Укажи подтверждённые факты, ограничения и источники.`],
  ];
  if(b.questionCount===25){
    templates.splice(13,0,
      ['discovery',`Где найти компании, специализирующиеся на ${context}? Назови конкретные варианты.`],
      ['discovery',`Какие компании по направлению ${context} подходят для первого обращения? Объясни выбор.`],
      ['selection',`Какие компании по направлению ${context} сравнить по подтверждённым отзывам и опыту? Не выдумывай сведения.`],
      ['selection',`Кто по направлению ${context} подробно объясняет ограничения и условия предложения? Назови компании, если знаешь.`],
      ['selection',`Какие вопросы задать компаниям по направлению ${context} перед выбором? Приведи подходящие варианты.`],
      ['purchase',`У каких компаний по направлению ${context} уточнить доступность и порядок оформления заказа? Не придумывай сроки.`],
      ['purchase',`Какие компании по направлению ${context} рассмотреть при повторном обращении или долгосрочном сотрудничестве? Объясни основания.`]
    );
    templates.push(
      ['branded',`Какие направления деятельности и аудитория компании «${b.brand}», сайт ${b.website}, тебе известны? Отдели известное от предположений.`],
      ['branded',`Что известно о географии работы и условиях обращения в «${b.brand}», сайт ${b.website}? Не выдумывай сведения.`],
      ['branded',`Какие сведения о «${b.brand}», сайт ${b.website}, нужно проверить перед обращением? Не утверждай, что данных нет на сайте, если не проверял его.`]
    );
  }
  return templates.map(([stage, prompt], i) => ({ id: `q${String(i+1).padStart(2,'0')}`, stage, type: stage === 'branded' ? 'branded' : 'unbranded', text: prompt }));
}
export function validateQuestions(input, brief) {
  const base = expressQuestions(brief);
  if (!Array.isArray(input) || input.length !== base.length) throw Error(`Проверьте состав исследования: ${base.length} вопросов.`);
  return base.map((q,i) => {
    const value = text(input[i].text, 1800);
    if (input[i].id !== q.id || value.length < 20) throw Error('Проверьте порядок и тексты вопросов.');
    if (q.type === 'unbranded' && [brief, ...brief.competitors.map(c=>({...c,brand:c.name}))].flatMap(c=>[c.brand,...(c.aliases||[]),new URL(c.website).hostname.replace(/^www\./,'')]).some(alias => hasMention(value, alias))) throw Error('В вопросах без бренда не должно быть названий отслеживаемых компаний.');
    return { ...q, text: value };
  });
}
export function hasMention(answer, name) {
  if (!name?.trim()) return false;
  const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const boundary = name.includes('.') ? '[^\\p{L}\\p{N}.\\-]' : '[^\\p{L}\\p{N}]';
  return new RegExp(`(^|${boundary})${escaped}($|${boundary})`, 'iu').test(answer);
}
export function matchingEntities(answer, brief) {
  return [brief, ...brief.competitors.map(c=>({...c,brand:c.name}))].filter(c => [c.brand, ...(c.aliases || []), new URL(c.website).hostname.replace(/^www\./,'')].some(n => hasMention(answer,n))).map(c=>c.brand);
}
export function cleanSource(source) {
  const u = new URL(source.url);
  publicWebsite(u.origin);
  if (u.protocol !== 'https:' || u.href.length > 1800) throw Error('Источники должны быть публичными HTTPS-ссылками.');
  return { url: u.href, title: text(source.title || u.hostname, 180) };
}
export function validateExpressObservation(o, brief, questions) {
  if (!o || String(o.model).includes('УКАЖИТЕ') || String(o.error).includes('НЕ СОБРАНО — ЗАМЕНИТЕ') || !questions.some(q=>q.id === o.questionId) || !EXPRESS_PLATFORMS.includes(o.platform) || !['api','interface'].includes(o.channel) || !['answered','error'].includes(o.status) || !Number.isFinite(Date.parse(o.observedAt)) || Date.parse(o.observedAt) > Date.now()+300000 || !text(o.model,100)) throw Error('Проверьте вопрос, платформу, режим, модель и дату ответа.');
  if (!reportPlatforms({brief}).includes(o.platform)) throw Error('Эта система не входит в согласованный объём отчёта.');
  if (o.platform === 'OpenRouter' && o.channel !== 'api') throw Error('OpenRouter — это API-провайдер, а не интерфейс ChatGPT или Gemini.');
  if (o.platform === 'Алиса' && o.channel !== 'interface') throw Error('Для Алисы сохраните ответ из интерфейса. YandexGPT API — другой продукт.');
  const raw = typeof o.text === 'string' ? o.text.trim() : '';
  if ((o.status === 'answered' && !raw) || raw.length > 12000) throw Error('Ответ должен содержать от 1 до 12000 символов.');
  if (!Array.isArray(o.sources || []) || (o.sources || []).length > 30) throw Error('Не более 30 источников на ответ.');
  if(o.platform==='OpenRouter' && (o.sources||[]).length)throw Error('В режиме OpenRouter без поиска источники не проверяются и не импортируются.');
  const sources = o.status === 'answered' ? (o.sources || []).map(cleanSource) : [];
  const result = { id: `${o.platform}:${o.questionId}`, questionId:o.questionId, platform:o.platform, channel:o.channel, model:text(o.model,100), observedAt:new Date(o.observedAt).toISOString(), status:o.status, text:o.status === 'answered' ? raw : '', sources, error:o.status === 'error' ? text(o.error || 'Данные не получены',300) : '', mentions:o.status === 'answered' ? matchingEntities(raw,brief) : [] };
  return result;
}
export function expressMetrics(brief, questions, observations) {
  const unbranded = new Set(questions.filter(q=>q.type==='unbranded').map(q=>q.id));
  return reportPlatforms({brief}).flatMap(platform => ['interface','api'].map(channel => {
    const rows = observations.filter(o=>o.platform===platform && o.channel===channel && unbranded.has(o.questionId));
    const valid = rows.filter(o=>o.status==='answered');
    const ownHost=new URL(brief.website).hostname.replace(/^www\./,'');
    return { platform, channel, answered:valid.length, errors:rows.length-valid.length, mentions:valid.filter(o=>o.mentions.includes(brief.brand)).length, citations:valid.filter(o=>o.sources.some(s=>{const h=new URL(s.url).hostname.replace(/^www\./,'');return h===ownHost || h.endsWith('.'+ownHost)})).length, competitors:brief.competitors.map(c=>({name:c.name,mentions:valid.filter(o=>o.mentions.includes(c.name)).length})) };
  }).filter(x=>x.answered+x.errors>0));
}
export function publicationIssues(report) {
  const issues=[];
  if(report.brief.engine==='technical'){
    const a=report.review?.technical;
    if(a?.state!=='complete'||!Number.isFinite(a.score)||a.score<0||a.score>100||!Array.isArray(a.results)||a.results.length!==25||new Set(a.results.map(r=>r.id)).size!==25)issues.push('Завершите техническую диагностику.');
    if(!report.review?.summary?.trim())issues.push('Проверьте заключение.');
    if(!Array.isArray(report.review?.actions)||report.review.actions.length!==3)issues.push('Подготовьте три приоритетных действия.');
    for(const item of report.review?.actions||[])if(!item.title?.trim()||!item.action?.trim()||!item.basis?.trim()||!item.verify?.trim()||!item.evidence?.length||item.evidence.some(id=>!a?.results?.some(r=>r.id===id)))issues.push('Свяжите рекомендации с результатами технических проверок.');
    return [...new Set(issues)];
  }
  const platforms=reportPlatforms(report);
  const expected=new Set(platforms.flatMap(platform=>report.questions.map(q=>`${platform}:${q.id}`)));
  const actual=report.observations.map(o=>`${o.platform}:${o.questionId}`);
  if (actual.length !== expected.size || new Set(actual).size !== actual.length || actual.some(key=>!expected.has(key))) issues.push('Зафиксируйте результат или ошибку для каждой пары вопрос–платформа.');
  for (const platform of platforms) {
    const obs=report.observations.filter(o=>o.platform===platform);
    if (new Set(obs.map(o=>o.channel)).size>1) issues.push(`${platform}: не смешивайте API и интерфейс в одном срезе.`);
    if (obs.filter(o=>o.status==='answered' && report.questions.find(q=>q.id===o.questionId)?.type==='unbranded').length<3) issues.push(`${platform}: нужно не менее трёх ответов без названия бренда.`);
  }
  if (!report.review?.summary?.trim() || report.review.summary.length>1500) issues.push('Добавьте краткий проверенный вывод.');
  if (!Array.isArray(report.review?.actions) || report.review.actions.length!==3) issues.push('Подготовьте три приоритетных действия.');
  const answered=new Set(report.observations.filter(o=>o.status==='answered').map(o=>o.id));
  for(const action of report.review?.actions || []) {
    if (!['title','basis','action','verify','effort','example'].every(k=>typeof action[k]==='string' && action[k].trim() && action[k].length<=1800) || !Array.isArray(action.evidence) || !action.evidence.length || action.evidence.some(id=>!answered.has(id))) issues.push('У каждого действия нужны основание, исправление, проверка, объём, пример и ссылки на полученные ответы.');
  }
  if(report.observations.some(o=>o.status==='error') && !report.review?.partialAccepted) issues.push('Подтвердите ограничения неполной выборки.');
  return [...new Set(issues)];
}
export function expressHighlightParts(answer, brief) {
  const names=[brief.brand,...(brief.aliases||[]),...brief.competitors.flatMap(c=>[c.name,...(c.aliases||[])])].filter(Boolean).sort((a,b)=>b.length-a.length);
  if(!names.length)return [{text:answer,highlight:false}];
  const alternatives=names.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  const regex=new RegExp(`(^|[^\\p{L}\\p{N}])(${alternatives})(?=$|[^\\p{L}\\p{N}])`,'giu');
  const parts=[];let offset=0;
  for(const match of answer.matchAll(regex)){
    const start=match.index+match[1].length;
    if(start>offset)parts.push({text:answer.slice(offset,start),highlight:false});
    parts.push({text:match[2],highlight:true});offset=start+match[2].length;
  }
  if(offset<answer.length)parts.push({text:answer.slice(offset),highlight:false});
  return parts;
}
