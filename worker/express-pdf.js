import {reportPlainText} from './report-text.js';
import {PDFDocument,rgb} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import assets from './assets.js';
import {expressMetrics} from '../src/expressLogic.js';
export async function expressPdf(report){
 const doc=await PDFDocument.create();doc.registerFontkit(fontkit);
 const embed=async name=>doc.embedFont(Uint8Array.from(atob(assets['/fonts/'+name]),c=>c.charCodeAt(0)),{subset:true});
 const sans=await embed('ReportSans.ttf'),serif=await embed('ReportSerif.ttf');
 const green=rgb(.145,.306,.263),ink=rgb(.14,.23,.20),muted=rgb(.36,.42,.40),light=rgb(.93,.95,.93),white=rgb(1,1,1);
 const left=48,width=499;let page,y;
 const technical=report.review.technical?.state==='complete'?report.review.technical:null;
 const metrics=technical?[]:expressMetrics(report.brief,report.questions,report.observations),total=metrics.reduce((n,m)=>n+m.answered,0),mentions=metrics.reduce((n,m)=>n+m.mentions,0);
 const answered=report.observations.filter(o=>o.status==='answered'),neutral=report.questions.filter(q=>q.type==='unbranded'),branded=report.questions.filter(q=>q.type==='branded');
 const limit=(s,n)=>{s=reportPlainText(s||'');return s.length>n?s.slice(0,n).trimEnd()+'…':s;};
 function text(value,size=11,opts={}){
  const face=opts.serif?serif:sans,color=opts.color||ink,w=opts.width||width,x=opts.x??left,leading=opts.leading||size*1.55;
  const plain=reportPlainText(value).replace(/\n{2,}/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'');
  for(const paragraph of plain.split('\n')){
   let row='';const words=paragraph.split(/\s+/).flatMap(word=>{const pieces=[];let piece='';for(const c of word){if(face.widthOfTextAtSize(piece+c,size)>w){pieces.push(piece);piece=c;}else piece+=c;}pieces.push(piece);return pieces;});
   for(const word of words){const trial=row?row+' '+word:word;if(row&&face.widthOfTextAtSize(trial,size)>w){draw(row);row=word;}else row=trial;}draw(row);
  }
  y-=opts.after??9;
  function draw(row){if(y<66)next();page.drawText(row,{x,y,font:face,size,color});y-=leading;}
 }
 function next(label=''){
  page=doc.addPage([595,842]);y=789;
  page.drawText('axiom ai',{x:left,y,font:serif,size:19,color:green});
  page.drawLine({start:{x:left,y:770},end:{x:547,y:770},thickness:.6,color:rgb(.78,.83,.79)});y=742;
  if(label)text(label,10,{color:muted,after:15});
 }
 const key=(s)=>text(s.toUpperCase(),9,{color:green,after:8});
 const title=s=>text(s,25,{serif:true,leading:31,after:20});
 const paragraph=s=>text(s,11,{leading:17,after:15});
 next();page.drawRectangle({x:0,y:570,width:595,height:272,color:green});
 y=791;text('AXIOM AI / EXPRESS',10,{color:white,after:18});
 text(limit(report.brief.brand,100),26,{serif:true,color:white,leading:33,after:18});
 text(technical?'Ваш сайт\nв поиске с ИИ':'Ваша компания\nв ответах ИИ',20,{serif:true,color:white,leading:27,after:0});
 y=541;
 if(report.isExample){key('Образец отчёта · условные данные');paragraph('Это вымышленный пример для оценки оформления и структуры. Показатели и цитаты не являются результатом реальной проверки.');}
 else{text('Подготовлено для '+report.brief.website,10,{color:muted});text('Дата: '+new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'Europe/Moscow'}).format(new Date(report.published_at||report.updated_at)),10,{color:muted});}
 key(technical?'Технический индекс':'Результат проверки');y-=24;text(technical?`${technical.score} / 100`:`${mentions} из ${total}`,40,{serif:true,color:green,leading:48,after:5});
 paragraph(technical?'Индекс технической готовности по выбранным проверкам. Это не рейтинг компании и не доля рынка.':'ответов на вопросы без названия компании содержат её упоминание.');
 paragraph(technical?`Выполнено ${technical.coverage.completed} из ${technical.coverage.planned} проверок. Требуют внимания: ${technical.results.filter(r=>['warn','fail'].includes(r.status)).length}.` : total?(mentions===0?'В этой выборке компания не названа без прямой подсказки. Это отправная точка для анализа того, как представить её предложение в ответах ИИ.':'Компания появляется в части проверенных ответов. Следующий шаг — определить, в каких ситуациях её присутствие можно усилить.'):'Для расчёта показателя недостаточно ответов. Отсутствующие данные не считаются отсутствием компании.');
 key('Что проверено');paragraph(technical?`${technical.coverage.planned} выбранных технических критериев. Изучено страниц: ${technical.pages.length}. Неоценённые критерии исключены из индекса. Это не проверка реальных упоминаний компании в ответах ИИ.`:`${report.questions.length} вопросов: ${neutral.length} — без названия компании, ${branded.length} — о ней напрямую. Получено ${answered.length} ответов. Ниже — подтверждения и приоритеты работы.`);
 next('02 / ПОДТВЕРЖДЕНИЯ');title('На чём основан вывод');
 const examples=neutral.map(q=>({q,o:answered.find(o=>o.questionId===q.id)})).filter(x=>x.o).slice(0,3);
 if(technical){
  const priority=technical.results.filter(r=>['fail','warn'].includes(r.status)).sort((a,b)=>(a.status==='fail'?0:1)-(b.status==='fail'?0:1)||b.maxPoints-a.maxPoints).slice(0,3);
  const shown=priority.length?priority:technical.results.filter(r=>r.status==='pass').slice(0,3);
  for(const [i,r] of shown.entries()){key('Наблюдение '+(i+1));text(r.title,14,{serif:true,leading:20,after:10});paragraph(r.note);text('Тип основания: '+(r.evidence==='measured'?'измеренный критерий':'автоматический ориентир')+'. Результат: '+({pass:'пройдено',warn:'требует внимания',fail:'нужно проверить',skip:'не оценено'}[r.status])+'.',10,{color:muted,after:20});}
 }
 for(const [i,{q,o}] of examples.entries()){
  key('Наблюдение '+(i+1));text(limit(q.text,160),11,{after:8});
  paragraph('Фрагмент ответа: «'+limit(o.text,240)+'»');
  text('Компания '+(o.mentions?.includes(report.brief.brand)?'упомянута':'не упомянута')+' · вопрос '+o.questionId,9,{color:muted,after:20});
 }
 key('Как понимать результат');paragraph(technical?'Индекс рассчитан по 25 выбранным проверкам findable-audit, не по полному набору инструмента. Подтверждения и исходные данные сохранены в веб-отчёте. Автоматические ориентиры требуют оценки специалистом.':'Вывод относится к этой выборке ответов. Упоминание не равно рекомендации. Причины отсутствия компании в ответах одним замером не устанавливаются. Полные тексты ответов сохраняются в персональном веб-отчёте.');
 next('03 / ПЛАН ДЕЙСТВИЙ');title('Три приоритета работы');
 for(const [i,a] of (report.review.actions||[]).slice(0,3).entries()){
  if(y<210)next('ПЛАН ДЕЙСТВИЙ / ПРОДОЛЖЕНИЕ');
  key('Приоритет '+(i+1));text(limit(a.title,110),16,{serif:true,leading:22,after:9});
  text('Основание: '+limit(a.basis,170),10,{leading:15,after:8});
  text('Что сделать: '+limit(a.action,280),11,{leading:16,after:8});
  text('Как оценить результат: '+limit(a.verify,170),10,{leading:15,after:17});
 }
 next('04 / СЛЕДУЮЩИЙ ШАГ');title('От диагностики\nк плану изменений');
 paragraph('Предлагаем разобрать результаты вместе с Axiom AI: определить приоритетные ситуации выбора, проверить материалы компании и согласовать план работы над её присутствием в ответах ИИ.');
 key('Что входит в следующий этап');paragraph('Приоритеты по страницам и материалам. Требования к подтверждающим сведениям. План внедрения и контрольные измерения.');
 text('Strategy',23,{serif:true,color:green,after:10});paragraph('Дорожная карта на шесть месяцев. 80 000 ₽ за проект. Состав работ и условия закрепляются в договоре.');
 text('Обсудить результаты',16,{serif:true,color:green});paragraph('info@axiom-ai.su\nhttps://www.axiom-ai.su');
 key('О проверке');paragraph(technical?technical.limitation:'По одному ответу на каждый вопрос. Прямые вопросы о компании не входят в основной показатель. Ошибки и отсутствующие ответы исключены из расчёта. Результат не является долей рынка или прогнозом выручки.');
 if(technical)paragraph(`Проверены публичные страницы без выполнения JavaScript. Изучено: ${technical.pages.join(', ')}. Дата: ${new Date(technical.checkedAt).toLocaleDateString('ru-RU')}. ${report.status==='published'?'Итоговое письмо одобрено аналитиком.':'Это автоматическая диагностика; итоговое письмо требует одобрения аналитика.'}`);
 if(answered.some(o=>o.platform==='OpenRouter'))paragraph('Веб-поиск не использовался. Этот срез не измеряет поисковую выдачу и не подтверждает содержание внешних источников. Условия сбора и исходные ответы доступны в веб-отчёте.');
 if(report.brief.measurementMethod)paragraph(report.brief.measurementMethod);
 if(report.isExample)paragraph('Образец показывает формат будущего персонального отчёта. В клиентском документе используются фактически полученные ответы и проверенные выводы.');
 else paragraph('Полные подтверждения: https://www.axiom-ai.su/express/r/'+report.token);
 for(const [i,p] of doc.getPages().entries()){
  p.drawLine({start:{x:left,y:45},end:{x:547,y:45},thickness:.5,color:rgb(.8,.84,.81)});
  p.drawText(report.isExample?'ОБРАЗЕЦ · УСЛОВНЫЕ ДАННЫЕ':'AXIOM AI · ПЕРСОНАЛЬНЫЙ ОТЧЁТ',{x:left,y:29,font:sans,size:8,color:muted});
  const label=`${i+1} / ${doc.getPageCount()}`;p.drawText(label,{x:547-sans.widthOfTextAtSize(label,8),y:29,font:sans,size:8,color:muted});
 }
 doc.setTitle(report.isExample?'Образец отчёта Axiom AI Express':`Express — ${report.brief.brand}`);doc.setAuthor('Axiom AI');doc.setCreator('Axiom AI');doc.setProducer('Axiom AI');return doc.save();
}
