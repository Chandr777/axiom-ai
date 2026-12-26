// Links and titles supplied by the site owner. Dates and authorship are not inferred.
export const dzenArticles = [
  { id: 'unknown-brand', url: 'https://m.dzen.ru/a/awH6Qf8-YWVOKsPI', title: 'Кого посоветует нейросеть, если клиент ещё не знает вашего названия?' },
  { id: 'competitor-recommendation', url: 'https://m.dzen.ru/a/awK4D2TjQnOX_by8', title: 'Хороший сайт, но нейросеть советует конкурента: чего не хватает' },
  { id: 'site-reading', url: 'https://m.dzen.ru/a/axaH2oDyNlUMRzCI', title: 'Что видит нейросеть, когда изучает сайт компании?' },
  { id: 'reviews', url: 'https://m.dzen.ru/a/axaRO88zAkSmA5S8', title: 'Как нейросети учитывают отзывы о детях и животных при выборе отеля или загородного дома' },
  { id: 'business-description', url: 'https://m.dzen.ru/a/axadSdjHIwXNc-Rd', title: 'Нейросеть не читает мысли: как объяснить ей, чем вы занимаетесь' },
]

export const dzenArticlesById = Object.fromEntries(dzenArticles.map(article => [article.id, article]))
