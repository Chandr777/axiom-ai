import {expressEmail} from './express-email.js';
export async function sendConfiguredTest(env,fetcher=fetch){
 const to=env.EXPRESS_TEST_EMAIL_TO,id=env.EXPRESS_TEST_EMAIL_ID;
 if(!to||!id)return null;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)||!/^[a-zA-Z0-9-]{12,80}$/.test(id))return {ok:false,error:'invalid_test_configuration'};
 const auditId=`email-test:${id}`;
 const sent=await env.DB.prepare('SELECT subject FROM audit_log WHERE id=?').bind(auditId).first();
 if(sent)return {ok:true,alreadyAccepted:true,...JSON.parse(sent.subject)};
 if(!env.RESEND_API_KEY||!env.EXPRESS_EMAIL_FROM)return {ok:false,error:'email_not_configured'};
 const row=await env.DB.prepare('SELECT * FROM express_reports WHERE id=?').bind('EX-288C662B').first();
 if(!row)return {ok:false,error:'test_report_missing'};
 const report={...row,brief:JSON.parse(row.brief),questions:JSON.parse(row.questions),observations:JSON.parse(row.observations),review:JSON.parse(row.review)};
 const mail=expressEmail(report);
 const html=mail.html.replace('<body>','<body><div style="padding:16px;background:#fff2cf;text-align:center;font:14px/22px Arial,sans-serif;">ТЕСТОВОЕ ПИСЬМО ДЛЯ ВЛАДЕЛЬЦА · Отчёт не опубликован. Ссылка откроет результаты только после одобрения.</div>');
 try{
  const r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.RESEND_API_KEY}`,'Idempotency-Key':auditId},body:JSON.stringify({from:env.EXPRESS_EMAIL_FROM,to:[to],...(env.EXPRESS_EMAIL_REPLY_TO?{reply_to:env.EXPRESS_EMAIL_REPLY_TO}:{}),subject:'ТЕСТ · '+mail.subject,html,text:'ТЕСТОВОЕ ПИСЬМО ДЛЯ ВЛАДЕЛЬЦА. Отчёт не опубликован.\n\n'+mail.text}),signal:AbortSignal.timeout(15000)});
  const data=await r.json();
  if(!r.ok||!data.id)return {ok:false,status:r.status,error:String(data.message||data.name||'email_test_failed').slice(0,600)};
  const result={to,messageId:data.id,acceptedAt:new Date().toISOString()};
  await env.DB.prepare('INSERT OR IGNORE INTO audit_log VALUES (?,?,?,?,?)').bind(auditId,'owner','express_email_test',JSON.stringify(result),result.acceptedAt).run();
  return {ok:true,...result};
 }catch{return {ok:false,error:'email_test_transport_failed'};}
}
