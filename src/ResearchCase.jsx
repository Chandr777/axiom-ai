import Navbar from './Navbar'
import SiteFooter from './SiteFooter'
import followup from './content/technical-followup.json'

export default function ResearchCase() {
  return <div className="page-shell"><Navbar /><main className="page-content research-article">
    <p className="eyebrow-dark">ВНУТРЕННИЙ КЕЙС · ТЕХНИЧЕСКАЯ ДОСТУПНОСТЬ</p>
    <h1>Как мы проверили техническую готовность axiom-ai.su к поиску</h1>
    <p className="article-byline">Редакция Axiom AI (axiom-ai.su) · <time dateTime="2026-11-15">15 ноября 2026</time></p>
    <p className="page-lead">В исходной проверке 17 URL собственного сайта получили 11 ответов HTTP 200 и 6 ответов HTTP 404. Публикуем исходные наблюдения, способ проверки и границы выводов.</p>
    <h2>Задача и исходная ситуация</h2>
    <p>После отчёта о недостатках GEO/AEO проверили страницы услуг, методологии, кейсов, тарифов, FAQ и глоссария, а также страницы компании и технические файлы. Цель — установить конкретные препятствия для доступа к информации до оценки видимости в ответных системах.</p>
    <h2>Как проводилась проверка?</h2>
    <p>15 ноября 2026 года, с 12:23:38 до 12:23:39 UTC, выполнены GET-запросы к https://www.axiom-ai.su с проверкой TLS и переходом по редиректам. Для каждого URL сохранены статус HTTP, конечный адрес, тип ответа, размер и время. Это проверка с одной сетевой точки, без входа в поисковые кабинеты.</p>
    <div className="table-scroll"><table><caption>Исходные результаты по группам URL</caption><thead><tr><th>Группа</th><th>HTTP 200</th><th>HTTP 404</th></tr></thead><tbody>
      <tr><td>Главная, услуги, методология, кейсы, цены, FAQ, глоссарий</td><td>7</td><td>0</td></tr>
      <tr><td>llms.txt, sitemap.xml, robots.txt, favicon.svg</td><td>4</td><td>0</td></tr>
      <tr><td>/about, /contacts, /blog, /en, /llms-full.txt, /favicon.ico</td><td>0</td><td>6</td></tr>
    </tbody></table></div>
    <p><a href="/research/axiom-technical-baseline-2026-11-15.json" download>Скачать исходные наблюдения в JSON</a>. В выборке 17 заранее выбранных адресов; она не представляет весь сайт или всех роботов.</p>
    <h2>Какие изменения внесены?</h2>
    <ul className="readable-list"><li>Созданы страницы компании, контактов, исследований и английские версии основных материалов.</li><li>Добавлены взаимные hreflang ru/en/x-default, хлебные крошки, Service/Offer с рублёвыми ценами и PNG-логотип.</li><li>Полный текст страниц автоматически включается в llms-full.txt при сборке.</li><li>Даты содержательных изменений страниц сохраняются отдельно от времени сборки сайта.</li><li>Добавлены favicon.ico и заголовки-вопросы в FAQ.</li></ul>
    <h2>Что показал повторный замер тех же адресов?</h2>
    <p>15 ноября 2026 года, <time dateTime={new Date(followup.checkedAt).toISOString()}>{new Date(Date.parse(followup.checkedAt) + 3 * 60 * 60 * 1000).toISOString().slice(11, 16)} мск</time>, повторили GET-запросы по исходному списку. Все {followup.sampleSize} адресов вернули HTTP 200. В том числе стали доступны шесть адресов, ранее возвращавших 404.</p>
    <div className="table-scroll"><table><caption>Сопоставление одной и той же выборки URL</caption><thead><tr><th>Показатель</th><th>Исходный замер</th><th>Повторный замер</th></tr></thead><tbody><tr><td>Проверено адресов</td><td>{followup.sampleSize}</td><td>{followup.sampleSize}</td></tr><tr><td>HTTP 200</td><td>{followup.beforeHttp200}</td><td>{followup.afterHttp200}</td></tr><tr><td>HTTP 404</td><td>{followup.beforeHttp404}</td><td>{followup.afterHttp404}</td></tr></tbody></table></div>
    <p><a href="/research/axiom-technical-followup-2026-11-15.json" download>Скачать повторные HTTP-наблюдения (JSON)</a>. Выборка специально включала проверяемые адреса и не является оценкой всего сайта, индексации или коммерческой результативности.</p>
    <h2>Что означает этот результат?</h2>
    <p>Устранены обнаруженные пробелы в публикации материалов и машиночитаемых данных. Результат проверяется по перечисленным публичным адресам и исходникам. Доступность HTTP 200 — необходимое техническое наблюдение, а не доказательство индексации или цитирования.</p>
    <h2>Ограничения и следующий замер</h2>
    <p>Это внутренний технический кейс собственного сайта. Здесь нет клиентских результатов, измерения прироста трафика, цитирований или поисковых позиций. Состояние индексации необходимо подтвердить в кабинетах Google, Яндекса и Bing. Для оценки AI-видимости потребуется отдельная фиксированная выборка запросов с сохранёнными ответами и источниками.</p>
    <p>Повторные HTTP-запросы выполнены. Последующий замер Google Search Console опубликован в <a href="/research#indexing-study">исследовании индексации от 20 декабря</a>. Наблюдения AI-видимости проверяются отдельно по <a href="/methodology">опубликованной методике</a>.</p>
  </main><SiteFooter /></div>
}
