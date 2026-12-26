import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runPerplexityPilot,perplexityPilotStatus,perplexityPilotConfig,modelRequest,modelText,usedSources,PILOT_MODEL,PILOT_ID,verifyPilotTariffs} from '../worker/express-perplexity.js';
function database(){
 const sqlite=new DatabaseSync(':memory:');for(const name of ['0000_observatory','0001_express','0002_express_automation'])sqlite.exec(readFileSync(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf8'));
 const d={prepare(sql){const args=[];const stmt={bind(...values){args.push(...values);return stmt;},async first(){return sqlite.prepare(sql).get(...args)||null;},async all(){return {results:sqlite.prepare(sql).all(...args)};},async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}};}};return stmt;},async batch(statements){sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}},sqlite};
 sqlite.prepare('INSERT INTO leads(id,idempotency_key,company,website,contact,consent_at,created_at,next_attempt_at) VALUES (?,?,?,?,?,?,?,?)').run('source','consented-source','Wish Home','https://wh-collection.ru/','client@example.com','2026-11-18','2026-11-18','2026-11-18');return d;
}
const settings=db=>({DB:db,PERPLEXITY_API_KEY:'test-secret',EXPRESS_PERPLEXITY_PILOT_ENABLED:'true',EXPRESS_PERPLEXITY_PILOT_BUDGET_USD:'0.25'});
function provider({fail=false,lose=false}={}){
 const calls=[];const fetcher=async(url,options)=>{
  url=String(url);
  if(url.endsWith('models.md'))return new Response('| `perplexity/sonar` | 0.25 | 2.50 | 0.0625 |');
  if(url.endsWith('fast-search.md'))return new Response('Fast Search costs $1.00 per 1,000 requests.');
  if(url.startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]});
  if(url==='https://wh-collection.ru/')return new Response('<html><head><title>Wish Home</title></head><body><h1>Загородный отдых</h1>'+('Загородные дома для отдыха в Московской области. '.repeat(30))+'</body></html>',{headers:{'Content-Type':'text/html'}});
  assert.ok(url.startsWith('https://api.perplexity.ai/'));const body=JSON.parse(options.body);calls.push({url,body});assert.equal(options.headers.Authorization,'Bearer test-secret');
  if(fail)return Response.json({error:'No balance'},{status:402});if(lose)throw Error('connection lost');
  if(url.endsWith('/search')){assert.equal(body.search_type,'fast');return Response.json({results:[{title:'Проверяемый источник',url:'https://example.com/info',snippet:'Описание компании и доступных услуг.'}]});}
  assert.equal(body.model,PILOT_MODEL);assert.deepEqual(body.tools,[]);assert.equal(body.tool_choice,'none');assert.ok(new TextEncoder().encode(body.input+body.instructions).length<=16000);assert.ok(body.max_output_tokens<=1200);
  const profile=!body.input.includes('"question":');return Response.json({id:'response-'+calls.length,model:PILOT_MODEL,status:'completed',output:[{type:'message',content:[{type:'output_text',text:profile?JSON.stringify({brand:'Wish Home',product:'аренда загородных домов для отдыха',region:'Московская область',audience:'семьи и пары',aliases:[]}):'Компания Wish Home предлагает загородный отдых. Условия нужно уточнить перед бронированием [1].'}]}],usage:{cost:{total_cost:profile?.001:.002},input_tokens:1000,output_tokens:200}});
 };return {fetcher,calls};
}
test('A complete paid pilot is unique, costs at most the reserved $0.245 and never sends mail',async()=>{
 const db=database(),env=settings(db),p=provider();for(let i=0;i<26;i++)await runPerplexityPilot(env,p);
 const r=await perplexityPilotStatus(env);assert.equal(r.state,'review');assert.equal(r.answered,25);assert.equal(r.reservedUsd,.245);assert.ok(Math.abs(r.actualKnownUsd-.076)<1e-8);assert.equal(p.calls.length,51);assert.equal(r.costComplete,true);
 const report=db.sqlite.prepare('SELECT * FROM express_reports').get();assert.equal(report.status,'review');assert.equal(report.published_at,null);assert.equal(JSON.parse(report.questions).filter(q=>q.type==='unbranded').length,20);assert.equal(JSON.parse(report.questions).filter(q=>q.type==='branded').length,5);
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM express_jobs').get().n,0);assert.equal(db.sqlite.prepare('SELECT contact FROM leads WHERE id=?').get(report.lead_id).contact,'2156889@mail.ru');
 for(let i=0;i<3;i++)await runPerplexityPilot(env,p);assert.equal(p.calls.length,51);assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM express_paid_pilots').get().n,1);db.sqlite.close();
});
test('Unknown outcomes consume their reservation and block all automatic retries',async()=>{
 const db=database(),env=settings(db),p=provider({lose:true});const first=await runPerplexityPilot(env,p);assert.equal(first.state,'blocked');assert.equal(first.reservedUsd,.02);assert.equal(first.costComplete,false);await runPerplexityPilot(env,p);assert.equal(p.calls.length,1);assert.equal((await perplexityPilotStatus(env)).answered,0);db.sqlite.close();
});
test('A single explicitly enabled diagnostic recovery keeps the uncertain reservation and the full run below $0.25',async()=>{
 const db=database(),env=settings(db);await runPerplexityPilot(env,provider({lose:true}));
 // Simulate the original production version's generic error; other blocked states cannot recover.
 db.sqlite.prepare("UPDATE express_paid_pilots SET error='pilot_processing_failed' WHERE id=?").run(PILOT_ID);
 env.EXPRESS_PERPLEXITY_PROFILE_RECOVERY='true';const p=provider();for(let i=0;i<26;i++)await runPerplexityPilot(env,p);
 const r=await perplexityPilotStatus(env);assert.equal(r.state,'review');assert.equal(r.answered,25);assert.equal(r.reservedUsd,.2498);assert.equal(r.costComplete,false);assert.equal(p.calls.length,51);await runPerplexityPilot(env,p);assert.equal(p.calls.length,51);db.sqlite.close();
});
test('Provider payment errors stop the pilot instead of fabricating 25 missing mentions',async()=>{
 const db=database(),env=settings(db),p=provider({fail:true});const first=await runPerplexityPilot(env,p);assert.equal(first.error,'pilot_provider_http_402');assert.equal(first.answered,0);await runPerplexityPilot(env,p);assert.equal(p.calls.length,1);db.sqlite.close();
});
test('The conditional budget gate forbids spending after budget exhaustion',async()=>{
 const db=database(),env=settings(db),p=provider();await runPerplexityPilot(env,p);db.sqlite.prepare('UPDATE express_paid_pilots SET budget_micro=20000 WHERE id=?').run(PILOT_ID);const r=await runPerplexityPilot(env,p);assert.equal(r.error,'pilot_budget_exhausted');assert.equal(p.calls.length,1);db.sqlite.close();
});
test('Disabled or unconfirmed budget configurations make no paid calls',async()=>{
 const p=provider();assert.equal(perplexityPilotConfig({PERPLEXITY_API_KEY:'key'}).ready,false);assert.equal((await runPerplexityPilot({PERPLEXITY_API_KEY:'key'},p)).state,'disabled');assert.equal(p.calls.length,0);
});
test('Inputs, incomplete outputs, model changes, unexpected tools and fabricated sources fail closed',()=>{
 assert.throws(()=>modelRequest('rules','я'.repeat(10000)),/pilot_input_limit/);
 for(const b of [{model:'different',status:'completed'},{model:PILOT_MODEL,status:'incomplete'},{model:PILOT_MODEL,status:'completed',output:[{type:'search_results'}]}])assert.throws(()=>modelText(b));
 const sources=[{url:'https://example.com/one',title:'One'},{url:'https://example.com/two',title:'Two'}];assert.deepEqual(usedSources('Подтверждено [2]; неизвестная ссылка [99].',sources),[sources[1]]);
 assert.deepEqual(usedSources('Подтверждения [1–2] и [1, 2]; неверный диапазон [1–99].',sources),sources);
});
test('Unverified new prices block the pilot before it uses the key',async()=>{
 await assert.rejects(verifyPilotTariffs(async()=>new Response('prices changed')),/pilot_pricing_changed/);
});
