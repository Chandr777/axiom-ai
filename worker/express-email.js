import template from './express-email-template.js';
import {escapeHtml} from './logic.js';
import {expressMetrics,scopeDescription} from '../src/expressLogic.js';
import {reportPlainText} from './report-text.js';
export function expressEmail(report){
 const technical=report.review.technical?.state==='complete'?report.review.technical:null;
 const metrics=expressMetrics(report.brief,report.questions,report.observations);
 const total=metrics.reduce((n,m)=>n+m.answered,0),mentions=metrics.reduce((n,m)=>n+m.mentions,0);
 const answered=report.observations.filter(o=>o.status==='answered').length;

 const withoutSearch=report.observations.length>0&&report.observations.every(o=>o.platform==='OpenRouter');
 const method=`${report.questions.length} вопросов для проверки компании. ${report.brief.measurementMethod|| (withoutSearch?'Веб-поиск не использовался. Источники не проверялись.':'Источники и условия проверки указаны в отчёте.')} Подробные условия доступны в отчёте. Срез не измеряет долю рынка и не гарантирует повторение результата.`;
 const result=technical?(report.review.summary||`Технический индекс сайта — ${technical.score} из 100. Выводы проверены и одобрены аналитиком.`):total?`Упоминания компании обнаружены в ${mentions} из ${total} ответов на вопросы без названия бренда.`:'Для основного показателя недостаточно полученных ответов. Ограничения указаны в отчёте.';
 const evidence=technical?`Выполнено ${technical.coverage.completed} из ${technical.coverage.planned} выбранных технических проверок. Изучено страниц: ${technical.pages.length}. Подтверждения сохранены в отчёте.`:`Получено ${answered} ответов. Основной показатель рассчитан по ${total} ответам на вопросы без названия бренда; прямые вопросы о компании исключены. В отчёте сохранены вопросы, исходные ответы, даты и модели.`;
 const interpretation=technical?'Диагностика оценивает доступность и содержание выбранных страниц. Она не измеряет реальные упоминания компании в ответах ИИ и не гарантирует будущих рекомендаций.':'Результат относится к согласованной выборке и условиям проверки. Причины присутствия или отсутствия упоминаний этим замером не установлены. Упоминание не равно рекомендации.';
 const action=report.review.actions?.[0]?.action||'Сопоставить исходные ответы с предложением компании и определить приоритеты следующего этапа проверки.';
 const url=`https://www.axiom-ai.su/express/r/${report.token}`;
 const fields={BRAND:report.brief.brand,HOST:new URL(report.brief.website).hostname,PRODUCT:report.brief.product,ID:report.id,DATE:new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'}).format(new Date(report.published_at||report.updated_at)),MENTIONS:String(mentions),TOTAL:String(total),RESULT:result,EVIDENCE:evidence,INTERPRETATION:interpretation,ACTION:action,METHOD:technical?technical.limitation:method,URL:url};
 const selectedTemplate=technical?template.replace('{{MENTIONS}} из {{TOTAL}}','{{SCORE}} / 100').replace('Проверено присутствие компании в ответах на согласованные вопросы покупателей. Направление проверки: {{PRODUCT}}.','Проведена техническая диагностика публичных страниц сайта. Результаты и приоритетные действия проверены аналитиком.').replace('Ваш бизнес<br>в ответах ИИ','Ваш сайт<br>в поиске с ИИ'):template;
 fields.SCORE=String(technical?.score??'');
 const html=selectedTemplate.replace(/\{\{([A-Z]+)\}\}/g,(_,key)=>escapeHtml(reportPlainText(fields[key]||'')));
 const text=`${report.brief.brand}: результаты проверки\n\n${result}\n\nОснование вывода\n${evidence}\n\nИнтерпретация\n${interpretation}\n\nРекомендуемый следующий шаг\n${reportPlainText(action)}\n\nОткрыть отчёт и скачать PDF: ${url}\n\n${technical?technical.limitation:method}\n\nС уважением,\nАналитическая команда Axiom AI\ninfo@axiom-ai.su\n\nПерсональная ссылка: не пересылайте её без необходимости.`;
 return {subject:technical?`${report.brief.brand}: результаты диагностики сайта`:`${report.brief.brand}: результаты проверки в ответах ИИ`,html,text};
}
