import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runSiteAudit,auditActions,AUDIT_CHECK_COUNT} from '../worker/site-audit.js';
const html='<html lang="ru"><head><title>Пример компании — подробные условия работы</title><meta name="description" content="Пример компании — описание услуг для посетителей и сведения об условиях обращения."><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="canonical" href="https://example.com/"></head><body><main><h1>Услуги компании</h1><p>'+('Описание предложения и условий работы для посетителей сайта. '.repeat(40))+'</p></main></body></html>';
function siteFetch(log=[],robotStatus=200){return async(u,options)=>{const url=String(u);log.push(url);if(url.startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]});if(url==='https://example.com/')return new Response(html,{headers:{'Content-Type':'text/html','X-Content-Type-Options':'nosniff'}});if(url.endsWith('/robots.txt'))return new Response('User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /',{status:robotStatus,headers:{'Content-Type':'text/plain'}});return new Response('not found',{status:404,headers:{'Content-Type':'text/plain'}});};}
test('Findable checks run directly against HTTP data without an LLM or shell, with real bounded evidence',async()=>{
 const log=[];const r=await runSiteAudit('https://example.com',siteFetch(log));
 assert.equal(AUDIT_CHECK_COUNT,25);assert.equal(r.results.length,25);assert.equal(r.engine,'findable-audit');assert.equal(r.engineVersion,'0.13.0');assert.equal(r.state,'complete');assert.equal(r.brand,'Пример компании');assert.ok(r.score>=0&&r.score<=100);assert.equal(new Set(r.results.map(x=>x.id)).size,25);
 assert.equal(r.results.find(x=>x.id==='homepage-ok').status,'pass');assert.equal(r.results.find(x=>x.id==='ai-crawlers-allowed').status,'warn');assert.equal(r.results.find(x=>x.id==='llms-txt').status,'warn');
 assert.ok(r.coverage.skipped>0);assert.equal(r.coverage.completed+r.coverage.skipped,25);assert.ok(log.filter(x=>!x.startsWith('https://cloudflare-dns.com')).length<=12);assert.doesNotMatch(log.join(' '),/openrouter|resend/);assert.equal(log.filter(x=>x==='https://example.com/').length,1);
 const actions=auditActions(r);assert.equal(actions.length,3);assert.ok(actions.every(x=>x.evidence.every(id=>r.results.some(r=>r.id===id))));
});
test('Unreachable and private sites never receive a fabricated readiness score',async()=>{
 await assert.rejects(runSiteAudit('https://private.example.com',async()=>Response.json({Status:0,Answer:[{type:1,data:'10.0.0.1'}]})),/unsafe_website/);
 await assert.rejects(runSiteAudit('https://example.com',async u=>String(u).startsWith('https://cloudflare-dns.com')?Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]}):new Response('denied',{status:403})),/site_unavailable/);
});
test('Blocked auxiliary resources are unknown rather than treated as permission to crawl',async()=>{
 const r=await runSiteAudit('https://example.com',siteFetch([],403));
 assert.equal(r.results.find(x=>x.id==='search-crawlers-allowed').status,'skip');assert.equal(r.results.find(x=>x.id==='robots-exists').status,'skip');
});
test('Private redirects are revalidated before the next connection',async()=>{
 let privateCalls=0;
 await assert.rejects(runSiteAudit('https://example.com',async u=>{if(String(u).startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]});if(String(u).includes('127.0.0.1'))privateCalls++;return new Response(null,{status:302,headers:{Location:'https://127.0.0.1/'}});}),/unsafe_website|site_unavailable/);assert.equal(privateCalls,0);
});
