import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reportHtml,reportPlainText} from '../worker/report-text.js';
test('Report headings and tables become readable labels in HTML and PDF text',()=>{
 const input='### 1. Что можно подтвердить (факты)\n\n| Факт | Детали | Источник |\n|------|--------|----------|\n| **Компания** | GEO/AEO — услуга | [Сайт](https://example.com/a-b) |\n\n- Проверить **кейсы**\n1. Проверить реквизиты';
 for(const output of [reportHtml(input),reportPlainText(input)]){assert.doesNotMatch(output,/###|\|---|\*\*|\| Факт/);assert.match(output,/GEO\/AEO — услуга/);assert.match(output,/https:\/\/example.com\/a-b/);assert.match(output,/Проверить кейсы/);}
 assert.match(reportHtml(input),/<h4>Что можно подтвердить \(факты\)<\/h4>/);assert.match(reportHtml(input),/<dt>Источник<\/dt>/);assert.match(reportPlainText(input),/Факт: Компания/);
});
test('Untrusted HTML never becomes executable and meaningful punctuation survives',()=>{
 const input='### <script>alert(1)</script>\n- Цена 80 000–160 000 ₽, рост +15%, GEO/AEO, example-site.ru/path#part\n[нажать](javascript:alert)';
 const html=reportHtml(input);assert.doesNotMatch(html,/<script>|href=|onclick=/);assert.match(html,/&lt;script&gt;/);assert.match(reportPlainText(input),/рост \+15%/);assert.match(html,/example-site.ru\/path#part/);
});
