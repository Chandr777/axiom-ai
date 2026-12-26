"""Render shareable reports from the same archived observations as the website.
Requires Python reportlab; PDFs are committed as ready-to-download artifacts.
"""
import json, csv
from pathlib import Path
from html import escape
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
root=Path(__file__).resolve().parent.parent
out=root/'public/reports';out.mkdir(exist_ok=True)
e=json.loads((root/'src/content/report-evidence.json').read_text())
raw=json.loads((root/'public/research/geo-ai-pilot-v1-public.json').read_text())
pdfmetrics.registerFont(TTFont('Axiom','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('AxiomBold','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
pdfmetrics.registerFontFamily('Axiom',normal='Axiom',bold='AxiomBold',italic='Axiom',boldItalic='AxiomBold')
ink=colors.HexColor('#193c49');muted=colors.HexColor('#526a76');line=colors.HexColor('#d4dfdd');mint=colors.HexColor('#e8f0e3');blue=colors.HexColor('#edf0fa');white=colors.white
styles={
 'kicker':ParagraphStyle('kicker',fontName='Axiom',fontSize=8,leading=13,textColor=muted,spaceAfter=16),
 'title':ParagraphStyle('title',fontName='Axiom',fontSize=33,leading=39,textColor=ink,spaceAfter=22),
 'h2':ParagraphStyle('h2',fontName='Axiom',fontSize=20,leading=27,textColor=ink,spaceBefore=16,spaceAfter=12),
 'h3':ParagraphStyle('h3',fontName='AxiomBold',fontSize=11,leading=17,textColor=ink,spaceBefore=12,spaceAfter=7),
 'body':ParagraphStyle('body',fontName='Axiom',fontSize=9,leading=15,textColor=muted,spaceAfter=10),
 'small':ParagraphStyle('small',fontName='Axiom',fontSize=7,leading=11,textColor=muted,spaceAfter=6),
 'metric':ParagraphStyle('metric',fontName='Axiom',fontSize=34,leading=42,textColor=ink,spaceAfter=5),
 'cell':ParagraphStyle('cell',fontName='Axiom',fontSize=8,leading=12,textColor=ink),
 'headercell':ParagraphStyle('headercell',fontName='AxiomBold',fontSize=8,leading=12,textColor=ink),
 'quote':ParagraphStyle('quote',fontName='Axiom',fontSize=9,leading=15,textColor=ink,borderColor=line,borderWidth=1,borderPadding=13,backColor=blue,spaceBefore=10,spaceAfter=16),
}
def P(text,style='body'):return Paragraph(text,styles[style])
def safe(text):return escape(str(text))
def header(c,doc):
 c.saveState();w,h=A4;c.setStrokeColor(line);c.line(48,h-45,w-48,h-45);c.setFont('AxiomBold',10);c.setFillColor(ink);c.drawString(48,h-34,'AXIOM AI');c.setFont('Axiom',7);c.setFillColor(muted);c.drawRightString(w-48,h-33,'REAL REPORTS / 15.11.2026');c.line(48,42,w-48,42);c.setFont('Axiom',6.5);c.drawString(48,30,'Собственное исследование Axiom AI · не клиентский кейс');c.drawRightString(w-48,30,str(doc.page));c.restoreState()
def build(name,story,title):
 doc=SimpleDocTemplate(str(out/name),pagesize=A4,rightMargin=48,leftMargin=48,topMargin=68,bottomMargin=58,title=title,author='Редакция Axiom AI',subject='Отчёт на основе опубликованных исходных данных')
 doc.build(story,onFirstPage=header,onLaterPages=header)
def table(rows,widths):
 cells=[[P(safe(v),'headercell' if i==0 else 'cell') for v in row] for i,row in enumerate(rows)]
 t=Table(cells,colWidths=widths,repeatRows=1,hAlign='LEFT');t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),mint),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),10),('RIGHTPADDING',(0,0),(-1,-1),10),('TOPPADDING',(0,0),(-1,-1),9),('BOTTOMPADDING',(0,0),(-1,-1),9),('LINEBELOW',(0,0),(-1,-1),.5,line)]));return t
def metrics(items):
 t=Table([[ [P(value,'metric'),P(label,'small')] for value,label in items]],colWidths=[499/len(items)]*len(items));t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),blue),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),17),('RIGHTPADDING',(0,0),(-1,-1),17),('TOPPADDING',(0,0),(-1,-1),17),('BOTTOMPADDING',(0,0),(-1,-1),13)]));return t
u=e['unbranded'];b=e['branded']
story=[P('ОТЧЁТ 01 / AI-ВИДИМОСТЬ','kicker'),P('100% — ещё<br/>не вся картина.','title'),P('Исходный срез Axiom AI в ChatGPT Search. Один бренд, разные типы вопросов и обезличенные источники.'),metrics([(f"{b['mentionRate']}%",f"{b['mentions']} из {b['answered']} ответов на вопросы с названием бренда"),(f"{u['mentionRate']}%",f"{u['mentions']} из {u['answered']} небрендовых ответов")]),P('Главный вывод','h2'),P('В вопросах о выборе подрядчика Axiom AI не упомянут ни в одном из 10 полученных ответов. В двух брендовых ответах имя и ссылка присутствуют, но бренд уже назван в вопросе. Поэтому 100% в брендовой выборке не доказывают самостоятельное обнаружение компании.'),P('Что это даёт бизнесу','h3'),P('Отчёт помогает отделить узнавание названной компании от её присутствия в процессе выбора. Следующий шаг — проверить факты о бренде, доступность ключевых страниц и источники, которые показываются в ответах.'),P('Границы результата','h3'),P('Получено 12 из 36 запланированных наблюдений по трём системам. Ответы собраны только в ChatGPT Search; межплатформенная часть не завершена. Это маленькая выборка, не рейтинг рынка и не измерение роста.'),P('Объект: Axiom AI (axiom-ai.su). Период: '+safe(e['period'])+'.','small'),PageBreak(),P('Протокол, который можно повторить','title'),P('Шесть фиксированных вопросов · два независимых повтора · новые диалоги. Брендовый вопрос анализируется отдельно.'),table([['ID / тип','Зафиксированный вопрос']]+[[o['queryId']+' / '+('брендовый' if o['type']=='branded' else 'небрендовый'),o['query']] for o in e['observations'] if o['repeat']==1],[100,399]),Spacer(1,18),P('Условия','h3'),P('Русский язык вопросов, режим Web search, без входа в аккаунт. Подпись модели и фактический регион не раскрыты. Поиск Яндекса с Алисой показал CAPTCHA, Perplexity потребовал вход. Эти ограничения не считаются ответами без бренда.'),P('Правила расчёта','h3'),P('Mention Rate = ответы с однозначным упоминанием / полученные ответы своей группы. Citation Rate = ответы со ссылкой на домен / полученные ответы своей группы. Повтор одной ссылки внутри ответа не увеличивает счётчик.'),PageBreak(),P('Источники: где искать объяснение','title'),P('В скольких из 10 небрендовых ответов показана ссылка на домен. Одна единица — присутствие домена в одном ответе. Это не оценка качества источника.'),table([['Источник','Ответов со ссылкой']]+[[s['host'],f"{s['answers']} / {u['answered']}"] for s in e['sources'][:6]],[355,144]),P('Пересказ брендового ответа Q6 / повтор 1','h3')]
selected=next(o for o in raw['observations'] if o['queryId']=='Q6' and o['repeat']==1)
story += [P(safe(selected['snippet']).replace('\n','<br/>'),'quote'),P('Названия и адреса сторонних источников заменены условными обозначениями. Показатели рассчитаны по оригиналам. В частности, сообщение модели о невозможности получить сайт не доказывает недоступность сайта для всех каналов. Контрольные прямые HTTP-запросы возвращали 200.','small'),PageBreak(),P('Из наблюдений — в план действий','title')]
for title,body in [('01 / Проверить идентификацию бренда','Сопоставить наименование, домен, исполнителя и официальные контакты. В брендовых ответах встречались одноимённые проекты — их нельзя смешивать с Axiom AI.'),('02 / Проверить страницы принятия решения','Услуги, условия, цены, контакты и примеры результата должны быть доступны в HTML и не противоречить друг другу.'),('03 / Разобрать показанные источники','Проверить, какие домены система показывает по небрендовым вопросам и какие сведения на них подтверждены. Наличие ссылки не подтверждает истинность содержимого.'),('04 / Повторить тот же протокол','Сохранить все вопросы, режим, язык, регион и ответы. Сравнивать только сопоставимые группы. Данные этого отчёта не показывают эффекта будущих изменений.')]:story += [P(title,'h3'),P(body)]
story += [P('Исходные данные','h2'),P('<link href="https://www.axiom-ai.su/research/geo-ai-pilot-v1-public.json" color="#174f68">Пересказы и обезличенные источники (JSON)</link>'),P('<link href="https://www.axiom-ai.su/research/geo-ai-pilot-v1.json" color="#174f68">Зафиксированный протокол исследования (JSON)</link>'),P('Результаты относятся к собственному исследованию агентства. Рекомендации — следующие действия для проверки, а не доказательство причинности и не гарантия цитирований.','small')]
build('axiom-visibility-report.pdf',story,'AI-видимость Axiom AI: исходный срез')
rows=e['technical'];recovered=[r for r in rows if r['recovered']];before=sum(r['before']==200 for r in rows);after=sum(r['after']==200 for r in rows)
story=[P('ОТЧЁТ 02 / ТЕХНИЧЕСКАЯ ДОСТУПНОСТЬ','kicker'),P('Шесть адресов<br/>снова доступны.','title'),P('Повторный аудит одного и того же списка адресов www.axiom-ai.su. Данные двух GET-проверок от 15 ноября 2026 года.'),metrics([(str(before),'из 17 адресов — HTTP 200 до исправлений'),(str(after),'из 17 адресов — HTTP 200 после'),('+'+str(len(recovered)),'адресов восстановлено в исходной выборке')]),P('Что изменилось','h2'),P('Стали доступны страницы компании, контактов, исследований и английская версия, а также llms-full.txt и favicon.ico. В повторной проверке все 17 адресов ответили HTTP 200.'),P('Почему это важно','h3'),P('Система или посетитель может получить опубликованные материалы по проверенным адресам. Устранён конкретный наблюдаемый барьер доступа.'),P('Что здесь не измеряется','h3'),P('HTTP 200 не доказывает индексацию, чтение страницы моделью, рост AI-цитирований, трафика или продаж. Выборка из 17 заранее выбранных адресов не представляет весь сайт.'),PageBreak(),P('Одинаковая выборка.<br/>Проверяемое сравнение.','title'),table([['Адрес','До','После','Результат']]+[[r['path'],r['before'],r['after'],'Восстановлен' if r['recovered'] else 'Без изменений'] for r in rows],[225,55,55,164]),PageBreak(),P('Что стоит за исправлениями','title')]
for title,body in [('Страницы компании и контактов','/about и /contacts: в исходной проверке 404, в повторной 200.'),('Исследования и языковая версия','/blog и /en: в исходной проверке 404, в повторной 200.'),('Полный текст и значок сайта','/llms-full.txt и /favicon.ico: в исходной проверке 404, в повторной 200. Наличие llms-full.txt не гарантирует использования этого файла AI-системами.')]:story += [P(title,'h3'),P(body)]
story += [P('Метод','h2'),P('GET-запросы с проверкой TLS и переходами по редиректам. Одна сетевая точка, без доступа к поисковым кабинетам. Исходный замер: 15:23 мск; повторный: 19:25 мск, 15 ноября 2026 года.'),P('Следующие проверки','h3'),P('Подтвердить состояние индексации в кабинетах поисковых систем. Отдельно повторить AI-замеры по фиксированным вопросам. Не смешивать техническую доступность с коммерческой результативностью.'),P('Исходные данные','h2'),P('<link href="https://www.axiom-ai.su/research/axiom-technical-baseline-2026-11-15.json" color="#174f68">Исходный HTTP-замер (JSON)</link>'),P('<link href="https://www.axiom-ai.su/research/axiom-technical-followup-2026-11-15.json" color="#174f68">Повторный HTTP-замер (JSON)</link>'),P('Это архивный технический кейс собственного сайта, не проверка прямо сейчас и не клиентский результат.','small')]
build('axiom-technical-report.pdf',story,'Технический аудит Axiom AI: до и после')
with (out/'axiom-observations.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['Вопрос','Тип','Повтор','Упоминание','Ссылка','Время','Формулировка'])
 for o in e['observations']:w.writerow([o['queryId'],o['type'],o['repeat'],o['mentions'],o['cited'],o['observedAt'],o['query']])
with (out/'axiom-technical-comparison.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['URL','HTTP до','HTTP после','Время до','Время после'])
 for r in rows:w.writerow([r['path'],r['before'],r['after'],r['beforeAt'],r['afterAt']])
print('Created two real PDF reports and two CSV extracts.')
