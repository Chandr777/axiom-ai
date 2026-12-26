import {writeFile,mkdir} from 'node:fs/promises';
import {expressPdf} from '../worker/express-pdf.js';
import {runSiteAudit,auditActions} from '../worker/site-audit.js';
const html='<html lang="ru"><head><title>Пример компании — загородный отдых</title><meta name="description" content="Пример компании — вымышленный комплекс для иллюстрации структуры технического отчёта."><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main><h1>Загородный отдых для семьи</h1><p>'+('Здесь размещается пример описания услуг и условий проживания. '.repeat(20))+'</p></main></body></html>';
const technical=await runSiteAudit('https://example.com',async u=>String(u).startsWith('https://cloudflare-dns.com')?Response.json({Status:0,Answer:[{type:1,data:'93.184.215.14'}]}):String(u)==='https://example.com/'?new Response(html,{headers:{'Content-Type':'text/html'}}):new Response('not found',{status:404,headers:{'Content-Type':'text/plain'}}));
const brief={brand:'Пример компании',website:'https://example.com',product:'Техническая готовность сайта',region:'Демонстрационный пример',audience:'Посетители сайта',competitors:[],aliases:[],platforms:[],engine:'technical'};
const bytes=await expressPdf({isExample:true,id:'EX-SAMPLE',token:'',brief,questions:[],observations:[],review:{technical,summary:'Образец технического отчёта с условными данными',actions:auditActions(technical)},updated_at:'2026-11-18T09:00:00Z',version:1});
for(const dir of ['public/reports','dist/reports']){await mkdir(dir,{recursive:true});await writeFile(dir+'/axiom-express-example.pdf',bytes);}
console.log('Generated illustrative technical PDF using the live client report renderer.');
