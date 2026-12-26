import {expressEmail} from './express-email.js';
import { automationConfig, collectAnswer, draftReview, reportProviderEnv, draftWithoutSearch } from './express-ai.js';
import { reportPlatforms, publicationIssues, scopeDescription, validateExpressObservation } from '../src/expressLogic.js';
import { escapeHtml } from './logic.js';
const now=()=>new Date().toISOString();
const later=ms=>new Date(Date.now()+ms).toISOString();
const unpack=row=>({...row,brief:JSON.parse(row.brief),questions:JSON.parse(row.questions),observations:JSON.parse(row.observations),review:JSON.parse(row.review)});
export function jobStatements(db,report){
 const rows=reportPlatforms(report).flatMap(platform=>report.questions.map(q=>({id:`${report.id}:collect:${platform}:${q.id}`,kind:'collect',platform,questionId:q.id})));
 rows.push({id:`${report.id}:draft`,kind:'draft',platform:reportPlatforms(report)[0],questionId:''},{id:`${report.id}:owner_notice`,kind:'owner_notice',platform:'',questionId:''});
 return rows.map(j=>db.prepare('INSERT OR IGNORE INTO express_jobs (id,report_id,kind,platform,question_id,next_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(j.id,report.id,j.kind,j.platform,j.questionId,now(),now(),now()));
}
export function deliveryStatement(db,reportId,version){return db.prepare("INSERT OR IGNORE INTO express_jobs (id,report_id,kind,next_at,created_at,updated_at) SELECT ?,id,?,?,?,? FROM express_reports WHERE id=? AND status='published' AND version=?").bind(`${reportId}:deliver:${version}`,'deliver',now(),now(),now(),reportId,version);}
export async function jobSummary(db,reportId){return (await db.prepare('SELECT kind,state,count(*) AS count FROM express_jobs WHERE report_id=? GROUP BY kind,state').bind(reportId).all()).results;}
async function saveReport(db,reportId,change){
 for(let i=0;i<4;i++){
  const row=await db.prepare('SELECT * FROM express_reports WHERE id=?').bind(reportId).first();if(!row)return false;
  const r=unpack(row);if(r.status==='published')return false;
  const next=change(r);
  const result=await db.prepare('UPDATE express_reports SET observations=?,review=?,status=?,updated_at=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(next.observations),JSON.stringify(next.review),next.status,now(),reportId,row.version).run();
  if(result.meta.changes)return true;
 }
 throw Error('version_conflict');
}
function failureCode(e){if(e?.statusCode===401||e?.statusCode===403)return 'provider_auth_or_region';if(e?.statusCode===429)return 'provider_quota';if(e?.name==='AbortError'||e?.name==='TimeoutError')return 'provider_timeout';const allowed=['invalid_answer','invalid_review','unsupported_review_evidence','version_conflict','insufficient_evidence','nonzero_or_unknown_pricing','structured_outputs_unavailable','model_catalog_unavailable','model_changed','unexpected_provider_endpoint'];return allowed.includes(e?.message)?e.message:'provider_failed';}
async function notifyOwner(env,report,lead,fetcher){
 const direct=env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID;
 const r=await fetcher(direct?`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`:'https://axiom-ai-psi-five.vercel.app/api/telegram',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(direct?{chat_id:env.TELEGRAM_CHAT_ID,text:`Express готов к согласованию: ${report.id}\n${report.brief.brand}\n${scopeDescription(report)}\nПроверить и разрешить выдачу: https://www.axiom-ai.su/admin`,disable_web_page_preview:true}:{company:`ГОТОВ К СОГЛАСОВАНИЮ ${report.id} ${report.brief.brand}`.slice(0,120),website:'https://www.axiom-ai.su/admin',contact:lead.contact,personalDataConsent:true,websiteConfirm:''}),signal:AbortSignal.timeout(12000)});
 const b=await r.json();if(!r.ok||b.ok!==true)throw Error('notification_failed');
 return {notified:true};
}
async function deliver(env,report,lead,job,fetcher){
 const url=`https://www.axiom-ai.su/express/r/${report.token}`;
 const r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.RESEND_API_KEY}`,'Idempotency-Key':job.id},body:JSON.stringify({from:env.EXPRESS_EMAIL_FROM,to:[lead.contact],...(env.EXPRESS_EMAIL_REPLY_TO?{reply_to:env.EXPRESS_EMAIL_REPLY_TO}:{}),...expressEmail(report)}),signal:AbortSignal.timeout(15000)});
 const b=await r.json();if(!r.ok||!b.id)throw Error('email_delivery_failed');return {provider:'Resend',messageId:b.id,acceptedAt:now()};
}
export async function runAutomation(env,{fetcher=fetch,collect=collectAnswer,draft=draftReview,limit=2,reportId=null}={}){
 const db=env.DB;if(!db)return {processed:0,reason:'storage_unavailable'};
 const config=automationConfig(env);
 // Replace only unapproved generated no-search drafts; never touch owner-edited or published reports.
 const unsafeDrafts=(await db.prepare("SELECT * FROM express_reports WHERE status='review' LIMIT 50").all()).results;
 for(const row of unsafeDrafts){
  const report=unpack(row);
  if(report.review?.generationMethod==='OpenRouter API; требует одобрения владельца'&&report.observations.length&&report.observations.every(o=>o.platform==='OpenRouter'&&o.webSearch===false)){
   const review=draftWithoutSearch(report);
   await saveReport(db,report.id,r=>r.review?.generationMethod===report.review.generationMethod?{...r,review}:r);
  }
 }

 // Repair only drafts rejected by the previous quote-copying protocol, once per report.
 const oldDrafts=(await db.prepare("SELECT id,report_id FROM express_jobs WHERE kind='draft' AND state='failed' AND error='unsupported_review_evidence' AND result IS NULL LIMIT 10").all()).results;
 for(const job of oldDrafts){
  const repaired=await db.prepare("SELECT id FROM audit_log WHERE action='express_quote_ref_v2_repair' AND subject=? LIMIT 1").bind(job.id).first();
  if(!repaired)await db.batch([db.prepare("UPDATE express_jobs SET state='pending',attempts=0,error=NULL,next_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND state='failed' AND error='unsupported_review_evidence'").bind(now(),job.id),db.prepare('INSERT INTO audit_log VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),'system','express_quote_ref_v2_repair',job.id,now())]);
 }

 // Reconcile the former overcount only when complete same-day job history is intact.
 const day=now().slice(0,10),dayStart=day+'T00:00:00.000Z';
 const usageBefore=await db.prepare('SELECT calls FROM express_daily_usage WHERE day=?').bind(day).first();
 if(usageBefore?.calls>config.maxDailyCalls){
  const history=await db.prepare("SELECT COALESCE(sum(attempts),0) AS attempts,min(created_at) AS oldest FROM express_jobs WHERE kind IN ('collect','draft')").first();
  const resets=await db.prepare("SELECT count(*) AS n FROM audit_log WHERE action='express_quote_ref_v2_repair' AND created_at>=?").bind(dayStart).first();
  const destructive=await db.prepare("SELECT count(*) AS n FROM audit_log WHERE action IN ('lead_delete','backup_restore','express_scope') AND created_at>=?").bind(dayStart).first();
  const active=await db.prepare("SELECT count(*) AS n FROM express_jobs WHERE state IN ('running','applying')").first();
  const accepted=history.attempts+3*resets.n;
  if(history.oldest>=dayStart&&!destructive.n&&!active.n&&accepted<config.maxDailyCalls){
   const corrected=await db.prepare('UPDATE express_daily_usage SET calls=? WHERE day=? AND calls=?').bind(accepted,day,usageBefore.calls).run();
   if(corrected.meta.changes)await db.batch([db.prepare("UPDATE express_jobs SET state='pending',error=NULL,next_at=? WHERE state='blocked' AND error='daily_call_limit'").bind(now()),db.prepare('INSERT INTO audit_log VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),'system','express_usage_counter_repair',JSON.stringify({day,previous:usageBefore.calls,accepted}),now())]);
  }
 }
 await db.prepare("UPDATE express_jobs SET state='blocked',error='platform_not_connected',next_at=? WHERE kind='collect' AND platform NOT IN ('Gemini','OpenRouter') AND state IN ('pending','retry','blocked')").bind(later(60000)).run();
 for(const provider of config.providers)if(!provider.ready)await db.prepare("UPDATE express_jobs SET state='blocked',error='provider_not_configured',next_at=? WHERE kind IN ('collect','draft') AND state IN ('pending','retry','blocked') AND result IS NULL AND platform=?").bind(later(60000),provider.platform).run();
 const jobs=(await db.prepare("SELECT j.* FROM express_jobs j WHERE j.kind IN ('collect','draft','owner_notice','deliver') AND (? IS NULL OR j.report_id=?) AND ((j.state IN ('pending','retry','blocked') AND j.next_at<=?) OR (j.state IN ('running','applying') AND j.lease_until<?)) AND (j.kind NOT IN ('collect','draft') OR j.result IS NOT NULL OR (?=1 AND j.platform='Gemini') OR (?=1 AND j.platform='OpenRouter')) AND (j.kind!='draft' OR NOT EXISTS (SELECT 1 FROM express_jobs d WHERE d.report_id=j.report_id AND d.kind='collect' AND d.state!='done')) AND (j.kind!='owner_notice' OR NOT EXISTS (SELECT 1 FROM express_jobs d WHERE d.report_id=j.report_id AND d.kind='draft' AND d.state!='done')) ORDER BY CASE j.kind WHEN 'deliver' THEN 0 WHEN 'owner_notice' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,j.created_at LIMIT 40").bind(reportId,reportId,now(),now(),config.providers.find(p=>p.platform==='Gemini').ready?1:0,config.providers.find(p=>p.platform==='OpenRouter').ready?1:0).all()).results;
 let processed=0;
 await Promise.all(jobs.slice(0,Math.min(2,limit)).map(async(original)=>{
  const row=await db.prepare('SELECT * FROM express_reports WHERE id=?').bind(original.report_id).first();if(!row){await db.prepare('DELETE FROM express_jobs WHERE report_id=?').bind(original.report_id).run();return;}
  const report=unpack(row);if(report.status==='published' && ['collect','draft'].includes(original.kind)){await db.prepare("UPDATE express_jobs SET state='cancelled',updated_at=? WHERE id=?").bind(now(),original.id).run();return;}const lead=await db.prepare('SELECT * FROM leads WHERE id=?').bind(report.lead_id).first();if(!lead)return;
  const block=async(code,ms=60000)=>db.prepare("UPDATE express_jobs SET state='blocked',error=?,next_at=?,updated_at=? WHERE id=? AND state NOT IN ('done','running','applying')").bind(code,later(ms),now(),original.id).run();
  const taskEnv=reportProviderEnv(env,report,original.platform);
  const taskConfig=automationConfig(taskEnv,original.platform);
  if(['collect','draft'].includes(original.kind)&&!original.result&&!taskConfig.ready){await block('provider_not_configured');return;}
  if(original.kind==='deliver'){
   // Approval can be revoked after the job is queued; never mail an unapproved report.
   if(report.status!=='published'||original.id!==`${report.id}:deliver:${report.version}`){await db.prepare("UPDATE express_jobs SET state='cancelled',updated_at=? WHERE id=?").bind(now(),original.id).run();return;}
   if(!config.emailReady){await block('email_not_configured');return;}
  }
  if(['draft','owner_notice'].includes(original.kind)){
   const waiting=await db.prepare("SELECT count(*) AS n FROM express_jobs WHERE report_id=? AND kind=? AND state!='done'").bind(report.id,original.kind==='draft'?'collect':'draft').first();
   if(waiting.n){await block('waiting_for_answers',5000);return;}
  }
  const lease=crypto.randomUUID();
  const lock=await db.prepare("UPDATE express_jobs SET state='running',lease_token=?,lease_until=?,updated_at=? WHERE id=? AND ((state IN ('pending','retry','blocked') AND next_at<=?) OR (state IN ('running','applying') AND lease_until<?))").bind(lease,later(90000),now(),original.id,now(),now()).run();
  if(!lock.meta.changes)return;processed++;
  try{
   if(!original.result&&original.attempts>=3)throw Error('provider_failed');
   if((original.kind==='collect'||original.kind==='draft'&&original.platform!=='OpenRouter')&&!original.result){
    const usage=await db.prepare('INSERT INTO express_daily_usage(day,calls) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls<? RETURNING calls').bind(now().slice(0,10),config.maxDailyCalls).first();
    if(!usage){await db.prepare("UPDATE express_jobs SET state='blocked',error='daily_call_limit',next_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND lease_token=?").bind(new Date(Date.parse(now().slice(0,10)+'T00:00:00Z')+86460000).toISOString(),original.id,lease).run();return;}
    await db.prepare('UPDATE express_jobs SET attempts=attempts+1 WHERE id=? AND lease_token=?').bind(original.id,lease).run();
   }
   if((!['collect','draft'].includes(original.kind)||original.kind==='draft'&&original.platform==='OpenRouter')&&!original.result)await db.prepare('UPDATE express_jobs SET attempts=attempts+1 WHERE id=? AND lease_token=?').bind(original.id,lease).run();
   let result=original.result?JSON.parse(original.result):null;
   if(!result){
    if(original.kind==='collect')result=await collect(taskEnv,report,report.questions.find(q=>q.id===original.question_id),fetcher,original.platform);
    if(original.kind==='draft'){
     const validation=publicationIssues({...report,review:{summary:'Черновик',actions:[],partialAccepted:true}}).filter(s=>!s.includes('действия'));
     if(validation.length)throw Error('insufficient_evidence');
     result=await draft(taskEnv,{...report,draftPlatform:original.platform},fetcher);
    }
    if(original.kind==='owner_notice')result=await notifyOwner(env,report,lead,fetcher);
    if(original.kind==='deliver')result=await deliver(env,report,lead,original,fetcher);
    const persisted=await db.prepare("UPDATE express_jobs SET result=?,state='applying' WHERE id=? AND lease_token=?").bind(JSON.stringify(result),original.id,lease).run();if(!persisted.meta.changes)return;
   }
   if(original.kind==='collect')await saveReport(db,report.id,r=>({...r,observations:[...r.observations.filter(o=>o.id!==result.id),result],status:'collecting'}));
   if(original.kind==='draft')await saveReport(db,report.id,r=>({...r,review:result,status:'review'}));
   await db.prepare("UPDATE express_jobs SET state='done',error=NULL,lease_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND lease_token=?").bind(now(),original.id,lease).run();
  }catch(e){
   const code=failureCode(e);const current=await db.prepare('SELECT attempts FROM express_jobs WHERE id=?').bind(original.id).first();const final=(current?.attempts||original.attempts+1)>=3||['insufficient_evidence','nonzero_or_unknown_pricing','structured_outputs_unavailable','model_changed','unexpected_provider_endpoint'].includes(code);
   if(final&&original.kind==='collect'){
    const o=validateExpressObservation({platform:original.platform,channel:'api',model:taskConfig.model,questionId:original.question_id,observedAt:now(),status:'error',error:'Автоматическая проверка не завершена: '+code,sources:[]},report.brief,report.questions);
    await saveReport(db,report.id,r=>({...r,observations:[...r.observations.filter(x=>x.id!==o.id),o],status:'collecting'}));
   }
   await db.prepare("UPDATE express_jobs SET state=?,error=?,next_at=?,lease_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND lease_token=?").bind(final?(original.kind==='collect'?'done':'failed'):'retry',code,later(Math.min(3600000,60000*2**(current?.attempts||0))),now(),original.id,lease).run();
  }
 }));
 await db.prepare('INSERT INTO audit_log VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),'system','express_automation_tick','processed:'+processed,now()).run();
 return {processed,remaining:(await db.prepare("SELECT count(*) AS n FROM express_jobs WHERE state NOT IN ('done','cancelled')").first()).n,config};
}
