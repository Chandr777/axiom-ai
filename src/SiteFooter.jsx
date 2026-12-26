import { MotionToggle } from "./Motion";
import BrandWordmark from "./BrandWordmark";
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <a className="brand" href="/" aria-label="Axiom AI — главная">
          <BrandWordmark />
        </a>
        <p>
          Делаем присутствие
          <br />в AI-поиске понятным.
        </p>
        <a className="footer-email" href="mailto:info@axiom-ai.su">
          info@axiom-ai.su ↗
        </a>
      </div>
      <div className="footer-links">
        <div>
          <span>РЕШЕНИЯ</span>
          <a href="/services/geo-audit">GEO-аудит</a>
          <a href="/services/geo-promotion">GEO-продвижение</a>
          <a href="/services/aeo">AEO-оптимизация</a>
          <a href="/services/ai-visibility-monitoring">Мониторинг</a>
        </div>
        <div>
          <span>ЭКСПЕРТИЗА</span>
          <a href="/methodology">Методология</a>
          <a href="/cases">Кейсы и доказательства</a>
          <a href="/research">Исследования и данные</a>
          <a href="/blog">Статьи</a>
          <a href="/glossary">Глоссарий</a>
          <a href="/publications">Публикации редакции</a>
        </div>
        <div>
          <span>О КОМПАНИИ</span>
          <a href="/about">Axiom AI</a>
          <a href="/pricing">Цены</a>
          <a href="/contacts">Контакты</a>
          <a href="/faq">Вопросы и ответы</a>
        </div>
        <div>
          <span>НА СВЯЗИ</span>
          <a href="/report">Реальные отчёты</a>
          <a href="/express">Бесплатный Express</a>
          <a href="/demo">Попробовать демо</a>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 Axiom AI</span>
        <div>
          <a href="/privacy">Конфиденциальность</a>
          <a href="/consent">Согласие</a>
          <a href="/terms">Правила</a>
          <MotionToggle />
          <button
            onClick={() => window.dispatchEvent(new Event("privacy-settings"))}
          >
            Настройки аналитики
          </button>
        </div>
        <a href="/llms.txt">llms.txt ↗</a>
      </div>
    </footer>
  );
}
