import {sendConfiguredTest} from './express-email-test.js';
import {expressMetrics} from "../src/expressLogic.js";
import { runAutomation } from './express-automation.js';
import { automationConfig } from './express-ai.js';
import {perplexityPilotConfig,perplexityPilotStatus,runPerplexityPilot} from './express-perplexity.js';
export async function expressMcp(request,env,role){
 if(request.method!=='POST')return new Response('Method not allowed',{status:405});
 let input;try{if(Number(request.headers.get('content-length'))>5000)return new Response('Too large',{status:413});const raw=await request.text();if(raw.length>5000)return new Response('Too large',{status:413});input=JSON.parse(raw);}catch{return Response.json({error:{code:-32700,message:'Parse error'}},{status:400});}
 const reply=result=>Response.json({jsonrpc:'2.0',id:input.id??null,result},{headers:{'Cache-Control':'no-store'}});
 if(input.method==='server/discover')return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
 if(input.method==='initialize')return reply({protocolVersion:'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'axiom-express-automation',version:'1.0.0'}});
 if(input.method==='tools/list')return reply({tools:[{name:'express_automation_status',description:'Read Express automation readiness and queue counts; owner-only.',inputSchema:{type:'object',properties:{},additionalProperties:false}},{name:'express_automation_tick',description:'When the owner-authorized Perplexity pilot is enabled, advance one step of that single $0.25 pilot, without retries or email. Otherwise process up to two queued Express tasks. Never approve or publish reports.',inputSchema:{type:'object',properties:{},additionalProperties:false}}]});
 if(input.method==='tools/call'){
  if(role!=='admin')return reply({isError:true,content:[{type:'text',text:'Доступ только владельцу сайта.'}]});
  let result;
  if(input.params?.name==='express_automation_status')result={config:automationConfig(env),perplexityPilot:await perplexityPilotStatus(env),queue:(await env.DB.prepare('SELECT kind,state,count(*) AS count FROM express_jobs GROUP BY kind,state').all()).results,lastTick:await env.DB.prepare("SELECT created_at,subject FROM audit_log WHERE action='express_automation_tick' ORDER BY created_at DESC LIMIT 1").first()};
  if(input.params?.name==='express_automation_status'){result.recentReports=(await env.DB.prepare('SELECT id,status,brief,questions,observations,review FROM express_reports ORDER BY created_at DESC LIMIT 3').all()).results.map(row=>{const brief=JSON.parse(row.brief),questions=JSON.parse(row.questions),observations=JSON.parse(row.observations),review=JSON.parse(row.review);if(brief.engine==='technical')return {id:row.id,status:row.status,kind:'technical',ready:review.technical?.state==='complete',score:review.technical?.score??null,coverage:review.technical?.coverage||null,summary:review.summary||null};return {id:row.id,status:row.status,answered:observations.filter(o=>o.status==='answered').length,errors:observations.filter(o=>o.status==='error').length,metrics:expressMetrics(brief,questions,observations),summary:review.summary||null,actions:review.actions||[]};});}
  else if(input.params?.name==='express_automation_tick'){
   if(perplexityPilotConfig(env).enabled)result={perplexityPilot:await runPerplexityPilot(env)};
   else {const emailTest=await sendConfiguredTest(env);result={...await runAutomation(env),...(emailTest?{emailTest}:{})};}
  }
  else return reply({isError:true,content:[{type:'text',text:'Unknown tool'}]});
  return reply({content:[{type:'text',text:JSON.stringify(result)}]});
 }
 return Response.json({jsonrpc:'2.0',id:input.id??null,error:{code:-32601,message:'Method not found'}},{headers:{'Cache-Control':'no-store'}});
}
