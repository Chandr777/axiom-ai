import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import geoAudit from '../src/content/services/geo-audit.js'
import {getPage} from '../src/siteData.js'
const data=JSON.parse(readFileSync(new URL('../public/research/indexing-observations-2026-12-20.json',import.meta.url)))
test('indexing study keeps the unchanged cohort and the added page separate',()=>{
 const [before,after,expanded]=data.observations
 for(const row of data.observations) assert.equal(row.indexed+row.notIndexed,row.checked)
 assert.equal(before.cohort,after.cohort)
 assert.equal(before.checked,after.checked)
 assert.equal(data.previouslyUnknown.filter(x=>x['statusOn2026-12-20']==='indexed').length,after.indexed-before.indexed)
 assert.equal(expanded.checked,after.checked+1)
 assert.equal(expanded.indexed,after.indexed+1)
 assert.equal(data.pendingPage.indexed,false)
})
test('GEO audit metadata and FAQ distinguish free diagnostics from full audit',()=>{
 assert.match(geoAudit.ru.title,/GEO-аудит сайта/)
 assert.match(geoAudit.ru.description,/бесплатный Express/)
 assert.ok(geoAudit.ru.faq.some(([q,a])=>q.includes('Сколько стоит')&&a.includes('индивидуально')))
 assert.equal(getPage('/services/geo-audit').title,geoAudit.ru.title)
 assert.ok(getPage('/research').sources.includes('public/research/indexing-observations-2026-12-20.json'))
})
