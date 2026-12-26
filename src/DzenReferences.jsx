import { dzenArticlesById } from './content/dzenArticles'

export default function DzenReferences({ ids }) {
  const items = ids.map(id => dzenArticlesById[id]).filter(Boolean)
  if (!items.length) return null
  return <aside className="notice-panel">
    <h2>{items.length === 1 ? 'Разбор по теме в Дзене' : 'Разборы по теме в Дзене'}</h2>
    <ul className="readable-list">{items.map(item => <li key={item.id}><a href={item.url} rel="noopener noreferrer">{item.title}</a></li>)}</ul>
    <p>Это дополнительные практические материалы. Методика и проверяемые данные собраны на axiom-ai.su.</p>
  </aside>
}
