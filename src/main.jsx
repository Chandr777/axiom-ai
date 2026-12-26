import { Component, StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const root = document.getElementById('root')
const initialContent = root.innerHTML
class PageRecovery extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <>
      <aside role="status" style={{padding: '16px', background: '#eef8fc', color: '#101820', fontFamily: 'system-ui'}}>
        Интерактивные элементы временно недоступны. <a href={window.location.href}>Обновить страницу</a> или <a href="mailto:info@axiom-ai.su">написать нам</a>.
      </aside>
      <div dangerouslySetInnerHTML={{__html: initialContent || '<main><h1>Axiom AI</h1><p>GEO и AEO для вашего бизнеса.</p><a href="mailto:info@axiom-ai.su">info@axiom-ai.su</a></main>'}} />
    </>
  }
}
const app = <StrictMode><PageRecovery><App /></PageRecovery></StrictMode>
if (root.hasChildNodes()) hydrateRoot(root, app)
else createRoot(root).render(app)
