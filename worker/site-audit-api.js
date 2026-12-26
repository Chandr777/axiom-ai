import {publicWebsite} from '../src/expressLogic.js';
import {runSiteAudit,auditActions} from './site-audit.js';
import {runAutomation} from './express-automation.js';
const now=()=>new Date().toISOString();
const unpack=r=>({...r,brief:JSON.parse(r.brief),questions:JSON.parse(r.questions),observations:JSON.parse(r.observations),review:JSON.parse(r.review)});
export async function runAuditJob(env,reportId,fetcher=fetch){
 const db=env.DB,row=await db.prepare('SELECT * FROM express_reports WHERE id=?').bind(reportId).first();if(!row)return {state:'failed',error:'Заявка не найдена.'};
 const report=unpack(row);if(report.review.technical?.state==='complete')return {state:'complete'};
 const job=await db.prepare("SELECT * FROM express_jobs WHERE report_id=? AND kind='technical'").bind(reportId).first();if(!job)return {state:'failed',error:'Не удалось найти задание проверки.'};
 if(job.attempts>=3&&!job.result)return {state:'failed',error:'Не удалось завершить проверку сайта после нескольких попыток. Напишите на info@axiom-ai.su.'};
 const lease=crypto.randomUUID(),at=now();
 const lock=await db.prepare("UPDATE express_jobs SET state='running',lease_token=?,lease_until=?,updated_at=? WHERE id=? AND (state IN ('pending','failed','retry') OR (state IN ('running','applying') AND lease_until<?))").bind(lease,new Date(Date.now()+60000).toISOString(),at,job.id,at).run();if(!lock.meta.changes)return {state:'running'};
 try{
  let audit=job.result?JSON.parse(job.result):null;
  if(!audit){await db.prepare('UPDATE express_jobs SET attempts=attempts+1 WHERE id=? AND lease_token=?').bind(job.id,lease).run();audit=await runSiteAudit(report.brief.website,fetcher);const stored=await db.prepare("UPDATE express_jobs SET result=?,state='applying' WHERE id=? AND lease_token=?").bind(JSON.stringify(audit),job.id,lease).run();if(!stored.meta.changes)return {state:'running'};}
  const brief={...report.brief,brand:audit.brand,website:audit.website,product:'Техническая готовность сайта к поиску и обработке ИИ',engine:'technical',platforms:[]};
  const review={technical:audit,summary:`Технический индекс — ${audit.score} из 100. Оценено ${audit.coverage.completed} из ${audit.coverage.planned} выбранных проверок. Это не замер рекомендаций компании в ответах ИИ.`,actions:auditActions(audit),partialAccepted:true};
  const saved=await db.prepare("UPDATE express_reports SET brief=?,review=?,status='review',updated_at=?,version=version+1 WHERE id=? AND status!='published' AND EXISTS (SELECT 1 FROM express_jobs WHERE id=? AND lease_token=?)").bind(JSON.stringify(brief),JSON.stringify(review),now(),reportId,job.id,lease).run();if(!saved.meta.changes)return {state:'running'};
  await db.batch([
   db.prepare("UPDATE express_jobs SET state='done',error=NULL,lease_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND lease_token=?").bind(now(),job.id,lease),
   db.prepare('UPDATE leads SET company=? WHERE id=?').bind(audit.brand,report.lead_id),
   db.prepare("INSERT OR IGNORE INTO express_jobs (id,report_id,kind,next_at,created_at,updated_at) VALUES (?,?,'owner_notice',?,?,?)").bind(reportId+':owner_notice',reportId,now(),now(),now())
  ]);
  return {state:'complete'};
 }catch(e){
  const code=['unsafe_website','site_unavailable','site_too_large','audit_timeout'].includes(e.message)?e.message:'audit_failed';
  await db.prepare("UPDATE express_jobs SET state='failed',error=?,lease_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND lease_token=?").bind(code,now(),job.id,lease).run();
  return {state:'failed',error:code==='unsafe_website'?'Укажите публичный HTTPS-сайт компании.':code==='site_too_large'?'Страница слишком велика для быстрой проверки. Напишите на info@axiom-ai.su.':'Сайт не удалось проверить автоматически. Попробуйте повторить проверку чуть позже.'};
 }
}
async function rateKey(value){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(b)).slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function siteAuditApi(request,env,ctx,url,helpers){
 const {json,body,limited,validateLead,flush}=helpers,db=env.DB;
 if(url.pathname==='/api/audit'&&request.method==='POST'){
  const b=await body(request,12000);if(b.websiteConfirm)return json({error:'Проверьте форму.'},400);
  let website,lead;try{website=publicWebsite(String(b.website||b.url||'').trim());if(new URL(website).protocol!=='https:')throw Error('Укажите публичный HTTPS-сайт компании.');lead=validateLead({...b,website,company:new URL(website).hostname});}catch(e){return json({error:e.message},400);}
  const key=request.headers.get('Idempotency-Key');if(!key||!/^[a-zA-Z0-9-]{20,80}$/.test(key))return json({error:'Обновите форму и повторите отправку.'},400);
  const old=await db.prepare('SELECT * FROM leads WHERE idempotency_key=?').bind(key).first();
  if(old&&(old.website!==website||old.contact!==lead.contact))return json({error:'Эта отправка относится к другой заявке.'},409);
  if(!old&&await limited(db,'audit:'+await rateKey(website+'|'+lead.contact),3))return json({error:'Слишком много повторных заявок. Попробуйте позже.'},429);
  if(!old&&await limited(db,'audit-ip:'+await rateKey(request.headers.get('cf-connecting-ip')||'unknown'),15))return json({error:'Лимит проверок временно исчерпан. Попробуйте позже.'},429);
  const id='EX-'+crypto.randomUUID().slice(0,8).toUpperCase(),leadId='AX-'+crypto.randomUUID().slice(0,8).toUpperCase(),token=(crypto.randomUUID()+crypto.randomUUID()).replaceAll('-',''),t=now();
  const brief={brand:lead.company,website,product:'Техническая готовность сайта',region:'Определяется по доступным страницам',audience:'Посетители сайта',competitors:[],aliases:[],platforms:[],engine:'technical'};
  await db.batch([
   db.prepare('INSERT INTO leads (id,idempotency_key,company,website,contact,consent_at,created_at,next_attempt_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(idempotency_key) DO NOTHING').bind(leadId,key,lead.company,website,lead.contact,t,t,t),
   db.prepare("INSERT INTO express_reports (id,lead_id,token,brief,questions,review,created_at,updated_at) SELECT ?,id,?,?,'[]',?,?,? FROM leads WHERE idempotency_key=? ON CONFLICT(lead_id) DO NOTHING").bind(id,token,JSON.stringify(brief),JSON.stringify({technical:{state:'pending'}}),t,t,key)
  ]);
  const saved=await db.prepare('SELECT e.id,e.token,e.brief FROM express_reports e JOIN leads l ON l.id=e.lead_id WHERE l.idempotency_key=?').bind(key).first();
  if(JSON.parse(saved.brief).engine!=='technical')return json({error:'Эта заявка уже относится к другому виду проверки.'},409);
  await db.prepare("INSERT OR IGNORE INTO express_jobs (id,report_id,kind,next_at,created_at,updated_at) VALUES (?,?,'technical',?,?,?)").bind(saved.id+':technical',saved.id,t,t,t).run();
  const result=await runAuditJob(env,saved.id);
  ctx.waitUntil(flush(db,fetch,env));if(result.state==='complete')ctx.waitUntil(runAutomation(env,{reportId:saved.id}));
  return json({ok:true,id:saved.id,url:'/express/r/'+saved.token,...result},old?200:201);
 }
 const progress=url.pathname.match(/^\/api\/audit\/([a-f0-9]{64})\/run$/);
 if(progress&&request.method==='POST'){
  if(await limited(db,'audit-run:'+await rateKey(progress[1]),20))return json({error:'Повторите проверку позже.'},429);
  const report=await db.prepare('SELECT id,brief FROM express_reports WHERE token=?').bind(progress[1]).first();if(!report||JSON.parse(report.brief).engine!=='technical')return json({error:'Заявка не найдена.'},404);
  const result=await runAuditJob(env,report.id);if(result.state==='complete')ctx.waitUntil(runAutomation(env,{reportId:report.id}));return json(result,result.state==='failed'?422:200);
 }
 return null;
}
