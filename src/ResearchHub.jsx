import Navbar from './Navbar'
import SiteFooter from './SiteFooter'
import results from './content/visibility-results.json'
import followup from './content/technical-followup.json'

export default function ResearchHub() {
  const unbranded = results.groups.find(group => group.type === 'unbranded')
  return <div className="page-shell"><Navbar /><main id="main-content" className="page-content research-article">
    <p className="eyebrow-dark">ИССЛЕДОВАНИЯ · AXIOM AI (AXIOM-AI.SU)</p>
    <h1>Исследования GEO и видимости в ответах ИИ</h1>
    <p className="page-lead">Публикуем наблюдения, условия проверки, исходные данные и ограничения. Доступность страницы, присутствие в поисковом индексе и рекомендация в ответе ИИ — разные результаты. Мы показываем их отдельно.</p>

    <section>
      <h2>Опубликованные исследования</h2>
      <div className="feature-grid">
        <article className="feature-card">
          <p className="article-byline">20 декабря 2026 · Google Search Console</p>
          <h3><a href="#indexing-study">Как изменилась индексация собственного сайта: 34 → 39 из 40 URL</a></h3>
          <p>Повторная проверка одной выборки адресов из карты сайта. Отдельно проверена новая страница исследований. Публикуем агрегированные результаты и ограничения.</p>
          <p><a href="/research/indexing-observations-2026-12-20.json" download>Скачать данные (JSON)</a></p>
        </article>
        <article className="feature-card">
          <p className="article-byline">15 ноября 2026 · первичный срез</p>
          <h3><a href="/research/ai-visibility-pilot">Проверка AI-видимости на фиксированных вопросах</a></h3>
          <p>Заранее записанный протокол: шесть вопросов, три системы и два повтора. Получено {results.answered} из {results.planned} запланированных ответов, все в одной системе. По {unbranded.answers} небрендовым ответам зафиксированы {unbranded.mentions} упоминаний и {unbranded.citations} ссылок на сайт. Это исходный срез, без вывода о росте.</p>
          <p><a href="/research/geo-ai-pilot-v1.json">Протокол и вопросы (JSON)</a> · <a href="/research/geo-ai-pilot-v1-public.json">Обезличенные пересказы (JSON)</a></p>
        </article>
        <article className="feature-card">
          <p className="article-byline">15 ноября 2026 · повторная HTTP-проверка</p>
          <h3><a href="/cases/axiom-technical-audit">Техническая доступность собственного сайта</a></h3>
          <p>Проверены одни и те же {followup.sampleSize} адресов: в исходном замере {followup.beforeHttp200} ответов HTTP 200, в повторном — {followup.afterHttp200}. Это наблюдение об ответах сервера с одной сетевой точки; оно не измеряет индексацию или рекомендации.</p>
          <p><a href="/research/axiom-technical-baseline-2026-11-15.json">Исходная выборка (JSON)</a> · <a href="/research/axiom-technical-followup-2026-11-15.json">Повторная выборка (JSON)</a></p>
        </article>
      </div>
    </section>

    <section id="indexing-study">
      <p className="article-byline">Редакция Axiom AI · <time dateTime="2026-12-20">20 декабря 2026</time></p>
      <h2>Индексация сайта после технической оптимизации</h2>
      <p>Мы сопоставили результаты URL Inspection в Google Search Console для 40 адресов карты сайта от 12 декабря. На дату исходной проверки 34 страницы были в индексе; при повторном измерении 20 декабря — 39. Пять из шести ранее неизвестных Google страниц получили статус «проиндексирована».</p>
      <div className="table-scroll"><table><caption>Наблюдения индексации axiom-ai.su</caption><thead><tr><th scope="col">Дата</th><th scope="col">Проверено</th><th scope="col">В индексе</th><th scope="col">Доля</th></tr></thead><tbody>
        <tr><td>12.12.2026</td><td>40</td><td>34</td><td>85%</td></tr>
        <tr><td>20.12.2026 (те же URL)</td><td>40</td><td>39</td><td>97,5%</td></tr>
        <tr><td>20.12.2026 (с новой страницей)</td><td>41</td><td>40</td><td>97,6%</td></tr>
      </tbody></table></div>
      <h3>Что проверено дополнительно?</h3>
      <p>У 39 проиндексированных страниц исходной выборки выбранный Google canonical совпал с заявленным. Русская страница мониторинга AI-видимости была обнаружена, но ещё не проиндексирована. Проверка опубликованного URL средствами Google подтвердила доступность страницы для индексирования; запрос на приоритетный обход принят 20 декабря. Это не означает, что URL уже в индексе.</p>
      <h3>Метод и ограничения</h3>
      <ol className="readable-list"><li>Зафиксирован список 40 URL из карты сайта на 12 декабря.</li><li>20 декабря повторно запрошен статус каждого из этих адресов в URL Inspection; отдельно проверен новый адрес /research.</li><li>Проверена доступность последнего URL через Live Test и отправлен запрос индексирования.</li></ol>
      <p>Источник — данные собственного ресурса в Google Search Console, агрегированные в открытом файле. Это наблюдение до и после, а не контролируемый эксперимент: оно не определяет вклад отдельных изменений. Доля индексирования не измеряет поисковый трафик, рекомендации ИИ или коммерческий эффект. Для этого нужны отдельные показатели и сопоставимые замеры.</p>
      <p><a href="/research/indexing-observations-2026-12-20.json" download>Скачать агрегированные наблюдения и перечень шести проблемных адресов (JSON)</a>. <a href="/cases/axiom-technical-audit">Исходный HTTP-кейс</a> объясняет отличия технической доступности от индексации.</p>
      <p>Для аналогичной проверки другого сайта см. <a href="/services/geo-audit">состав GEO-аудита сайта</a> и <a href="/blog/ai-search-technical-checklist">технический чек-лист</a>.</p>
    </section>

    <section>
      <h2>Как проверять выводы</h2>
      <ol className="readable-list">
        <li>Откройте протокол и проверьте формулировки вопросов, платформы, даты и правила подсчёта.</li>
        <li>Сравните числитель и знаменатель каждой метрики. Брендовые ответы, где название уже есть в вопросе, оцениваются отдельно.</li>
        <li>Для HTTP-замеров сравните одни и те же URL до и после. Ответ 200 не означает, что поисковая система включила страницу в индекс.</li>
        <li>Проверьте ограничения доступа: незавершённые прогоны не считаются ответами без упоминания бренда.</li>
      </ol>
      <p>Определения показателей и порядок повторных замеров приведены в <a href="/methodology">методологии</a>; практические инструкции и статьи собраны в <a href="/blog">блоге</a>.</p>
    </section>

    <section className="notice-panel">
      <h2>Следующие направления</h2>
      <p>Планируем сравнение AI-поиска на одинаковых запросах, проверку доступности для поисковых и AI-роботов и последующие замеры по тому же протоколу. Пока исходные ответы, даты и выборки для этих направлений не опубликованы, они не считаются результатами исследований.</p>
      <p>Замечания к данным и методике: <a href="mailto:info@axiom-ai.su">info@axiom-ai.su</a>.</p>
    </section>
  </main><SiteFooter /></div>
}
