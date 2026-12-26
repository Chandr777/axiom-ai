import {titleDescription,canonical,openGraph,httpsCheck,viewport} from 'findable-audit/dist/checks/fundamentals.js';
import {robotsExists,robotsWellformedCheck,searchCrawlersAllowed,aiCrawlersAllowed,homepageOk,robotsDirectives} from 'findable-audit/dist/checks/ai-access.js';
import {llmsTxt,contentWithoutJs,contentDepth,contentLeadAnswer,answerHeadings,extractableStructure,aboutContact} from 'findable-audit/dist/checks/llm-content.js';
import {jsonLd,jsonLdValid,sdOrganization,sdLocalBusiness} from 'findable-audit/dist/checks/structured-data.js';
import {hsts,xContentTypeOptions,referrerPolicy} from 'findable-audit/dist/checks/security.js';
import {computeScore} from 'findable-audit/dist/scoring.js';
import {checkPublicUrl,pageProfile,publicWebsiteForAudit} from './site-audit-url.js';
const checks=[titleDescription,canonical,openGraph,httpsCheck,viewport,robotsExists,robotsWellformedCheck,searchCrawlersAllowed,aiCrawlersAllowed,homepageOk,robotsDirectives,llmsTxt,contentWithoutJs,contentDepth,contentLeadAnswer,answerHeadings,extractableStructure,aboutContact,jsonLd,jsonLdValid,sdOrganization,sdLocalBusiness,hsts,xContentTypeOptions,referrerPolicy];
const labels={
 'title-description':['Название и описание страницы','Уточнить заголовок и описание главной страницы.'],canonical:['Основной адрес страницы','Проверить канонический адрес страницы и его соответствие реальному URL.'],'open-graph':['Представление сайта при публикации ссылки','Дополнить метаданные заголовком, описанием и изображением.'],https:['Защищённое соединение','Проверить использование HTTPS на всех страницах.'],viewport:['Удобство на телефонах','Проверить метатег viewport и мобильную вёрстку.'],
 'robots-exists':['Правила для поисковых роботов','Проверить файл robots.txt и его доступность.'],'robots-wellformed':['Корректность правил обхода','Устранить ошибки в синтаксисе robots.txt.'],'search-crawlers-allowed':['Доступ поисковых роботов','Проверить, не закрыт ли обход важных страниц.'],'ai-crawlers-allowed':['Правила для роботов ИИ','Сверить ограничения для роботов с политикой компании; разрешение доступа не гарантирует рекомендации.'],'homepage-ok':['Доступность главной страницы','Восстановить доступность главной страницы.'],'robots-directives':['Разрешение индексации','Проверить ограничения индексации в заголовках и метатегах.'],
 'llms-txt':['Описание сайта для ИИ-инструментов','Рассмотреть llms.txt как дополнительное описание сайта. Его отсутствие само по себе не означает проблему индексации.'],'content-without-js':['Доступность текста без выполнения JavaScript','Обеспечить доступность основного текста в исходном HTML.'],'content-depth':['Полнота основного содержания','Проверить достаточность содержания для назначения каждой страницы.'],'content-lead-answer':['Понятность первого смыслового блока','Добавить краткое объяснение предложения в начале страницы.'],'answer-headings':['Заголовки, раскрывающие вопросы клиентов','Уточнить структуру заголовков на важных страницах.'],'extractable-structure':['Структура текста','Использовать смысловые заголовки, списки и таблицы там, где они помогают чтению.'],'about-contact':['Сведения о компании и контакты','Проверить доступность сведений о компании и способов связи.'],
 'json-ld':['Наличие структурированных данных','Добавить подходящую бизнесу структурированную разметку.'],'json-ld-valid':['Корректность структурированных данных','Проверить синтаксис и структуру разметки JSON-LD.'],'sd-organization':['Описание организации в разметке','Проверить сведения об организации в структурированных данных.'],'sd-localbusiness':['Описание локального бизнеса','Если компания обслуживает посетителей по адресу, проверить сведения о локальном бизнесе.'],hsts:['Защита переходов на HTTPS','Согласовать настройку HSTS с администратором сайта.'],'x-content-type-options':['Корректная обработка типов файлов','Проверить заголовок X-Content-Type-Options.'],'referrer-policy':['Политика передачи адреса страницы','Проверить заголовок Referrer-Policy.']
};
export const AUDIT_CHECK_COUNT=checks.length;
function enrich(r){const [title,action]=labels[r.id]||[r.id,'Проверить результат с техническим специалистом.'];return {...r,title,action,note:r.status==='pass'?'По этой проверке замечаний не выявлено.':r.status==='skip'?'Проверка не применима или данных недостаточно; результат исключён из оценки.':r.evidence==='heuristic'?'Автоматический ориентир. Уместность изменения нужно оценить с учётом назначения страницы.':'Обнаружено условие, требующее проверки. Подтверждение сохранено в технических данных.'};}
export async function runSiteAudit(input,fetcher=fetch){
 const website=publicWebsiteForAudit(input),deadline=AbortSignal.timeout(35000),cache=new Map(),networkIssues=[];let base=new URL(website);
 async function resource(input){
  let u=new URL(input,base);if(u.origin!==base.origin||u.href.length>1800)return null;
  const key=u.href;if(cache.has(key))return cache.get(key);
  if(cache.size>=12)return null;
  const promise=(async()=>{try{
   for(let hop=0;hop<4;hop++){
    if(deadline.aborted)throw Error('audit_timeout');
    await checkPublicUrl(u.href,fetcher);if(deadline.aborted)throw Error('audit_timeout');
    const r=await fetcher(u.href,{redirect:'manual',headers:{'User-Agent':'AxiomExpressAudit/1.0','Accept':'text/html,text/plain,application/json'},signal:AbortSignal.any([deadline,AbortSignal.timeout(7000)])});
    if([301,302,303,307,308].includes(r.status)){
     const target=new URL(r.headers.get('location'),u);await checkPublicUrl(target.href,fetcher);
     if(target.origin!==base.origin&&key!==website+'/')return null;
     u=target;continue;
    }
    const reader=r.body?.getReader();const chunks=[];let size=0;
    if(reader)try{for(;;){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>1500000)throw Error('site_too_large');chunks.push(p.value);}}finally{await reader.cancel();}
    const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
    return {status:r.status,ok:r.ok,body:new TextDecoder().decode(bytes),contentType:r.headers.get('content-type')||'',finalUrl:u.href,headers:Object.fromEntries(r.headers)};
   }return null;
  }catch(e){if(['unsafe_website','site_too_large'].includes(e.message))throw e;networkIssues.push({url:u.href,reason:deadline.aborted?'timeout':'unavailable'});return null;}})();cache.set(key,promise);return promise;
 }
 const home=await resource('/');if(!home||!home.ok||!home.contentType.includes('text/html'))throw Error(deadline.aborted?'audit_timeout':'site_unavailable');
 base=new URL(new URL(home.finalUrl).origin);cache.set(new URL('/',base).href,Promise.resolve(home));
 const links=[...home.body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)].flatMap(m=>{try{const u=new URL(m[1],base);return u.origin===base.origin&&!u.search&&!u.hash&&/catalog|katalog|service|about|contact|uslug|o-nas|kontakty/i.test(u.pathname)?[u.href]:[];}catch{return [];}});
 const extra=await Promise.allSettled([...new Set(links)].slice(0,2).map(resource));
 const pages=[home,...extra.filter(x=>x.status==='fulfilled'&&x.value?.ok&&x.value.contentType.includes('text/html')).map(x=>x.value)];
 const context={baseUrl:base,fetch:resource,sample:{pages,source:pages.length>1?'links':'homepage-only'}};
 // The selected library checks use cached HTTP data, not subprocesses or a browser.
 const results=[];
 for(const check of checks){
  if(deadline.aborted){results.push(enrich({id:check.id,family:check.family,evidence:check.evidence,status:'skip',points:0,maxPoints:check.maxPoints,message:'audit time budget exceeded'}));continue;}
  try{let unavailable=false;const scoped={...context,fetch:async path=>{const value=await resource(path);if(!value||[401,403,429].includes(value.status)||value.status>=500)unavailable=true;return value;}};const result=await check.run(scoped);results.push(enrich(unavailable?{...result,status:'skip',points:0,message:'resource unavailable during check'}:result));}catch{results.push(enrich({id:check.id,family:check.family,evidence:check.evidence,status:'skip',points:0,maxPoints:check.maxPoints,message:'check unavailable'}));}
 }
 const profile=pageProfile(home.body),score=computeScore(results),completed=results.filter(r=>r.status!=='skip');
 return {state:'complete',engine:'findable-audit',engineVersion:'0.13.0',scope:'selected-25-checks',website:base.origin,brand:(profile.brand||profile.title||base.hostname).slice(0,120),...score,results,pages:pages.map(p=>p.finalUrl),resources:[...cache.keys()].slice(0,12),networkIssues,checkedAt:new Date().toISOString(),coverage:{planned:checks.length,completed:completed.length,skipped:results.length-completed.length},limitation:'Техническая диагностика выбранных страниц. Индекс рассчитан по 25 выбранным проверкам, а не по полному набору findable-audit. Это не замер упоминаний компании в ответах ИИ и не прогноз выручки.'};
}
export function auditActions(audit){
 const issues=audit.results.filter(r=>['fail','warn'].includes(r.status)).sort((a,b)=>(a.status==='fail'?0:1)-(b.status==='fail'?0:1)||b.maxPoints-a.maxPoints).slice(0,3);
 const items=[...issues];for(const r of audit.results.filter(r=>r.status==='pass'))if(items.length<3)items.push(r);
 return items.map(r=>({title:r.status==='pass'?'Сохранить результат: '+r.title:r.title,basis:r.status==='pass'?'Автоматическая проверка пройдена.':r.note,action:r.status==='pass'?'Сохранить текущую настройку и контролировать её после изменений сайта.':r.action,verify:'Повторить ту же проверку после изменения и сверить исходные данные.',effort:'Уточнить после проверки сайта специалистом',example:'Основание: '+r.title+'. Статус: '+r.status+'.',evidence:[r.id]}));
}
